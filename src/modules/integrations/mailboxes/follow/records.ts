import type {Env} from '../../../../platform/env'
import {canonicalJson,sha256} from '../../../import-kit/src/provenance/identity'
import {NO_WORDS} from '../../../conversations/no-words'
import {emailKey} from '../../../move-in/contact-keys'
import {contactDigests} from '../../../move-in/identities'
import {nativeId} from '../../../move-in/readers/common'
import type {MailboxRow} from '../types'
import {wasAnswered,type Mail,type Thread} from './mail'
import type {Body,MailboxReader} from './reader'

const MESSAGES=80,BYTES=1024*1024
/** The same keys as an import of this mailbox's history, so neither brings a message in twice. */
export const keys=(row:MailboxRow)=>{const account=sha256(canonicalJson([row.provider,row.address]));return (id:string)=>sha256(canonicalJson([account,id]))}
const sender=(email:string)=>sha256(canonicalJson(['mailbox-sender',email]))
interface Held {conversation:string;source:string;open:boolean}

/** What is new in these exchanges, as one file for Move in. `keys` names what it brings, `more` that some is left. */
export interface News {bytes:Uint8Array|null;keys:string[];more:boolean;tickets:number;messages:number;statuses:number}
export async function newsOf(env:Env,row:MailboxRow,reader:MailboxReader,threads:Thread[],{whole,since,refused,answered}:{whole:boolean;since:number;refused:ReadonlySet<string>;answered:boolean}):Promise<News>{
 const key=keys(row),project=row.project_id,held=await heldHere(env,project,threads,key),now=new Date().toISOString()
 // After what is news for a conversation already here, whoever waits longest comes first, then the latest answers when they were asked for.
 const wanted=threads.map(thread=>({thread,here:held.of(thread)})).filter(({thread,here})=>here||thread.waits||answered&&wasAnswered(thread))
  .sort((a,b)=>Number(!a.here)-Number(!b.here)||Number(!!b.here||b.thread.waits)-Number(!!a.here||a.thread.waits)||(a.thread.mails.at(-1)!.at-b.thread.mails.at(-1)!.at)*(a.here||a.thread.waits?1:-1))
 const gone=await erased(env,project,wanted.flatMap(({thread})=>thread.mails)),lines:string[]=[],people=new Map<string,{name:string;email:string}>(),brought:string[]=[]
 let size=0,messages=0,tickets=0,statuses=0,more=false
 const put=(record:unknown)=>{const line=JSON.stringify(record);size+=line.length*2;lines.push(line)}
 for(const {thread:known,here} of wanted){
  if(known.mails.some(mail=>!mail.ours&&gone.has(mail.from!.email)))continue
  if(more)continue
  const thread=here?known:await reader.earlier(known),fresh=thread.mails.filter(mail=>!held.messages.has(key(mail.id))&&!refused.has(key(mail.id))),root=key(thread.mails[0].id)
  if(!here&&(!fresh.length||refused.has(root)))continue
  if(messages&&(messages+fresh.length>MESSAGES||size>BYTES)){more=true;continue}
  const bodies=await reader.bodies(fresh.map(mail=>mail.ref)),told=(mail:Mail)=>{
   if(!mail.ours)people.set(sender(mail.from!.email),people.get(sender(mail.from!.email))??mail.from!)
   return {id:key(mail.id),sender_id:mail.ours?null:sender(mail.from!.email),...(mail.ours?{author_name:mail.from?.name??row.address}:{}),content:content(bodies.get(mail.ref)),created_at:new Date(mail.at).toISOString()}
  }
  messages+=fresh.length;brought.push(...fresh.map(mail=>key(mail.id)))
  if(!here){
   tickets++;brought.push(root)
   put({type:'conversation',id:root,requester_id:sender(thread.mails.find(mail=>!mail.ours)!.from!.email),subject:thread.mails[0].subject,provider:row.provider,mailbox:row.address,state:thread.waits?'open':'solved',updated_at:now,messages:fresh.map(mail=>({...told(mail),attachments:[]}))})
   continue
  }
  for(const mail of fresh)put({type:'ticket_comment',ticket_id:here.source,mailbox:row.address,...told(mail)})
  const customer=fresh.filter(mail=>!mail.ours).at(-1)
  if(here.open!==thread.waits||customer&&thread.waits){statuses++;put(status(here.source,thread.waits?'open':'solved',now,customer&&new Date(customer.at).toISOString()))}
 }
 // An exchange that is no longer among them was moved, deleted or marked as junk there.
 if(whole&&!more){
  const found=new Set(threads.map(thread=>held.of(thread)?.conversation))
  for(const open of await openHere(env,row,since))if(!found.has(open.conversation)){statuses++;put(status(open.source,'solved',now))}
 }
 if(!lines.length)return {bytes:null,keys:[],more,tickets,messages,statuses}
 const taken=await takenAddresses(env,project,[...people])
 const contacts=[...people].map(([id,{name,email}])=>JSON.stringify({type:'contact',id,name,email:taken.has(id)?null:email,created_at:'1970-01-01T00:00:00.000Z'}))
 return {bytes:new TextEncoder().encode([...contacts,...lines].join('\n')),keys:brought,more,tickets,messages,statuses}
}
const status=(ticket:string,state:'open'|'solved',at:string,customer?:string)=>({type:'ticket_status',id:sha256(canonicalJson([ticket,state,at])),ticket_id:ticket,status:state,updated_at:at,...(customer?{customer_at:customer}:{})})
function content(body:Body|undefined){
 if(!body)return '(This message could not be read. It is in the mailbox.)'
 return [body.text||NO_WORDS,...(body.cut?['(Cut here. The whole message is in the mailbox.)']:[]),...(body.files.length?[`(Files in the mailbox, not copied here: ${body.files.join(', ')})`]:[])].join('\n\n')
}

/** Which of these messages and conversations an earlier read or import brought in. */
export async function heldHere(env:Env,project:string,threads:Thread[],key:(id:string)=>string){
 const ids=[...new Set(threads.flatMap(thread=>thread.mails.flatMap(mail=>[mail.id,...mail.related])))],byTarget=new Map(ids.flatMap(id=>(['message','conversation'] as const).map(kind=>[nativeId(project,'mailbox',kind,key(id)),{id,kind}] as const))),messages=new Set<string>(),conversations=new Map<string,Held>()
 for(let start=0,all=[...byTarget.keys()];start<all.length;start+=5000)for(const found of (await env.DB.prepare(`SELECT w.value target,desk.conversation_id conversation,desk.source_id source,desk.source_state state FROM json_each(?2) w
  LEFT JOIN messages m ON m.id=w.value AND m.project_id=?1 CROSS JOIN move_in_conversations desk ON desk.conversation_id=coalesce(m.conversation_id,w.value) AND desk.project_id=?1 AND desk.vendor='mailbox'`).bind(project,JSON.stringify(all.slice(start,start+5000))).all<{target:string;conversation:string;source:string;state:string}>()).results){
  const {id,kind}=byTarget.get(found.target)!;if(kind==='message')messages.add(key(id));conversations.set(id,{conversation:found.conversation,source:found.source,open:found.state==='open'})
 }
 return {messages,of:(thread:Thread)=>{for(const mail of thread.mails)for(const id of [mail.id,...mail.related]){const found=conversations.get(id);if(found)return found}return undefined}}
}
/** The conversations of this mailbox that wait here and whose last message lies within the days looked at. */
export async function openHere(env:Env,row:MailboxRow,since:number){
 return (await env.DB.prepare(`SELECT desk.conversation_id conversation,desk.source_id source FROM move_in_conversations desk INDEXED BY move_in_open_desk
  CROSS JOIN move_in_origins origin ON origin.project_id=desk.project_id AND origin.target_kind='conversation' AND origin.target_id=desk.conversation_id
  WHERE desk.project_id=? AND desk.source_state IN ('new','open','active') AND desk.vendor='mailbox' AND json_extract(origin.source_json,'$.mailbox')=?
   AND (SELECT max(m.created_at) FROM messages m WHERE m.project_id=desk.project_id AND m.conversation_id=desk.conversation_id)>=?`).bind(row.project_id,row.address,since+86400000).all<{conversation:string;source:string}>()).results
}
/** The day of the oldest message somebody still waits on, so that a long wait is not lost from sight. */
export async function oldestOpen(env:Env,row:MailboxRow){
 return (await env.DB.prepare(`SELECT min((SELECT max(m.created_at) FROM messages m WHERE m.project_id=desk.project_id AND m.conversation_id=desk.conversation_id)) at FROM move_in_conversations desk INDEXED BY move_in_open_desk
  WHERE desk.project_id=? AND desk.source_state IN ('new','open','active') AND desk.vendor='mailbox'`).bind(row.project_id).first<{at:number|null}>())?.at??null
}
/** People whose data was erased here do not come back. */
export async function erased(env:Env,project:string,mails:Mail[]){
 const digests=new Map(mails.filter(mail=>!mail.ours).flatMap(mail=>contactDigests(project,{email:mail.from!.email}).map(digest=>[digest,mail.from!.email] as const)))
 const rows=(await env.DB.prepare('SELECT e.digest FROM json_each(?2) w CROSS JOIN move_in_erased_identities e ON e.project_id=?1 AND e.digest=w.value').bind(project,JSON.stringify([...digests.keys()])).all<{digest:string}>()).results
 return new Set(rows.map(row=>digests.get(row.digest)!))
}
/** A person the workspace already knows by this address keeps it. Their mail comes in under their name. */
async function takenAddresses(env:Env,project:string,people:[string,{email:string}][]){
 const rows=(await env.DB.prepare(`SELECT json_extract(w.value,'$.id') id FROM json_each(?2) w WHERE EXISTS(SELECT 1 FROM contacts c WHERE c.project_id=?1 AND c.email=json_extract(w.value,'$.email') AND c.id<>json_extract(w.value,'$.target'))
  OR EXISTS(SELECT 1 FROM move_in_contact_keys k WHERE k.project_id=?1 AND k.email_digest=json_extract(w.value,'$.digest') AND k.contact_id<>json_extract(w.value,'$.target'))`)
  .bind(project,JSON.stringify(people.map(([id,{email}])=>({id,email,digest:emailKey(project,email),target:nativeId(project,'mailbox','contact',id)})))).all<{id:string}>()).results
 return new Set(rows.map(row=>row.id))
}

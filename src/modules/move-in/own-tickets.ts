import type {Env} from '../../platform/env'
import type {SourceBundle,SourceRecord} from '../import-kit/src/types'
import {contactAvailableSql} from '../conversations/contact-privacy'
import {peopleHere} from './own-people'
import {nativeId,sourceRecord} from './readers/common'
import {TICKET_STATUS,customerAt,ticketStatusRecord} from './ticket-status'
import {recordKey,type PreparedMapping,type Run} from './types'

/** A company that went back to Zendesk took its conversations with it. Each copy there names the conversation it
 * was made from in `external_id`, as `happytohelp:<conversation id>`. When the company moves here again, that
 * copy is this workspace's own conversation: it is left out and listed, and only what was written in Zendesk
 * since comes in, onto the conversation held here. */
export const OWN_TICKET='own_ticket',OWN_MESSAGE='own_message',PERSON_HERE='person_already_here'
const mark=/^happytohelp[:/-]/i
/** The conversation an external id may name. An id without the mark counts only when it is as long as ours are,
 * and either way it must be found in this workspace: anybody else's id leaves an ordinary ticket. */
export function markedId(value:unknown):string|undefined{
 if(typeof value!=='string')return
 const id=value.trim().replace(mark,'')
 return id&&id.length<=300&&(mark.test(value.trim())||id.length>=20)?id:undefined
}
/** A message copied into a ticket Zendesk still had open is a private note that names the message in its first line.
 * A note with its files names it as `files/<id>`, one that says whether its mail left since as `mail/<id>`, and the note that says what was still open names the conversation. Only staff write private notes, so a customer
 * cannot hide words of their own behind the name. */
const copied=(comment:any)=>comment?.public===false?/^[^\n]{0,600}\[happytohelp:(?:message|files|mail|conversation)\/([^\]\s]{1,300})\]/.exec(String(comment.plain_body??comment.body??'').trimStart())?.[1]:undefined

/** The message itself, not another note about it. */
const stands=(comment:any)=>/^[^\n]{0,600}\[happytohelp:message\//.test(String(comment.plain_body??comment.body??'').trimStart())

interface Held {wanted:string;id:string;status:string;contact:string;email:string|null;available:number}
interface Line {id:string;conversation:string;at:number;public:number;role:string|null}
export interface OwnTickets {
 bundle:SourceBundle
 /** Zendesk ticket to the conversation it is a copy of. */
 conversations:Map<string,string>
 /** Zendesk person to the person here: somebody who is proven to be the same (own-people.ts), or whose conversation the copy is. */
 contacts:Map<string,string>
 /** Tickets that lack what the customer wrote here last: Zendesk cannot say that nobody waits. */
 behind:Set<string>
 /** Messages here that a copy in the file already stands for. */
 copies:Set<string>
 finish(prepared:PreparedMapping,records:SourceRecord[]):void
}

const list=(values:Iterable<string>)=>JSON.stringify([...new Set(values)])
async function conversationsHere(env:Env,project:string,ids:string[]){
 const found=new Map<string,Held>()
 let wanted=ids.map(id=>({wanted:id,id}))
 // A ticket merged away here goes on in the ticket it was merged into.
 for(let step=0;step<5&&wanted.length;step++){
  const rows=(await env.DB.prepare(`SELECT json_extract(w.value,'$.wanted') wanted,c.id,c.status_category status,ct.id contact,lower(trim(ct.email)) email,${contactAvailableSql()} available,
   (SELECT target_id FROM conversation_merges m WHERE m.project_id=?1 AND m.source_id=c.id AND m.undone_at IS NULL) merged
   FROM json_each(?2) w CROSS JOIN conversations c ON c.id=json_extract(w.value,'$.id') AND c.project_id=?1 CROSS JOIN contacts ct ON ct.id=coalesce(c.requester_id,c.contact_id) AND ct.project_id=?1`)
   .bind(project,JSON.stringify(wanted)).all<Held&{merged:string|null}>()).results
  for(const {merged:_,...row} of rows)found.set(row.wanted,row)
  wanted=rows.flatMap(row=>row.merged?[{wanted:row.wanted,id:row.merged}]:[])
 }
 return found
}
const linesSql=`SELECT m.id,m.conversation_id conversation,m.created_at at,1 public,m.actor_role role FROM json_each(?2) w CROSS JOIN messages m ON m.conversation_id=w.value AND m.project_id=?1
 UNION ALL SELECT n.id,n.conversation_id,n.created_at,0,NULL FROM json_each(?2) w CROSS JOIN conversation_notes n ON n.conversation_id=w.value
 UNION ALL SELECT n.id,n.conversation_id,n.created_at,0,NULL FROM json_each(?2) w CROSS JOIN api_notes n ON n.conversation_id=w.value
 UNION ALL SELECT n.id,n.conversation_id,n.created_at,0,NULL FROM json_each(?2) w CROSS JOIN move_in_notes n ON n.conversation_id=w.value AND n.project_id=?1`
const namedSql=`SELECT m.id FROM json_each(?2) w CROSS JOIN messages m ON m.id=w.value AND m.project_id=?1
 UNION SELECT n.id FROM json_each(?2) w CROSS JOIN conversation_notes n ON n.id=w.value CROSS JOIN conversations c ON c.id=n.conversation_id AND c.project_id=?1
 UNION SELECT n.id FROM json_each(?2) w CROSS JOIN api_notes n ON n.id=w.value CROSS JOIN conversations c ON c.id=n.conversation_id AND c.project_id=?1
 UNION SELECT n.id FROM json_each(?2) w CROSS JOIN move_in_notes n ON n.id=w.value AND n.project_id=?1
 UNION SELECT c.id FROM json_each(?2) w CROSS JOIN conversations c ON c.id=w.value AND c.project_id=?1`

/** Takes this workspace's own conversations out of a Zendesk file and leaves what is new on them. */
export async function ownTickets(env:Env,run:Run,bundle:SourceBundle,conflicts:ReadonlySet<string>):Promise<OwnTickets|undefined>{
 if(run.vendor!=='zendesk')return
 const project=run.project_id,ask=async<T>(sql:string,ids:Iterable<string>)=>(await env.DB.prepare(sql).bind(project,list(ids)).all<T>()).results
 const tickets=bundle.records.filter(record=>record.kind==='ticket'&&!conflicts.has(recordKey(record))&&markedId((record.payload as any)?.external_id))
 const here=tickets.length?await conversationsHere(env,project,tickets.map(record=>markedId((record.payload as any).external_id)!)):new Map<string,Held>()
 // A ticket that came from Zendesk itself is held under its own number, whatever its external id says.
 const own=new Map(tickets.flatMap(record=>{const held=here.get(markedId((record.payload as any).external_id)!);return held&&held.wanted!==nativeId(project,'zendesk','conversation',record.sourceId)?[[recordKey(record),held] as const]:[]}))
 const replies=bundle.records.filter(record=>record.kind==='ticket_comment'),comments=[...replies.map(record=>record.payload as any),...tickets.filter(record=>own.has(recordKey(record))).flatMap(record=>(record.payload as any).comments??[])]
 const names=comments.flatMap(comment=>copied(comment)??[]),named=new Set(names.length?(await ask<{id:string}>(namedSql,names)).map(row=>row.id):[])
 const isCopy=(comment:any)=>{const id=copied(comment);return id!==undefined&&named.has(id)}
 const people=bundle.records.filter(record=>record.kind==='user'&&!conflicts.has(recordKey(record))),contacts=await peopleHere(env,run,people)
 if(!own.size&&!named.size&&!contacts.size)return
 const lines=own.size?await ask<Line>(linesSql,[...own.values()].flatMap(held=>[held.wanted,held.id])):[]
 const users=new Map(people.map(record=>[record.sourceId,record.payload as any]))
 const contactId=(user:string)=>nativeId(project,'zendesk','contact',user)
 const imported=new Set(own.size?(await ask<{id:string}>('SELECT c.id FROM json_each(?2) w CROSS JOIN contacts c ON c.id=w.value AND c.project_id=?1',[...users.keys()].map(contactId))).map(row=>row.id):[])
 const publicGroups=new Set(bundle.records.filter(record=>record.kind==='group'&&!conflicts.has(recordKey(record))&&(record.payload as any)?.is_public===true).map(record=>record.sourceId))
 const conversations=new Map<string,string>(),unproven=new Set<string>(),behind=new Set<string>(),copies=new Set<string>(),refused=new Map<string,string>(),notes:{record:SourceRecord;reasons:string[]}[]=[]
 const from=(origin:SourceRecord,kind:string,id:string,payload:any)=>sourceRecord('zendesk',kind,id,payload,origin.location.artifact,origin.artifactHash,origin.location.row??1,origin.location.pointer)
 const given=new Set(bundle.records.map(recordKey))
 const records=bundle.records.flatMap(record=>{
  if(record.kind==='ticket_comment'&&isCopy(record.payload)){notes.push({record:from(record,OWN_MESSAGE,record.sourceId,{id:record.sourceId,message:copied(record.payload)!}),reasons:['copy_of_message_here:'+copied(record.payload)]});return []}
  const held=record.kind==='ticket'?own.get(recordKey(record)):undefined
  if(!held)return [record]
  const ticket=record.payload as any,said=(Array.isArray(ticket.comments)?ticket.comments:[]) as any[],note=(reasons:string[],brought:string[]=[])=>{notes.push({record:from(record,OWN_TICKET,record.sourceId,{id:record.sourceId,conversation:held.id,brought}),reasons})}
  // Somebody erased here stays erased.
  if(!held.available){notes.push({record:from(record,OWN_TICKET,record.sourceId,{id:record.sourceId,conversation:held.id,brought:[]}),reasons:['copy_of_erased_conversation_here']});return []}
  const samePerson=(user:unknown)=>{
   const id=String(user),person=users.get(id)
   if(contactId(id)===held.contact||markedId(person?.external_id)===held.contact)return true
   return person?.role==='end-user'&&held.email!==null&&typeof person.email==='string'&&person.email.trim().toLowerCase()===held.email
  }
  for(const user of new Set([ticket.requester_id,...said.map(comment=>comment?.author_id)].map(String)))if(users.get(user)?.role==='end-user'&&!imported.has(contactId(user))&&!contacts.has(user)&&samePerson(user)){contacts.set(user,held.contact);unproven.add(user)}
  // The import into Zendesk keeps each message's time to the second. A comment with the time and the visibility of
  // a message held here is that message; every message here stands for one comment, so a second "Thanks" is not lost.
  const waiting=lines.filter(line=>line.conversation===held.id||line.conversation===held.wanted)
  const take=(index:number)=>{const line=waiting[index];if(line){waiting.splice(index,1);copies.add(line.id)}return !!line}
  const before=said.filter(comment=>take(waiting.findIndex(line=>line.id===nativeId(project,'zendesk','message',`${record.sourceId}:${comment?.id}`))))
  const rest=said.filter(comment=>!before.includes(comment))
   .filter(comment=>{const id=copied(comment);return id===undefined||!named.has(id)||(stands(comment)&&take(waiting.findIndex(line=>line.id===id)),false)})
   .filter(comment=>{
    const at=Date.parse(comment?.created_at),near=waiting.map((line,index)=>({index,apart:Math.abs(Math.floor(line.at/1000)*1000-at),public:!!line.public})).filter(line=>line.apart<=1000&&line.public===(comment?.public!==false)).sort((a,b)=>a.apart-b.apart)[0]
    return !near||!take(near.index)
   })
  const last=lines.filter(line=>line.conversation===held.id&&line.public&&line.role!=='system').sort((a,b)=>a.at-b.at).at(-1)
  if(last?.role==='contact'&&waiting.includes(last))behind.add(record.sourceId)
  conversations.set(record.sourceId,held.id)
  const news=rest.map(comment=>from(record,'ticket_comment',String(comment.id),{...comment,ticket_id:ticket.id})).filter(reply=>!given.has(recordKey(reply)))
  const reason=ticket.group_id!=null&&(run.source==='zendesk-pull'?ticket._pull_public_group_id!==String(ticket.group_id):!publicGroups.has(String(ticket.group_id)))?'ticket_group_access_unavailable'
   :!samePerson(ticket.requester_id)?'copy_has_another_requester'
   :held.status==='closed'&&!['solved','closed'].includes(ticket.status)&&rest.some(comment=>comment.public!==false)?'conversation_closed_here':undefined
  if(reason)for(const reply of news)refused.set(recordKey(reply),reason)
  note(['copy_of_conversation_here:'+held.id,...(news.length?[(reason?'messages_not_brought_in:':'messages_brought_in:')+news.length]:[])],reason?[]:news.map(reply=>reply.sourceId))
  // The status counts what an earlier file brought too, so it is the same record when the ticket comes again.
  return [...news,...(reason||typeof ticket.updated_at!=='string'?[]:[from(record,TICKET_STATUS,...status({...ticket,comments:[...before,...rest]}))])]
 })
 return {bundle:{...bundle,records},conversations,contacts,behind,copies,finish(prepared,all){
  for(const [key,reason] of refused){prepared.rejections.set(key,reason)}
  // The person stays exactly as this workspace has them, so undo takes nothing of theirs.
  for(const user of contacts.keys()){const key='user/'+user,person=users.get(user);if(prepared.rejections.has(key))continue;prepared.effects.set(key,[]);prepared.omissions.set(key,[PERSON_HERE,...(person?.suspended===true||person?.active===false?['person_suspended_in_zendesk']:[])])}
  // An address nobody proved is enough to go on with the conversation that was copied, as an answer by mail is. It is
  // not enough to hand that visitor the other tickets of whoever has the address in Zendesk.
  if(unproven.size)for(const record of all){
   const {requester_id,comments,author_id,ticket_id}=record.payload as any
   const theirs=record.kind==='ticket'?[requester_id,...(Array.isArray(comments)?comments:[]).map(comment=>comment?.author_id)]:record.kind==='ticket_comment'&&!conversations.has(String(ticket_id))?[author_id]:[]
   if(theirs.some(user=>unproven.has(String(user)))&&!prepared.rejections.has(recordKey(record)))prepared.rejections.set(recordKey(record),'native_contact_email_conflict')
  }
  for(const {record,reasons} of notes){all.push(record);prepared.effects.set(recordKey(record),[]);prepared.omissions.set(recordKey(record),reasons)}
 }}
}
const status=(ticket:any):[string,any]=>{const record=ticketStatusRecord(ticket.id,ticket.status,ticket.updated_at,customerAt(ticket));return [String(record.id),record]}

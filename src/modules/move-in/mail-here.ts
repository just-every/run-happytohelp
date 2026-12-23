import type {Env} from '../../platform/env'
import type {SourceRecord} from '../import-kit/src/types'
import type {NativeValue} from './readers/normalise'
import {recordKey,type PreparedMapping,type Run} from './types'

/** While a company's mail goes to the old service and here, a customer's mail reaches both. The import then holds a
 * message that already came by mail. */
export const MAIL_HERE='mail_already_here',SAME_MAIL_HERE='same_mail_here:'

const apart=3_600_000
interface Said {key:string;actor:string;at:number;conversation:string;reply:boolean;words:Set<string>}
interface Here {key:string;id:string;conversation:string;content:string;at:number;files:number}
const plain=(value:string)=>value.replace(/\s+/g,' ').trim()

/** A new message of a held conversation is already here when the same customer wrote the same words, less than an
 * hour apart, by mail in that same conversation. Each mail here stands for one message there, `copied` ones for the copy
 * the company took there, so a second "Thanks" is not lost, and one whose words differ always comes in. A whole new ticket is never left out for that: it is a
 * conversation of its own there, so the review only names the one here that began with the same mail. */
export async function settleMailHere(env:Env,run:Run,records:SourceRecord[],prepared:PreparedMapping,copied:ReadonlySet<string>=new Set()){
 if(run.vendor==='mailbox')return
 const said=records.flatMap((record):Said[]=>{
  const key=recordKey(record),reply=record.kind==='ticket_comment'
  if(!reply&&!['ticket','conversation'].includes(record.kind)||prepared.rejections.has(key)||prepared.known.has(key))return []
  const message=(prepared.effects.get(key)?.[0]?.value as unknown as NativeValue|undefined)?.tables.messages?.[0],p=record.payload as any
  if(message?.actor_role!=='contact')return []
  const words=[message.content,...reply?[p.body_text,p.plain_body]:[p.description_text]].filter(value=>typeof value==='string').map(plain).filter(Boolean)
  return words.length?[{key,actor:message.actor_id,at:message.created_at,conversation:message.conversation_id,reply,words:new Set(words)}]:[]
 })
 const here:Here[]=[]
 for(let start=0;start<said.length;start+=1000)here.push(...(await env.DB.prepare(`SELECT json_extract(w.value,'$.key') key,m.id,m.conversation_id conversation,m.content,m.created_at at,(SELECT count(*) FROM media f WHERE f.message_id=m.id AND f.project_id=m.project_id) files
  FROM json_each(?2) w CROSS JOIN messages m ON m.project_id=?1 AND m.actor_role='contact' AND m.actor_id=json_extract(w.value,'$.actor') AND abs(m.created_at-json_extract(w.value,'$.at'))<=${apart} AND m.erased_at IS NULL
  WHERE EXISTS(SELECT 1 FROM inbound_emails mail WHERE mail.project_id=m.project_id AND mail.message_id=m.id) AND NOT EXISTS(SELECT 1 FROM move_in_message_sources s WHERE s.message_id=m.id)`)
  .bind(run.project_id,JSON.stringify(said.slice(start,start+1000).map(({key,actor,at})=>({key,actor,at})))).all<Here>()).results)
 if(!here.length)return
 const byKey=new Map(said.map(line=>[line.key,line])),taken=new Set<string>(copied),settled=new Set<string>()
 // A mail here keeps its own files, so the line that names a file left there is no difference.
 const same=(line:Said,row:Here)=>{const words=plain(row.content);return line.words.has(words)||row.files>0&&[...line.words].some(value=>value.replace(/ ?File left in (?:Intercom|Freshdesk): .*$/,'')===words)}
 const omit=(key:string,reason:string)=>prepared.omissions.set(key,[...(prepared.omissions.get(key)??[]),reason])
 for(const row of here.sort((a,b)=>Math.abs(a.at-byKey.get(a.key)!.at)-Math.abs(b.at-byKey.get(b.key)!.at))){
  const line=byKey.get(row.key)!
  if(settled.has(line.key)||line.reply&&(taken.has(row.id)||row.conversation!==line.conversation)||!same(line,row))continue
  settled.add(line.key)
  if(line.reply){taken.add(row.id);prepared.known.add(line.key);omit(line.key,MAIL_HERE)}
  else omit(line.key,SAME_MAIL_HERE+row.conversation)
 }
}

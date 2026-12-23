import type {Env} from '../../platform/env'
import type {SourceRecord} from '../import-kit/src/types'
import {nativeId,object,sourceId,sourceRecord,time} from './readers/common'
import {freshdeskState} from './readers/freshdesk-mapping'
import {spoken} from './readers/reply'
import {recordKey} from './types'
import type {EarlierFiles} from './door/earlier-files'
import {heldTickets,presentReplies,type HeldTicket} from './held-ticket'
import {newestStates} from './status-order'
import {sourceCategory} from './ticket-state'
import {TICKET_STATUS,ticketStatusRecord} from './ticket-status'

/** The desks whose conversations are read here. The conversation is one record there, whole, each time it is read. */
export type HeldDesk='intercom'|'freshdesk'
interface Said {state:string;at:number;asked?:number;parts:{id:string;at:number;payload:Record<string,unknown>}[]}
const latest=(times:number[])=>times.length?Math.max(...times):undefined

/** What the conversation says there now, or null when it is not whole: that one is left for the ordinary review,
 * which refuses it by name, so a message missing from the file is never passed over in silence. */
function said(desk:HeldDesk,p:any):Said|null{
 try{
  const intercom=desk==='intercom',format=intercom?'unix':'iso',at=time(p.updated_at,format),list=intercom?p.conversation_parts?.conversation_parts:p.conversations
  if(!Array.isArray(list)||!list.every(object))return null
  if(intercom&&(p.conversation_parts.type!=='conversation_part.list'||Object.hasOwn(p.conversation_parts,'total_count')&&p.conversation_parts.total_count!==list.length))return null
  const state=intercom?p.state:p.deleted===true?'deleted':freshdeskState(p)
  if(!sourceCategory(desk,state)||!intercom&&(!Number.isSafeInteger(p.status)||p.status<2))return null
  const person=String(intercom?p.contacts?.contacts?.[0]?.id:p.requester_id)
  const asks=(part:any)=>intercom?part.part_type!=='note'&&['contact','user','lead'].includes(part.author?.type)&&String(part.author.id)===person
   :part.private===false&&part.incoming!==false&&String(part.user_id)===person
  const parts=list.filter(part=>!intercom||part.part_type==='note'||spoken(part))
  return {state,at,asked:latest(parts.filter(asks).map(part=>time(part.created_at,format))),
   parts:parts.map(part=>({id:sourceId(part.id,desk),at:time(part.created_at,format),payload:{...part,...(intercom?{type:'ticket_comment'}:{}),ticket_id:p.id}}))}
 }catch{return null}
}

/** A later file may carry a conversation whole again, as the API gives it. One that changed since its import is read as
 * its news: the messages and notes that are not here yet, oldest first, each a reply of its own, and its state there.
 * Nothing else of it is touched, so what somebody changed here stays. The links Intercom signs for its files are new in
 * every copy. A conversation that says nothing new is reported as that, and nothing of it is written. */
export async function readHeldConversations(env:Env,project:string,desk:HeldDesk,records:SourceRecord[],conflicts:ReadonlySet<string>,earlier:EarlierFiles|undefined):Promise<{records:SourceRecord[];same:SourceRecord[]}>{
 const kind=desk==='intercom'?'conversation':'ticket',same:SourceRecord[]=[]
 const changed=new Map(records.filter(record=>record.kind===kind&&!conflicts.has(recordKey(record))&&earlier?.claim(record)?.source_hash!==record.payloadHash)
  .flatMap(record=>{const now=said(desk,record.payload);return now?[[record.sourceId,now] as const]:[]}))
 const held=changed.size?await heldTickets(env.DB,project,[...changed.keys()],desk):new Map<string,HeldTicket>()
 if(!held.size)return {records,same}
 const conversation=(id:string)=>nativeId(project,desk,'conversation',id),target=(id:string,part:string)=>nativeId(project,desk,'message',`${id}:${part}`)
 const present=await presentReplies(env.DB,project,[...held.keys()].flatMap(id=>changed.get(id)!.parts.map(part=>target(id,part.id))))
 const newest=await newestStates(env.DB,project,[...held.keys()].map(conversation))
 const from=(origin:SourceRecord,kind:string,id:string,payload:any)=>sourceRecord(desk,kind,id,payload,origin.location.artifact,origin.artifactHash,origin.location.row??1,origin.location.pointer)
 return {same,records:records.flatMap(record=>{
  const now=record.kind===kind&&held.has(record.sourceId)?changed.get(record.sourceId):undefined
  if(!now)return [record]
  const news=now.parts.filter(part=>!present.has(target(record.sourceId,part.id))).sort((a,b)=>a.at-b.at)
  if(!news.length&&held.get(record.sourceId)!.source_state===now.state&&now.at<=(newest.get(conversation(record.sourceId))??0)){
   same.push(from(record,`${kind}_unchanged_there`,record.sourceId,{id:record.sourceId,copy:record.payloadHash}));return []
  }
  const iso=(at:number)=>new Date(at).toISOString(),status=ticketStatusRecord((record.payload as any).id,now.state,iso(now.at),now.asked===undefined?undefined:iso(now.asked))
  return [...news.map(part=>from(record,'ticket_comment',`${record.sourceId}:${part.id}`,part.payload)),from(record,TICKET_STATUS,String(status.id),desk==='intercom'?{...status,type:TICKET_STATUS}:status)]
 })}
}

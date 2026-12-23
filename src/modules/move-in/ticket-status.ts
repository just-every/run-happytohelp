import type {Env} from '../../platform/env'
import type {D1Sql,TargetRow} from '../import-kit/src/d1/index'
import {sourceIdentity} from '../import-kit/src/provenance/identity'
import {sha256,type SourceBundle} from '../import-kit/src/d1/index'
import type {NativeValue} from './readers/normalise'
import {recordKey,type PreparedMapping,type Run} from './types'
import {sourceCategory} from './ticket-state'
import {newestStates} from './status-order'
import type {OwnTickets} from './own-tickets'

/** What a ticket's own status became in Zendesk, for a ticket an earlier import holds. It owns no
 * table row: the import journal keeps what was there before, so undo can put it back. */
export const TICKET_STATUS='ticket_status'
/** Zendesk gives a status no ID. The same status at the same moment is the same record, however often it is read.
 * customerAt is when its customer last wrote, so that a file or batch without that message still says so. */
export function ticketStatusRecord(ticketId:number|string,status:string,updatedAt:string,customerAt?:string){
 return {id:Number.parseInt(sha256(JSON.stringify([String(ticketId),status,updatedAt])).slice(0,13),16)+1,ticket_id:ticketId,status,updated_at:updatedAt,...(customerAt?{customer_at:customerAt}:{})}
}
/** The requester's latest public message on a whole ticket. */
export const customerAt=(ticket:{requester_id?:unknown;comments?:any[]})=>(ticket.comments??[]).filter(comment=>comment?.public!==false&&String(comment?.author_id)===String(ticket.requester_id))
 .map(comment=>String(comment.created_at)).sort((a,b)=>Date.parse(a)-Date.parse(b)).at(-1)

interface Held {status_id:string;status_category:string;resolved_at:number|null;updated_at:number;source_state:string|null}
interface Status {conversation:string;status:string;at:number;asked?:number;before?:Held;after?:Held}
interface Row {conversation:string;status_id:string;status_category:string;resolved_at:number|null;updated_at:number;source_state:string|null;newest:number|null;said:number|null;decided:number|null;origin:string|null}

/** Settle each status against the ticket as it stands. Where nobody has changed the ticket's status here since
 * the last import, it follows Zendesk. Where somebody has, theirs stays and only the recorded Zendesk status
 * moves, unless the customer has written again and Zendesk opened the ticket for it, as mail here would: the
 * message is in this file, or the status says it is newer than the status somebody chose here, because one pull
 * brings messages and statuses in separate batches. A ticket closed here is final. A status older than what is already here, or for a ticket that is not, does nothing.
 * For a conversation that began here and was copied to Zendesk, the newer word counts, and Zendesk cannot say
 * that a ticket is finished while it lacks what the customer wrote here last. */
export async function settleStatuses(env:Env,run:Run,records:SourceBundle['records'],prepared:PreparedMapping,claims:Map<string,string>,own?:Pick<OwnTickets,'conversations'|'behind'>){
 const wanted=records.filter(record=>record.kind===TICKET_STATUS&&!prepared.rejections.has(recordKey(record))).flatMap(record=>{
  const effect=prepared.effects.get(recordKey(record))?.[0];return effect?[{key:recordKey(record),id:effect.targetId,record,source:(effect.value as unknown as NativeValue).source as unknown as Status}]:[]})
 if(!wanted.length)return
 const wrote=new Set(records.flatMap(record=>{
  if(record.kind!=='ticket_comment'||prepared.rejections.has(recordKey(record))||prepared.known.has(recordKey(record)))return []
  const value=prepared.effects.get(recordKey(record))?.[0]?.value as unknown as NativeValue|undefined,message=value?.tables.messages?.[0]
  return message?.actor_role==='contact'?[String(message.conversation_id)]:[]}))
 const rows=new Map((await env.DB.prepare(`SELECT json_extract(w.value,'$.key') key,c.id conversation,c.status_id,c.status_category,c.resolved_at,c.updated_at,desk.source_state,
  (SELECT max(m.created_at) FROM messages m WHERE m.project_id=?1 AND m.conversation_id=c.id AND EXISTS(SELECT 1 FROM move_in_message_sources s WHERE s.message_id=m.id)) newest,
  (SELECT max(m.created_at) FROM messages m WHERE m.project_id=?1 AND m.conversation_id=c.id AND m.actor_role<>'system' AND NOT EXISTS(SELECT 1 FROM move_in_message_sources s WHERE s.message_id=m.id)) said,
  (SELECT max(h.at) FROM ticket_history h WHERE h.project_id=?1 AND h.conversation_id=c.id AND h.actor_type<>'system' AND json_extract(h.changes_json,'$.status_category.from') IS NOT json_extract(h.changes_json,'$.status_category.to')) decided,
  (SELECT source_json FROM move_in_origins o WHERE o.project_id=?1 AND o.target_kind='status' AND o.target_id=json_extract(w.value,'$.id')) origin
  FROM json_each(?2) w CROSS JOIN conversations c ON c.id=json_extract(w.value,'$.conversation') AND c.project_id=?1 LEFT JOIN move_in_conversations desk ON desk.conversation_id=c.id AND desk.project_id=?1`)
  .bind(run.project_id,JSON.stringify(wanted.map(({key,id,source})=>({key,id,conversation:source.conversation})))).all<Row&{key:string}>()).results.map(row=>[row.key,row]))
 const ours=new Set(own?.conversations.values())
 const states=await newestStates(env.DB,run.project_id,wanted.map(({source})=>source.conversation))
 for(const {key,record,source} of wanted){
  const row=rows.get(key),effect=prepared.effects.get(key)![0]
  // Already here: the journal's own copy is this record's value.
  if(row?.origin&&claims.has(sourceIdentity(run.project_id,run.vendor,record.kind,record.sourceId))){(effect.value as unknown as NativeValue).source=JSON.parse(row.origin);continue}
  const nothing=(reason:string)=>{prepared.effects.set(key,[]);prepared.omissions.set(key,[...(prepared.omissions.get(key)??[]),reason])}
  if(!row||row.source_state===null&&!ours.has(source.conversation)){nothing('status_ticket_not_here');continue}
  if(source.at<Math.max(row.newest??0,states.get(source.conversation)??0)){nothing('status_older_than_ticket');continue}
  const {status_id,status_category,resolved_at,updated_at,source_state}=row,before={status_id,status_category,resolved_at,updated_at,source_state}
  const there=sourceCategory(run.vendor,source.status),behind=(there==='solved'||there==='closed')&&!!own?.behind.has(String((record.payload as any).ticket_id))
  const untouched=source_state===null?source.at>Math.max(row.said??0,row.decided??0):sourceCategory(run.vendor,source_state)===status_category
  const reopened=(wrote.has(source.conversation)||row.decided!==null&&source.asked!==undefined&&source.asked>row.decided)&&(there==='new'||there==='open')
  const moves=there!==undefined&&there!==status_category&&status_category!=='closed'&&!behind&&(untouched||reopened)
  Object.assign((effect.value as unknown as NativeValue).source,{before,...(moves?{after:{status_id:there,status_category:there,resolved_at:there==='solved'||there==='closed'?source.at:null,updated_at:Math.max(updated_at,source.at),source_state:source.status}}:{})})
 }
}

const fence=(destination:string,conversation:string):[D1Sql,D1Sql]=>[
 {sql:'INSERT INTO move_in_native_fences(project_id,conversation_id) VALUES(?,?)',params:[destination,conversation]},
 {sql:'DELETE FROM move_in_native_fences WHERE project_id=? AND conversation_id=?',params:[destination,conversation]}]
/** Move the ticket from one status to another only while it still holds the first. No person here did it, and an
 * integration that follows status changes made here is not told of one made there. */
const move=(destination:string,conversation:string,from:Held,to:Held):D1Sql[]=>[
 {sql:"UPDATE conversations SET status_id=?,status_category=?,resolved_at=?,updated_at=?,ticket_actor_id=NULL,ticket_actor_type='system',ticket_source='system' WHERE project_id=? AND id=? AND status_id=? AND status_category=? AND resolved_at IS ?",
  params:[to.status_id,to.status_category,to.resolved_at,to.updated_at,destination,conversation,from.status_id,from.status_category,from.resolved_at]},
 {sql:"DELETE FROM native_integration_events WHERE project_id=? AND conversation_id=? AND event='conversation.status_changed' AND created_at=? AND json_extract(body,'$.previous_status_id')=? AND json_extract(body,'$.status_id')=?",
  params:[destination,conversation,to.updated_at,from.status_id,to.status_id]}]

export function statusWrite(row:TargetRow):D1Sql[]{
 const {destination}=row,value=row.value as unknown as NativeValue,source=value.source as unknown as Status,[open,shut]=fence(destination,source.conversation)
 return [open,
  {sql:'UPDATE move_in_conversations SET source_state=? WHERE project_id=? AND conversation_id=?',params:[source.status,destination,source.conversation]},
  ...(source.before&&source.after?move(destination,source.conversation,source.before,source.after):[]),shut,
  {sql:'INSERT INTO move_in_origins(project_id,target_kind,target_id,vendor,source_id,source_json,revision) VALUES(?,?,?,?,?,?,?)',params:[destination,'status',row.targetId,value.source.vendor,value.source.id,JSON.stringify(value.source),row.revision]}]
}
/** Undo puts back what the journal recorded, where nothing has changed it since. A ticket this closed stays closed: closed is final. */
export function statusRemove(destination:string,id:string):D1Sql[]{
 const saved=(path:string)=>`(SELECT json_extract(source_json,'$.${path}') FROM move_in_origins WHERE project_id=?1 AND target_kind='status' AND target_id=?2)`
 const params=[destination,id]
 return [
  {sql:`INSERT INTO move_in_native_fences(project_id,conversation_id) SELECT ?1,${saved('conversation')}`,params},
  {sql:`UPDATE conversations SET status_id=${saved('before.status_id')},status_category=${saved('before.status_category')},resolved_at=${saved('before.resolved_at')},updated_at=${saved('before.updated_at')},ticket_actor_id=NULL,ticket_actor_type='system',ticket_source='system'
   WHERE project_id=?1 AND id=${saved('conversation')} AND status_category<>'closed' AND status_id=${saved('after.status_id')} AND resolved_at IS ${saved('after.resolved_at')} AND updated_at=${saved('after.updated_at')}`,params},
  {sql:`DELETE FROM native_integration_events WHERE project_id=?1 AND conversation_id=${saved('conversation')} AND event='conversation.status_changed' AND created_at=${saved('before.updated_at')} AND json_extract(body,'$.previous_status_id')=${saved('after.status_id')} AND json_extract(body,'$.status_id')=${saved('before.status_id')}`,params},
  {sql:`UPDATE move_in_conversations SET source_state=${saved('before.source_state')} WHERE project_id=?1 AND conversation_id=${saved('conversation')} AND source_state=${saved('status')}`,params},
  {sql:`DELETE FROM move_in_native_fences WHERE project_id=?1 AND conversation_id=${saved('conversation')}`,params},
  {sql:"DELETE FROM move_in_origins WHERE project_id=?1 AND target_kind='status' AND target_id=?2",params}]
}

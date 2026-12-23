import type {Env} from '../../platform/env'
import type {SourceRecord} from '../import-kit/src/types'
import {nativeId,sourceRecord} from './readers/common'
import {recordKey,type Vendor} from './types'
import {noteDeleted,type EarlierFiles} from './door/earlier-files'
import {TICKET_STATUS,customerAt,ticketStatusRecord} from './ticket-status'
import {rewrittenComments,ticketDifferences} from './held-differences'

/** The message or note here that a ticket's comment became, or would become. */
const commentTarget=(project:string,ticket:string,comment:any)=>nativeId(project,'zendesk','message',`${ticket}:${comment?.id}`)

/** A Zendesk ticket that changed after an earlier import brought it in keeps its conversation. Its news are the
 * comments that conversation does not carry yet, oldest first, each a reply of its own, and its status. */
export interface TicketNews {replies:Record<string,unknown>[];status:ReturnType<typeof ticketStatusRecord>;source_state:string|null}
export async function ticketNews(db:D1Database,project:string,tickets:{id:string;ticket:any}[]){
 const comments=new Map(tickets.map(({id,ticket})=>[id,(Array.isArray(ticket.comments)?ticket.comments:[]) as any[]]))
 const target=(id:string,comment:any)=>commentTarget(project,id,comment)
 const present=await presentReplies(db,project,[...comments].flatMap(([id,list])=>list.map(comment=>target(id,comment))))
 const held=await heldTickets(db,project,tickets.map(({id})=>id))
 return new Map(tickets.map(({id,ticket}):[string,TicketNews]=>[id,{
  replies:comments.get(id)!.filter(comment=>!present.has(target(id,comment))).sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||Number(a.id)-Number(b.id)).map(comment=>({...comment,ticket_id:ticket.id})),
  status:ticketStatusRecord(ticket.id,ticket.status,ticket.updated_at,customerAt(ticket)),source_state:held.get(id)?.source_state??null}]))
}
/** Which of these messages and private notes are here already. */
export async function presentReplies(db:D1Database,project:string,wanted:string[]){
 const present=new Set<string>()
 for(let start=0;start<wanted.length;start+=5000)for(const row of (await db.prepare('SELECT n.id FROM json_each(?2) wanted CROSS JOIN messages n ON n.id=wanted.value AND n.project_id=?1 UNION SELECT n.id FROM json_each(?2) wanted CROSS JOIN move_in_notes n ON n.id=wanted.value AND n.project_id=?1').bind(project,JSON.stringify(wanted.slice(start,start+5000))).all<{id:string}>()).results)present.add(row.id)
 return present
}
/** Each of these tickets that an import holds here: its last known status in the desk it came from, and the Zendesk group it had when it came in. */
export interface HeldTicket {source_state:string;group_id:string|null}
export async function heldTickets(db:D1Database,project:string,ids:string[],vendor:Vendor='zendesk'){
 const targets=new Map(ids.map(id=>[nativeId(project,vendor,'conversation',id),id]))
 return new Map((await db.prepare("SELECT o.target_id id,desk.source_state,json_extract(o.source_json,'$.ownership.groupId') group_id FROM json_each(?2) wanted CROSS JOIN move_in_origins o ON o.project_id=?1 AND o.target_kind='conversation' AND o.target_id=wanted.value CROSS JOIN move_in_conversations desk ON desk.conversation_id=o.target_id AND desk.project_id=?1").bind(project,JSON.stringify([...targets.keys()])).all<HeldTicket&{id:string}>()).results.map(row=>[targets.get(row.id)!,row]))
}

/** A later file may carry a ticket whole again, as an export or the API gives it. One that changed since its import
 * is read as its news, so an agent uploads what changed without working out what is already here. Unchanged
 * tickets, and any the group rule would refuse, are left for the ordinary review. `differs` names, for the status
 * record of each ticket read so, what else the file has otherwise: that stays as it is here. */
export async function readHeldTickets(env:Env,project:string,records:SourceRecord[],conflicts:ReadonlySet<string>,earlier:EarlierFiles|undefined):Promise<{records:SourceRecord[];deleted:SourceRecord[];differs:Map<string,string[]>}>{
 const groups=new Map(records.filter(r=>r.kind==='group').map(r=>[r.sourceId,!conflicts.has(recordKey(r))&&(r.payload as any)?.is_public===true]))
 const gone=(r:SourceRecord)=>(r.payload as any)?.status==='deleted',changed=records.filter(r=>r.kind==='ticket'&&!conflicts.has(recordKey(r))&&earlier?.claim(r)?.source_hash!==r.payloadHash)
 const held=changed.length?await heldTickets(env.DB,project,changed.map(r=>r.sourceId)):new Map<string,HeldTicket>()
 // A ticket came in only while its group was public. A file that says nothing of that same group takes nothing back.
 const open=(r:SourceRecord)=>{const group=(r.payload as any).group_id;return gone(r)||group==null||(groups.get(String(group))??held.get(r.sourceId)!.group_id===String(group))}
 const read=changed.filter(r=>held.has(r.sourceId)&&open(r))
 const tickets=read.map(r=>({id:r.sourceId,ticket:r.payload as any})),news=read.length?await ticketNews(env.DB,project,tickets):new Map<string,TicketNews>()
 // A comment that is here in other words stays as it is, and the review names that comment alone.
 const old=tickets.flatMap(({id,ticket})=>(Array.isArray(ticket.comments)?ticket.comments as any[]:[]).map(comment=>({id:commentTarget(project,id,comment),comment:{...comment,ticket_id:ticket.id}}))),changedThere=await rewrittenComments(env.DB,project,old)
 const rewritten=old.filter(({id})=>changedThere.has(id)).map(({comment})=>comment)
 const fields=read.length?await ticketDifferences(env.DB,project,tickets.filter(({ticket})=>ticket.status!=='deleted')):new Map<string,string[]>(),differs=new Map<string,string[]>()
 const from=(origin:SourceRecord,kind:string,payload:any)=>sourceRecord('zendesk',kind,String(payload.id),payload,origin.location.artifact,origin.artifactHash,origin.location.row??1,origin.location.pointer)
 const given=new Set(records.map(recordKey)),told=new Set([...news.keys(),...records.filter(r=>r.kind===TICKET_STATUS).map(r=>String((r.payload as any)?.ticket_id))])
 const deleted:SourceRecord[]=[]
 const result=records.flatMap(record=>{
  const ticket=record.kind==='ticket'?news.get(record.sourceId):undefined
  if(!ticket){
   // Never here and deleted there, now or in a file imported before this older one: nobody waits on it.
   if(record.kind!=='ticket'||held.has(record.sourceId)||conflicts.has(recordKey(record)))return [record]
   const at=Date.parse((record.payload as any)?.updated_at),since=gone(record)?at:earlier?.deletedAt(record.sourceId)
   if(since===undefined||!(at<=since))return [record]
   deleted.push(noteDeleted(record,since));return []
  }
  const status=from(record,TICKET_STATUS,ticket.status);differs.set(recordKey(status),fields.get(record.sourceId)??[])
  return [...[...ticket.replies,...rewritten.filter(comment=>String(comment.ticket_id)===record.sourceId)].map(reply=>from(record,'ticket_comment',reply)).filter(reply=>!given.has(recordKey(reply))),status]
 })
 // Zendesk opens a ticket when its customer writes. A file of comments alone does not say so.
 const roles=new Map(records.filter(r=>r.kind==='user').map(r=>[r.sourceId,(r.payload as any)?.role])),last=new Map<string,SourceRecord>()
 for(const record of records){
  const comment=record.payload as any
  if(record.kind!=='ticket_comment'||comment?.public!==true||conflicts.has(recordKey(record))||told.has(String(comment.ticket_id)))continue
  const prior=last.get(String(comment.ticket_id))?.payload as any
  if(!prior||Date.parse(comment.created_at)>=Date.parse(prior.created_at))last.set(String(comment.ticket_id),record)
 }
 for(const record of last.values()){
  const comment=record.payload as any
  if(roles.get(String(comment.author_id))==='end-user')result.push(from(record,TICKET_STATUS,ticketStatusRecord(comment.ticket_id,'open',comment.created_at,comment.created_at)))
 }
 return {records:result,deleted,differs}
}

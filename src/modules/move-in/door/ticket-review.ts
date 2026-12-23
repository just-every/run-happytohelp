import type {DoorSnapshot} from '../../import-kit/src/door/types'
import {recordKey} from '../../import-kit/src/door/inventory'
import {TICKET_STATUS} from '../ticket-status'
import {SAME_MAIL_HERE} from '../mail-here'
import {sourceCategory} from '../ticket-state'
import type {NativeValue} from '../readers/normalise'

/** On a ticket's status record: a field of that ticket the file has otherwise. It stays as it is here. */
export const TICKET_DIFFERS='ticket_differs:'

type StatusReview={from:string;to:string}|{here:string;there:string}
interface HeldReview {sourceId:string;replies:number;notes:number;status?:StatusReview;older?:true;differs?:string[];refusedComments?:{sourceId:string;reason:string}[]}
/** `same_mail_here` is the conversation here that began with the same mail. Both stay. */
interface NewReview {sourceId:string;new:true;messages:number;notes:number;status:string;same_mail_here?:string}
export interface TicketReview {new:number;changed:number;replies:number;notes:number;statuses:number;list:(HeldReview|NewReview)[]}

/** What a file brings, ticket by ticket. It reads the saved plan and decides nothing itself, so it says exactly what
 * applying will do. A ticket already here is listed when something of it is new, differs or was refused. A company's
 * first file brings only new tickets, and its counts say that. */
export function ticketReview(snapshot:DoorSnapshot):{tickets?:TicketReview}{
 const held=new Map<string,HeldReview>(),added:NewReview[]=[],unchanged=new Set(snapshot.differences.unchanged)
 const row=(ticket:unknown)=>{const sourceId=String(ticket);let found=held.get(sourceId);if(!found)held.set(sourceId,found={sourceId,replies:0,notes:0});return found}
 for(const {source,effects,rejection,unmapped} of snapshot.plan.entries){
  if(unchanged.has(recordKey(source)))continue
  const payload=source.payload as any,value=effects[0]?.value as unknown as NativeValue|undefined
  // Intercom and Help Scout call a ticket a conversation, and each service has its own words for a state.
  if(['ticket','conversation'].includes(source.kind)&&value){
   const twin=unmapped.find(item=>item.reason.startsWith(SAME_MAIL_HERE))?.reason.slice(SAME_MAIL_HERE.length)
   added.push({sourceId:source.sourceId,new:true,messages:value.tables.messages?.length??0,notes:value.tables.move_in_notes?.length??0,status:String(value.tables.move_in_conversations?.[0]?.source_state),...(twin?{same_mail_here:twin}:{})})
  }
  else if(source.kind==='ticket_comment'){
   if(rejection)(row(payload.ticket_id).refusedComments??=[]).push({sourceId:source.sourceId,reason:rejection})
   else if(value)row(payload.ticket_id)[value.tables.messages?.length?'replies':'notes']++
  }else if(source.kind===TICKET_STATUS){
   const ticket=row(payload.ticket_id),{before,after}=(value?.source??{}) as {before?:{status_category:string};after?:{status_category:string}},there=sourceCategory(snapshot.namespace,String(payload.status))
   if(before&&after)ticket.status={from:before.status_category,to:after.status_category}
   else if(before&&there&&there!==before.status_category)ticket.status={here:before.status_category,there}
   const reasons=unmapped.map(item=>item.reason),differs=reasons.filter(reason=>reason.startsWith(TICKET_DIFFERS)).map(reason=>reason.slice(TICKET_DIFFERS.length))
   if(reasons.includes('status_older_than_ticket'))ticket.older=true
   else if(differs.length)ticket.differs=differs
  }
 }
 const changed=[...held.values()].filter(ticket=>ticket.replies||ticket.notes||ticket.status||ticket.differs||ticket.refusedComments)
 if(!changed.length&&(!snapshot.previous||!added.length))return {}
 const sum=(count:(ticket:HeldReview)=>number)=>changed.reduce((total,ticket)=>total+count(ticket),0)
 return {tickets:{new:added.length,changed:changed.length,replies:sum(ticket=>ticket.replies),notes:sum(ticket=>ticket.notes),statuses:sum(ticket=>ticket.status&&'to' in ticket.status?1:0),list:[...changed,...added]}}
}

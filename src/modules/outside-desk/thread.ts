import type {DeskMessage,DeskThread} from './contract'
import type {TicketState} from './store'

const spoken=(thread:DeskThread)=>thread.messages.filter(message=>message.public)
/** The last public message. What an answer is written to: a private note there does not change it. */
export const lastPublic=(thread:DeskThread)=>spoken(thread).at(-1)
/** A customer waits when the ticket is open there and nobody has answered their last message. */
export function threadState(thread:DeskThread):TicketState{
 return thread.ticket.status==='finished'?'finished':thread.ticket.status==='open'&&lastPublic(thread)?.from==='customer'?'waiting':'answered'
}
/** Since the first message nobody has answered. */
export function waitingSince(thread:DeskThread){
 const said=spoken(thread),answered=said.findLastIndex(message=>message.from==='company')
 return said[answered+1]?.at??null
}
/** The newest message of any kind: what a write whose answer was lost must be newer than. */
export const newest=(thread:DeskThread)=>thread.messages.at(-1)?.id??'0'
/** What was said in public after the message an answer was written to, or null when that message is no longer in sight. */
export function saidAfter(thread:DeskThread,base:string):DeskMessage[]|null{
 const said=spoken(thread),at=said.findIndex(message=>message.id===base)
 return at<0?null:said.slice(at+1)
}

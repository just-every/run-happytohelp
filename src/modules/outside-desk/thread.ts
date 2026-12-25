import type {DeskAnswer,DeskMessage,DeskNote,DeskThread,DeskTicket} from './contract'
import type {TicketState} from './store'

const spoken=(thread:Pick<DeskThread,'messages'>)=>thread.messages.filter(message=>message.public)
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
/** What the company answered in public on another ticket, or null when it never did. */
export function answersOn({number,url,subject,status}:DeskTicket,thread:Pick<DeskThread,'messages'|'cut'>|null):DeskAnswer|null{
 const said=thread?spoken(thread):[],all:DeskAnswer['all_answers']=[]
 let asked:string[]=[]
 for(const {from,text,author,author_id,at} of said){
  if(from==='customer'){asked.push(text);continue}
  all.push({asked:asked.length?asked.join('\n\n'):null,answer:text,author,author_id,at});asked=[]
 }
 const last=all.at(-1)
 return last?{number,url,subject,status,question:said.find(message=>message.from==='customer')?.text??'',answer:last.answer,answered_at:last.at,customer_wrote_since:asked.length>0,all_answers:all,older_answers:thread!.cut}:null
}
/** What the company wrote to itself on another ticket, the newest first. */
export const notesOn=({number,url,subject,status}:DeskTicket,thread:Pick<DeskThread,'messages'>|null):DeskNote[]=>(thread?.messages??[]).filter(message=>!message.public&&message.from==='company'&&message.text.trim())
 .map(({id,text,author,author_id,at,edited})=>({number,url,subject,status,id,note:text,author,author_id,at,edited:Boolean(edited)})).reverse()
/** The newest message of any kind: what a write whose answer was lost must be newer than. */
export const newest=(thread:DeskThread)=>thread.messages.at(-1)?.id??'0'
/** What was said in public after the message an answer was written to, or null when that message is no longer in sight. */
export function saidAfter(thread:DeskThread,base:string):DeskMessage[]|null{
 const said=spoken(thread),at=said.findIndex(message=>message.id===base)
 return at<0?null:said.slice(at+1)
}

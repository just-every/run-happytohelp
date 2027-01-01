import {redactRepositoryContent} from '../integrations/repository'
import type {DeskMessage,DeskThread,Vendor} from './contract'
import {time} from './desk-fetch'
import {threadState} from './thread'

const freshdesk:Record<string,string>={'2':'open','3':'pending','4':'resolved','5':'closed'}
const zendesk=['new','open','pending','hold','solved','closed']
export function providerStatus(vendor:Vendor,code:string|null){
 if(!code)return 'unknown'
 if(vendor==='freshdesk')return freshdesk[code]??'custom'
 return zendesk.includes(code)?code:'unknown'
}

/** Evidence for the last customer turn in the messages shown. Neither a private note
 * nor a desk status establishes contact. A timestamp tie cannot order opposite sides. */
function replyToCustomer(visible:DeskMessage[],older:boolean){
 const said=visible.filter(m=>m.public),asked=said.findLastIndex(m=>m.from==='customer')
 const unknown={public_reply:'unknown',unanswered_since:null,request_resolution:{state:'unverified',customer_message_id:null}}
 if(asked<0||said.some((m,i)=>m.uncertain||!m.at||i>0&&(m.at<said[i-1]!.at||m.at===said[i-1]!.at&&m.from!==said[i-1]!.from)))return unknown
 const lastReply=said.findLastIndex(m=>m.from==='company')
 // Point back to the customer's words even after a company reply. Order cannot prove what it addressed.
 const request_resolution={state:'unverified',customer_message_id:said[asked]!.id}
 if(lastReply>asked)return {public_reply:'seen',unanswered_since:null,request_resolution}
 return {public_reply:'none_seen',unanswered_since:older&&lastReply<0?null:said[lastReply+1]!.at,request_resolution}
}

/** The timer and a numbered read use the same evidence. A paused ticket can
 * rule out work even when nothing is known about contact or fulfilment. */
export function readState(vendor:Vendor,thread:DeskThread){
 const status=providerStatus(vendor,thread.ticket.status_code)
 if(status==='unknown'||status==='custom')return 'unknown'
 if(thread.ticket.status!=='open')return thread.ticket.status
 return replyToCustomer(thread.messages.slice(-50),thread.cut).public_reply==='unknown'?'unknown':threadState(thread)
}

/** A short public view for handoff, or a numbered read including private notes.
 * Cut only after redaction. An account identifies a sender, not who operated it. */
export function threadView(vendor:Vendor,thread:DeskThread,people:boolean,preview=false){
 const {ticket,messages,cut}=thread,all=preview?messages.filter(m=>m.public):messages
 const visible=all.slice(preview?-6:-50),older_messages=cut||visible.length<all.length,limit=preview?600:10000
 return {provider_status:providerStatus(vendor,ticket.status_code),status_code:ticket.status_code,updated_at:time(ticket.stamp)||null,
  ...replyToCustomer(visible,older_messages),older_messages,
  messages:visible.map(m=>{
   const text=redactRepositoryContent(m.text),show=people||!m.uncertain&&m.from==='company'
   return {id:m.id,from:m.uncertain?'unknown':m.from,public:m.public,at:m.at||null,
    author:show&&m.author?redactRepositoryContent(m.author):null,author_id:show?m.author_id:null,
    text:text.slice(0,limit),text_cut:text.length>limit}
  })}
}

import {classifyInboundEmail,emailEvidence} from '../../integrations/email-classification'
import {repeatsEarlierMail,unclearEmailReply,visibleEmailReply} from '../../integrations/email-reply'
import {asksForNoMoreMail} from '../../customers/asks-no-mail'
import type {HandlingRules} from './rules'
import {ReplayTicket,type Said,type Status} from './ticket'
import type {Handling,Lands,Note} from './words'

/** One conversation as it came over from the old service. */
export interface OldConversation {id:string;subject:string;channel:string;/** The requester's address. */email:string|null;/** Others who were in it. */people:string[]
 /** Marked here as somebody who wants no mail. */marked:boolean;blocked:boolean;/** Put into another ticket by hand. */merged:boolean
 /** How it stood when it was exported, and when that was last changed. */status:Status;changed_at:number|null;vendor_state:string;events:OldEvent[]}
export interface OldEvent {kind:'customer'|'answer'|'note';id:string;at:number;text:string;/** The customer's address, or the teammate's name. */by:string|null;files:boolean}
interface Course {old:OldConversation;/** The last thing the customer wrote. */last:Handling|null;/** Whether that is in a ticket. */filed:boolean;acts:number[]}
type Step={at:number;rank:number;run:()=>void}
const sameMoment=120000
const plain=(subject:string,text:string)=>(subject+'\n'+text).replace(/\s+/g,' ').trim().toLowerCase()
const finished=(status:Status)=>status==='solved'||status==='closed'

/** Files every message of the old service in the order it came, by the rules of the live intake (integrations/inbound-service.ts), and
 * lets its people answer when they did. Reads nothing, writes nothing: the tickets exist in memory only. The result is keyed by message. */
export function replayHandling(conversations:readonly OldConversation[],rules:HandlingRules,until:number):Map<string,Handling>{
 const handled=new Map<string,Handling>(),threads=new Map<string,ReplayTicket>(),tickets:ReplayTicket[]=[],byAddress=new Map<string,ReplayTicket[]>()
 const courses=new Map(conversations.map((old):[string,Course]=>[old.id,{old,last:null,filed:false,acts:old.events.filter(event=>event.kind!=='customer'&&!(old.merged&&event.kind==='note')).map(event=>event.at)}]))
 const seen=new Map<string,{at:number;conversation:string;message_id:string}[]>()
 const latest=(found:ReplayTicket[])=>found.reduce<ReplayTicket|undefined>((best,item)=>!best||item.updated>best.updated?item:best,undefined)
 const later=(at:number)=>(conversation:string)=>!!courses.get(conversation)?.acts.some(moment=>moment>at)

 function customer(course:Course,event:OldEvent){
  const {old}=course,said:Said={message_id:event.id,conversation_id:old.id,at:event.at,subject:old.subject},from=event.by,thread=threads.get(old.id)
  const handling:Handling={lands:'new',with:null,notes:[],told:[],mail:[]}
  handled.set(event.id,handling)
  const stop=(lands:Lands,...notes:Note[])=>{handling.lands=lands;handling.notes.push(...notes);course.last=handling;course.filed=false}
  const mail=old.channel==='email'
  if(!mail&&old.channel!=='widget')return stop('cannot_tell','not_connected')
  let words=event.text.trim(),program=false
  if(mail){
   words=visibleEmailReply(event.text)
   const unclear=!words&&!event.files&&unclearEmailReply(event.text)
   if(!words&&!unclear&&!repeatsEarlierMail(event.text))words=old.subject.trim()
   if(!words&&!event.files){
    // Whoever looks after the ticket hears of it once while such mail waits.
    if(thread){thread.until(event.at);if(!thread.answerHeld)thread.tell('held',event.at,handling);thread.answerHeld=true}
    return stop('held',unclear?'quote_unclear':'says_nothing')
   }
   const same=plain(old.subject,event.text),key=`${from}\n${same}`,earlier=seen.get(key)?.find(item=>from&&item.conversation!==old.id&&event.at-item.at<=sameMoment)
   if(earlier){
    const ticket=threads.get(earlier.conversation)
    if(ticket&&!thread)threads.set(old.id,ticket)
    handling.with={message_id:earlier.message_id,conversation_id:earlier.conversation};return stop('duplicate','same_words')
   }
   seen.set(key,[...seen.get(key)??[],{at:event.at,conversation:old.id,message_id:event.id}])
   // The import has no headers, so only the address and the subject can speak of a program here.
   // One address stands for both, so nothing here says that a program sent it from an address of its own.
   const author=from??'unknown@invalid.example'
   program=classifyInboundEmail(emailEvidence({envelopeFrom:author,headerFrom:author,subject:old.subject,headers:[]})).reasons.length>0
  }
  if(old.blocked)handling.notes.push('blocked_today')
  thread?.until(event.at)
  if(thread&&mail&&from&&thread.address&&!thread.people.has(from)){
   // It names the ticket, so whoever looks after that hears of it once while such mail waits.
   if(!thread.answerHeld)thread.tell('held',event.at,handling)
   thread.answerHeld=true
   return stop('held','not_on_ticket')
  }
  let ticket=thread
  if(thread?.status==='closed'){ticket=undefined;handling.notes.push('follow_up')}
  if(!ticket&&!thread&&mail){
   const own=from?byAddress.get(from)??[]:[]
   for(const item of own)item.until(event.at)
   ticket=latest(own.filter(item=>item.open&&item.channel==='email'))
   if(!ticket&&own.some(item=>item.open)){handling.notes.push('open_chat');handling.lands='cannot_tell'}
   else if(!from)handling.notes.push('no_address')
   else if(ticket){
    if(old.merged)handling.notes.push('merged')
    else handling.notes.push('other_matter')
    if(ticket.unsure)handling.notes.push('perhaps_solved')
   }
  }
  if(ticket){
   if(ticket===thread)ticket.remindedIfWaiting(event.at)
   handling.lands='joined';handling.with={message_id:ticket.first.message_id,conversation_id:ticket.first.conversation_id}
  }else{
   tickets.push(ticket=new ReplayTicket(rules,said,mail?'email':'widget',from,handling))
   if(from)byAddress.set(from,[...byAddress.get(from)??[],ticket])
  }
  for(const person of old.people)ticket.people.add(person)
  threads.set(old.id,ticket)
  if(program){ticket.quiet=true;handling.notes.push('looks_like_machine')}
  if(old.marked){ticket.quiet=true;handling.notes.push('marked')}
  else if(asksForNoMoreMail(words)||asksForNoMoreMail(old.subject))handling.notes.push('no_more_mail')
  ticket.customer(said,words,handling,ticket!==thread&&handling.lands==='joined')
  course.last=handling;course.filed=true
 }

 function answer(course:Course,{at,by}:OldEvent){
  const {old,last}=course,ticket=threads.get(old.id)
  if(!last)return
  if(!course.filed){
   const note:Note|null=last.lands==='duplicate'?'second_answer':last.lands==='held'?'answer_not_possible':null
   if(note&&!last.notes.includes(note))last.notes.push(note)
   return
  }
  if(!ticket)return
  ticket.until(at)
  ticket.answer(conversation=>conversation===old.id||!!courses.get(conversation)?.old.merged,at,by,last)
  ticket.unsure=true
 }

 /** The old service left the conversation in this state with its last answer or note. */
 function leave(course:Course,at:number,known:boolean){
  const {old}=course,ticket=threads.get(old.id)
  if(!ticket||!course.filed||old.merged&&ticket.from.size>1)return
  ticket.until(at)
  ticket.leave(old.id,finished(old.status)?'solved':old.status,at,known,later(at))
 }

 const steps:Step[]=[]
 for(const course of courses.values()){
  const {old,acts}=course,wrote=Math.max(...old.events.filter(event=>event.kind==='customer').map(event=>event.at))
  for(const event of old.events)if(event.kind!=='note')steps.push({at:event.at,rank:event.kind==='customer'?0:1,run:()=>event.kind==='customer'?customer(course,event):answer(course,event)})
  // The export says how a ticket ended and not when each state was set. A closed one was solved earlier, at the latest with the last change.
  const act=acts.at(-1),last=act!==undefined&&act>=wrote?act:null
  if(last!==null&&old.status!=='new'&&old.status!=='open')steps.push({at:last,rank:2,run:()=>leave(course,last,true)})
  else if(finished(old.status)&&old.changed_at!==null)steps.push({at:Math.max(old.changed_at,wrote),rank:2,run:()=>leave(course,Math.max(old.changed_at!,wrote),old.vendor_state==='solved')})
 }
 for(const step of steps.sort((a,b)=>a.at-b.at||a.rank-b.rank))if(step.at<=until)step.run()
 for(const ticket of tickets)ticket.until(until,true)
 return handled
}

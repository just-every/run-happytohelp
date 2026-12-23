import {automaticAnswer,classifyInboundEmail,emailEvidence,markedSpam} from '../../integrations/email-classification'
import {visibleEmailReply} from '../../integrations/email-reply'
import {emailAddress} from '../../integrations/inbound-routing'
import type {GivenEvent} from './cases'
import type {FilingRules} from './filing-rules'
import {ReplayTicket,type Filing,type Status} from './filing-ticket'

export type {Filing} from './filing-ticket'
type Step={at:number;rank:number;run:()=>void}
const sameMoment=120000
const plain=(event:GivenEvent)=>[event.title??'',event.customer].join('\n').replace(/\s+/g,' ').trim().toLowerCase()
/** What the customer wrote between or below quoted lines. */
function wroteBelow(raw:string){
 const lines=raw.split(/\r?\n/),quote=lines.findIndex(line=>/^\s*>/.test(line))
 return quote>=0&&!!visibleEmailReply(lines.slice(quote).join('\n'))
}

/** Files every message in the order it came, as the live intake would (integrations/inbound-service.ts), and lets the people of
 * the old service answer and set the ticket when they did. Reads nothing, writes nothing: the tickets exist in memory only. */
export function fileEvents(events:readonly GivenEvent[],rules:FilingRules,until:number):Map<string,Filing>{
 const filings=new Map<string,Filing>(),placed=new Map<string,ReplayTicket>(),threads=new Map<string,ReplayTicket>(),tickets:ReplayTicket[]=[]
 const seen:{event:GivenEvent;from:string|null}[]=[]
 const latest=(found:ReplayTicket[])=>found.reduce<ReplayTicket|undefined>((best,item)=>!best||item.updated>best.updated?item:best,undefined)

 function customer(event:GivenEvent){
  const filing:Filing={id:event.id,lands:'new',notes:[],mail:[]},channel=event.channel??'email',from=emailAddress(event.from)
  filings.set(event.id,filing)
  const stop=(lands:Filing['lands'],note:Filing['notes'][number])=>{filing.lands=lands;filing.notes.push(note)}
  if(channel==='other')return stop('cannot_tell','not_connected')
  let words=event.customer.trim(),automatic=false,answersUs=false
  if(channel==='email'){
   const evidence=emailEvidence({envelopeFrom:from??'unknown@invalid.example',headerFrom:from,subject:event.title,headers:(event.headers??[]).map(({name,value})=>({key:name,value}))})
   words=visibleEmailReply(event.customer)
   if(!words&&!event.has_file)return stop('refused',event.customer.trim()?'no_words_left':'no_words')
   const copy=seen.find(item=>event.message_id&&item.event.message_id===event.message_id)
   const twin=copy??seen.find(item=>!(event.message_id&&item.event.message_id)&&from&&item.from===from&&item.event.conversation!==event.conversation&&event.at-item.event.at<=sameMoment&&plain(item.event)===plain(event))
   if(twin){
    const ticket=placed.get(twin.event.id)
    if(ticket&&!threads.has(event.conversation))threads.set(event.conversation,ticket)
    filing.with=twin.event.id;return stop('duplicate',copy?'same_message_id':'same_words')
   }
   seen.push({event,from})
   if(markedSpam(evidence))return stop('held','spam')
   const {automatic:machine,reasons}=classifyInboundEmail(evidence)
   automatic=machine;answersUs=machine&&automaticAnswer(evidence)
   if(reasons.length)filing.notes.push(machine?'machine':'looks_like_machine')
   if(wroteBelow(event.customer))filing.notes.push('below_quote')
  }
  const thread=threads.get(event.conversation)??(event.follows?threads.get(event.follows):undefined)
  let ticket=thread
  thread?.until(event.at)
  if(thread&&channel==='email'&&from&&thread.from&&!thread.people.has(from))return stop('held','not_on_ticket')
  if(thread?.status==='closed'){ticket=undefined;filing.notes.push('follow_up')}
  if(!thread&&channel==='email'){
   const own=from?tickets.filter(item=>item.from===from):[]
   for(const item of own)item.until(event.at)
   // An absence notice that names no thread answers our latest mail to this address, whatever became of the ticket.
   ticket=answersUs?latest(own.filter(item=>item.answered!==null&&item.status!=='closed')):undefined
   ticket??=latest(own.filter(item=>item.open&&item.channel==='email'))
   if(!ticket&&own.some(item=>item.open))stop('cannot_tell','open_chat')
   else if(!from&&tickets.some(item=>item.open))stop('cannot_tell','no_address')
   else if(ticket&&!automatic)filing.notes.push('other_matter')
  }
  if(ticket){filing.lands='joined';filing.with=ticket.first.id}
  else tickets.push(ticket=new ReplayTicket(rules,event,channel==='chat'?'widget':'email',from,filing))
  threads.set(event.conversation,ticket);placed.set(event.id,ticket)
  if(filing.notes.some(note=>note==='machine'||note==='looks_like_machine'))ticket.machine=true
  for(const address of event.cc??[]){const person=emailAddress(address);if(person)ticket.people.add(person)}
  // A program's answer in an existing ticket opens nothing again and starts no wait.
  if(!(automatic&&filing.lands==='joined'))ticket.customer(event,words,filing)
  if(event.no_more_mail){filing.notes.push('no_more_mail');ticket.noMoreMail=true}
 }

 const steps:Step[]=[],given=new Set<string>()
 for(const event of events){
  if(given.has(event.id))continue
  given.add(event.id)
  // A message that opened or joined nothing leaves nobody a ticket to answer in or to set.
  const act=(at:number,run:(ticket:ReplayTicket)=>void)=>()=>{const ticket=placed.get(event.id);if(ticket){ticket.until(at);run(ticket)}}
  steps.push({at:event.at,rank:0,run:()=>customer(event)})
  if(event.old?.text&&event.old.at!==null)steps.push({at:event.old.at,rank:1,run:act(event.old.at,ticket=>ticket.answer(event,event.old!.at!))})
  for(const {status,at} of event.states??[])steps.push({at,rank:2,run:act(at,ticket=>ticket.set(status as Status,at,event))})
 }
 for(const step of steps.sort((a,b)=>a.at-b.at||a.rank-b.rank))if(step.at<=until||step.rank===0)step.run()
 for(const ticket of tickets)ticket.until(until)
 return filings
}

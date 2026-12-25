import type {DeskAnswer,DeskCoverage,DeskThread,DeskTicket} from './contract'
import {readable} from './contract'
import {answersOn} from './thread'
import {lineOf} from './words'

/** Another ticket of the desk, as one of its lists shows it. */
export interface Other {
 ticket:DeskTicket
 /** The customer's first message. */
 asked:string
 changed:number
 /** The same person as on the ticket that is being answered. */
 own:boolean
 /** Whether the desk says that somebody of the company answered. Null when it does not say. */
 answered:boolean|null
 /** The desk's own search found all the words in it. */
 found:boolean
}
/** Unfinished tickets take at most this many of the places that the words fill, so that settled answers are never crowded out. */
const unfinishedMost=2,latelyMost=12
const split=(text:string)=>text.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
/** The same word, also with another ending: pad and pads, stick and sticky. */
function alike(a:string,b:string){
 const [short,long]=a.length<b.length?[a,b]:[b,a]
 return long.startsWith(short)&&(long===short||long.length-short.length<=(short.length>3?3:short.length>2?1:0))
}
/** Chooses among these tickets by the words, then by the customer, and opens what it chose. An unfinished ticket counts like a finished
 * one when the company answered there: what the team told somebody this morning is mostly on a ticket that still waits. One that nobody
 * answered is never taken for an answer. */
export async function earlierAnswers(all:readonly Other[],{words,not,limit}:{words:readonly string[];not:readonly string[];limit:number},open:(number:string)=>Promise<Pick<DeskThread,'messages'|'cut'>|null>):Promise<{answers:(DeskAnswer&{own:boolean})[]}&Pick<DeskCoverage,'compared'|'matched'|'customer_tickets'|'customer_not_shown'|'answered_lately'|'left_out'>>{
 const others=all.filter(({ticket,answered})=>!not.includes(ticket.number)&&(ticket.status==='finished'||answered!==false)),wanted=[...new Set(words.map(word=>word.toLowerCase()))]
 const texts=others.map(({ticket,asked})=>({subject:split(ticket.subject),asked:split(asked)})),has=(text:string[],word:string)=>text.some(own=>alike(own,word))
 // A word that stands in few of these tickets says more than one that stands in most.
 const weight=new Map(wanted.map(word=>[word,Math.log2(1+others.length/Math.max(1,texts.filter(text=>has(text.subject,word)||has(text.asked,word)).length))]))
 const total=[...weight.values()].reduce((sum,value)=>sum+value,0)
 const score=new Map(others.map((other,index)=>{
  const text=texts[index]!,by=wanted.reduce((sum,word)=>sum+(has(text.subject,word)?2:has(text.asked,word)?1:0)*weight.get(word)!,0)
  return [other,(wanted.includes(other.ticket.number)?1000:0)+Math.max(by,other.found?total:0)]
 }))
 const silent=(other:Other)=>Number(other.answered===false),newer=(a:Other,b:Other)=>silent(a)-silent(b)||b.changed-a.changed
 const near=others.filter(other=>score.get(other)!>0).sort((a,b)=>score.get(b)!-score.get(a)!||Number(b.own)-Number(a.own)||newer(a,b)),mine=others.filter(({own})=>own).sort(newer)
 let unfinished=0
 const first=near.filter(({ticket})=>ticket.status==='finished'||wanted.includes(ticket.number)||++unfinished<=unfinishedMost),chosen=[...new Set([...first,...near])].slice(0,limit)
 chosen.push(...mine.filter(other=>!chosen.includes(other)).slice(0,limit+1-chosen.length))
 const opened=await Promise.all(chosen.map(async other=>{const thread=await readable(()=>open(other.ticket.number));return {other,thread,answer:answersOn(other.ticket,thread??null)}}))
 const answers=opened.flatMap(({other,answer})=>answer?[{...answer,own:other.own}]:[]),shown=new Set(opened.filter(({answer})=>answer).map(({other})=>other))
 return {answers,compared:others.length,matched:near.length,customer_tickets:mine.length,
  customer_not_shown:mine.filter(other=>!shown.has(other)).slice(0,10).map(other=>{const tried=opened.find(item=>item.other===other);return {number:other.ticket.number,subject:lineOf(other.ticket.subject),why:!tried?'not_opened':tried.thread===undefined?'not_readable':'no_public_answer'}}),
  answered_lately:others.filter(other=>other.answered&&!chosen.includes(other)).sort(newer).slice(0,latelyMost).map(({ticket,asked})=>({number:ticket.number,subject:lineOf(ticket.subject,100),asked:lineOf(asked,160),status:ticket.status})),
  left_out:chosen.length-answers.length}
}

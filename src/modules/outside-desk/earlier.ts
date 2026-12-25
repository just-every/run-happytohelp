import type {DeskAnswer,DeskCoverage,DeskNote,DeskThread,DeskTicket} from './contract'
import {readable} from './contract'
import {answersOn,notesOn} from './thread'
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
/** What the agent asks for. `current`: the subject and first message of the ticket it answers. `corrected`: tickets on which a person
 * changed or replaced a draft of the agent. `room`: how many more tickets the desk has room for now. */
export interface Asked {words:readonly string[];current:string;not:readonly string[];corrected:readonly string[];room:()=>number}
/** The newest tickets that the words find always come, as many as `newestMost`. Unfinished ones take at most `unfinishedMost` of these
 * places, so that settled answers are never crowded out. A busy subject has more than that, and the newest are not those that say the
 * most, so up to `bestMost` others come by how well they fit, two of them first where a person corrected the agent. `silentMost`: tickets that nobody answered, for what colleagues noted there. */
const newestMost=3,unfinishedMost=2,bestMost=5,silentMost=3,latelyMost=12
const split=(text:string)=>text.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
/** The same word, also with another ending: pad and pads, stick and sticky. */
function alike(a:string,b:string){
 const [short,long]=a.length<b.length?[a,b]:[b,a]
 return long.startsWith(short)&&(long===short||long.length-short.length<=(short.length>3?3:short.length>2?1:0))
}
/** How much two texts have in common, where a word that few tickets use counts more. */
function closeness(texts:readonly ReadonlySet<string>[],current:string){
 const used=new Map<string,number>(),mine=new Set(split(current))
 for(const text of texts)for(const word of text)used.set(word,(used.get(word)??0)+1)
 const rare=(word:string)=>Math.log2(1+texts.length/used.get(word)!)
 return (text:ReadonlySet<string>)=>{
  let shared=0,all=0
  for(const word of text){const weight=rare(word);all+=weight;if(mine.has(word))shared+=weight}
  return all?shared/Math.sqrt(all):0
 }
}
/** Chooses among these tickets by the words, then by the customer, and opens what it chose. An unfinished ticket counts like a finished
 * one when the company answered there: what the team told somebody this morning is mostly on a ticket that still waits. One that nobody
 * answered is never taken for an answer. What colleagues wrote to each other on the opened tickets comes apart from the answers. */
export async function earlierAnswers(all:readonly Other[],{words,current,not,corrected,room}:Asked,open:(number:string)=>Promise<Pick<DeskThread,'messages'|'cut'>|null>):Promise<{answers:(DeskAnswer&{own:boolean})[];notes:(DeskNote&{own:boolean})[]}&Pick<DeskCoverage,'compared'|'matched'|'customer_tickets'|'customer_not_shown'|'answered_lately'|'left_out'>>{
 const allowed=all.filter(({ticket})=>!not.includes(ticket.number)),isSilent=({ticket,answered}:Other)=>ticket.status!=='finished'&&answered===false
 const others=allowed.filter(other=>!isSilent(other)),wanted=[...new Set(words.map(word=>word.toLowerCase()))]
 const texts=new Map(allowed.map(other=>[other,{subject:split(other.ticket.subject),asked:split(other.asked)}])),has=(text:string[],word:string)=>text.some(own=>alike(own,word))
 // A word that stands in few of these tickets says more than one that stands in most.
 const weight=new Map(wanted.map(word=>[word,Math.log2(1+others.length/Math.max(1,others.filter(other=>has(texts.get(other)!.subject,word)||has(texts.get(other)!.asked,word)).length))]))
 const total=[...weight.values()].reduce((sum,value)=>sum+value,0)
 const score=new Map(allowed.map(other=>{
  const text=texts.get(other)!,by=wanted.reduce((sum,word)=>sum+(has(text.subject,word)?2:has(text.asked,word)?1:0)*weight.get(word)!,0)
  return [other,(wanted.includes(other.ticket.number)?1000:0)+Math.max(by,other.found?total:0)]
 }))
 const distinct=new Map([...texts].map(([other,{subject,asked}])=>[other,new Set([...subject,...asked])])),fits=closeness([...distinct.values()],current),close=new Map([...distinct].map(([other,text])=>[other,fits(text)]))
 const silent=(other:Other)=>Number(other.answered===false),newer=(a:Other,b:Other)=>silent(a)-silent(b)||b.changed-a.changed,byWords=(a:Other,b:Other)=>score.get(b)!-score.get(a)!
 const best=(a:Other,b:Other)=>byWords(a,b)||close.get(b)!-close.get(a)!||newer(a,b),found=(other:Other)=>score.get(other)!>0
 const near=others.filter(found).sort((a,b)=>byWords(a,b)||Number(b.own)-Number(a.own)||newer(a,b)),mine=others.filter(({own})=>own).sort(newer)
 let unfinished=0
 const settled=near.filter(({ticket})=>ticket.status==='finished'||wanted.includes(ticket.number)||++unfinished<=unfinishedMost),newest=[...new Set([...settled,...near])].slice(0,newestMost)
 const first=[...newest,...mine.filter(other=>!newest.includes(other)).slice(0,newestMost+1-newest.length)]
 const taught=(other:Other)=>corrected.includes(other.ticket.number)
 const rest=near.filter(other=>!first.includes(other)).sort(best),lessons=rest.filter(taught).slice(0,2),more=[...lessons,...rest.filter(other=>!lessons.includes(other))].slice(0,bestMost)
 const noted=allowed.filter(other=>isSilent(other)&&found(other)).sort((a,b)=>Number(b.changed>b.ticket.opened_at)-Number(a.changed>a.ticket.opened_at)||best(a,b)).slice(0,silentMost)
 const read=(chosen:readonly Other[])=>Promise.all(chosen.map(async other=>{const thread=await readable(()=>open(other.ticket.number));return {other,thread,answer:answersOn(other.ticket,thread??null)}}))
 // The first are opened whatever the desk has left. The others only while it has room for the longest ticket.
 const opened=await read(first),left=[...more.slice(0,2),...noted,...more.slice(2)]
 for(let many=room();left.length&&many>0;many=room())opened.push(...await read(left.splice(0,many)))
 opened.sort((a,b)=>best(a.other,b.other))
 const answers=opened.flatMap(({other,answer})=>answer?[{...answer,own:other.own}]:[]),shown=new Set(opened.filter(({answer})=>answer).map(({other})=>other)),chosen=opened.map(({other})=>other)
 return {answers,notes:opened.flatMap(({other,thread})=>notesOn(other.ticket,thread??null).map(note=>({...note,own:other.own}))),compared:others.length,matched:near.length,customer_tickets:mine.length,
  customer_not_shown:mine.filter(other=>!shown.has(other)).slice(0,10).map(other=>{const tried=opened.find(item=>item.other===other);return {number:other.ticket.number,subject:lineOf(other.ticket.subject),why:!tried?'not_opened':tried.thread===undefined?'not_readable':'no_public_answer'}}),
  answered_lately:others.filter(other=>other.answered&&!chosen.includes(other)).sort(newer).slice(0,latelyMost).map(({ticket,asked})=>({number:ticket.number,subject:lineOf(ticket.subject,100),asked:lineOf(asked,160),status:ticket.status})),
  left_out:chosen.length-answers.length}
}

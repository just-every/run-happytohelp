import type {Env} from '../../platform/env'
import {DeskError,type DeskMessage,type DeskThread,type OutsideDesk} from './contract'
import type {Outcome} from './outcome'
import type {WriteRow} from './store'
import {saidAfter} from './thread'
import {sameWords} from './words'

/** What became of a question to the team. It stands until a teammate writes on the ticket after it or the agent takes it back.
 * `ended`: the ticket was finished, or somebody removed the question, and nobody had answered it. `carried`: a newer draft asks it now. */
export type QuestionState='stands'|'answered'|'taken_back'|'ended'|'carried'
/** Kept in `rests_on`, so a question needs no column of its own and an older version reads its row as any other note. `question`: the
 * note is only a question. `asks`: the one line above a draft. `takes_back`: the questions that this note ends, by their ids. They count
 * as taken back once the note is there. `carries`: the draft whose open question this one asks on. */
interface Kept {question?:QuestionState;asks?:{text:string;state:QuestionState;at:number};takes_back?:string[];carries?:string}
export type OwnWrite=Pick<WriteRow,'id'|'ticket_id'|'kind'|'state'|'base_id'|'content'|'body'|'rests_on'|'remote_id'|'outcome'|'created_at'>
export const ownColumns='id,ticket_id,kind,state,base_id,content,body,rests_on,remote_id,outcome,created_at'
const kept=(row:Pick<WriteRow,'rests_on'>)=>JSON.parse(row.rests_on) as Kept
export const isQuestion=(row:Pick<WriteRow,'rests_on'>)=>kept(row).question!==undefined
/** What a note asks the team, whether it is only a question or a draft with one above it. */
export const askedIn=(row:Pick<OwnWrite,'rests_on'|'content'|'created_at'>)=>{const {question,asks}=kept(row);return question!==undefined?{text:row.content??'',state:question,at:row.created_at}:asks}
/** The same for a statement. `column`: rests_on of the row. */
export const notAQuestion=(column='rests_on')=>`json_extract(${column},'$.question') IS NULL`
export const askedState=(column='rests_on')=>`coalesce(json_extract(${column},'$.question'),json_extract(${column},'$.asks.state'))`
/** Notes what became of a question that still stood. */
export const settleQuestion=(env:Env,row:OwnWrite,state:QuestionState)=>env.DB.prepare(`UPDATE outside_writes SET rests_on=json_set(rests_on,?,?) WHERE id=? AND content IS NOT NULL AND ${askedState()}='stands'`)
 .bind(isQuestion(row)?'$.question':'$.asks.state',state,row.id)
/** Longer than any desk takes to show a note in its own list. */
const shownWithin=600000

const isOurs=(message:DeskMessage,own:readonly OwnWrite[])=>own.some(({remote_id,body})=>remote_id===null?body!==null&&sameWords(body,message.text):remote_id===message.id)
/** Our own note as it stands there, or undefined when it is gone or a person changed it. Such a note is theirs and is left alone. */
export function untouched(thread:DeskThread,row:OwnWrite){
 const message=thread.messages.find(({id})=>id===row.remote_id)
 return message&&!message.public&&!message.edited&&row.body!==null&&sameWords(message.text,row.body)?message:undefined
}
/** `own`: everything HappyToHelp wrote on this ticket. Only what somebody else of the company writes answers a question. */
export function questionNow(thread:DeskThread,row:OwnWrite,own:readonly OwnWrite[]):QuestionState{
 const before=askedIn(row)!.state
 if(before!=='stands')return before
 const at=thread.messages.findIndex(({id})=>id===row.remote_id)
 if(at>=0&&(thread.messages[at]!.edited||thread.messages.slice(at+1).some(message=>message.from==='company'&&!isOurs(message,own))))return 'answered'
 if(own.some(other=>other.state==='done'&&kept(other).takes_back?.includes(row.id)))return 'taken_back'
 if(own.some(other=>other.state==='done'&&kept(other).carries===row.id))return 'carried'
 return thread.ticket.status==='finished'||at<0&&!thread.cut&&row.created_at<Date.now()-shownWithin?'ended':'stands'
}
/** What an earlier draft became once a newer one is there. Null: a person answered after it, so it belongs to that answer and stays. */
export function pastOutcome(thread:DeskThread,letter:OwnWrite):Outcome|null{
 if(letter.outcome)return letter.outcome as Outcome
 const said=saidAfter(thread,letter.base_id)
 return !said?null:!said[0]?'replaced':said[0].from==='customer'?'overtaken':null
}
/** A draft that nobody used and that a newer one takes the place of. */
export const isPast=(thread:DeskThread,letter:OwnWrite)=>['replaced','overtaken'].includes(pastOutcome(thread,letter)??'')

/** Leaves one current draft on each of these tickets. The older ones are recorded as past and, where the desk can take a note away, taken
 * away, and so are questions the agent took back. The newer note has to be there first, so a lost answer leaves two notes for some
 * minutes and never none. Nothing a person wrote or changed is touched. Returns the tickets where something is left for a later
 * look. `room`: whether this run may still ask the desk. */
export async function tidyNotes(env:Env,desk:OutsideDesk,projectId:string,read:readonly {id:string;thread:DeskThread}[],room=()=>true){
 const again=new Set<string>()
 if(!read.length)return again
 const {results}=await env.DB.prepare(`SELECT ${ownColumns} FROM outside_writes WHERE project_id=? AND state='done' AND ticket_id IN (SELECT value FROM json_each(?)) ORDER BY created_at,id`)
  .bind(projectId,JSON.stringify(read.map(({id})=>id))).all<OwnWrite>(),now=Date.now()
 const statements:D1PreparedStatement[]=[],past:{ticket:string;thread:DeskThread;note:OwnWrite;by:OwnWrite}[]=[]
 for(const {id,thread} of read){
  const own=results.filter(row=>row.ticket_id===id),letters=own.filter(row=>row.kind==='note'&&!isQuestion(row)&&row.body!==null),current=letters.pop()
  for(const letter of letters)if(isPast(thread,letter)){
   if(!letter.outcome)statements.push(env.DB.prepare('UPDATE outside_writes SET outcome=?,outcome_at=? WHERE id=? AND outcome IS NULL').bind(pastOutcome(thread,letter),now,letter.id))
   past.push({ticket:id,thread,note:letter,by:current!})
  }
  for(const question of own.filter(askedIn)){
   const state=questionNow(thread,question,own),by=own.find(row=>kept(row).takes_back?.includes(question.id))
   if(state!==askedIn(question)!.state)statements.push(settleQuestion(env,question,state))
   // The line above a draft goes with that draft.
   if(isQuestion(question)&&state==='taken_back'&&by)past.push({ticket:id,thread,note:question,by})
  }
 }
 if(statements.length)await env.DB.batch(statements)
 if(desk.remove)for(const {ticket,thread,note,by} of past){
  const message=untouched(thread,note)
  if(!message||again.has(ticket))continue
  if(!thread.messages.some(({id})=>id===by.remote_id)){if(by.created_at>now-shownWithin)again.add(ticket);continue}
  if(!room()){again.add(ticket);continue}
  try{if(await desk.remove(message.id)==='lost')again.add(ticket)}
  catch(error){if(!(error instanceof DeskError))throw error;again.add(ticket)}
 }
 return again
}

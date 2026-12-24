import type {DeskThread} from './contract'
import type {WriteRow} from './store'
import {saidAfter} from './thread'
import {likeness,sameWords} from './words'

export type Outcome='sent_as_written'|'sent_changed'|'thrown_away'|'overtaken'|'replaced'
/** A draft can leave the owner a choice: a question, then each answer below a line such as “--- If you say yes”. He sends one of
 * them, so each counts by itself. A line of dashes without words divides nothing. */
const suggested=(content:string)=>[content,...content.split(/^[^\S\n]*-{3,}[^\S\n]*[\p{L}\p{N}].*$/mu).slice(1).filter(answer=>answer.trim())]
/** What became of a draft, read from what was said in public after the message it answers. Null while nobody has done anything.
 * `sent_changed`: at least half of the words are shared. Then what the person sent is a correction the agent can learn from.
 * `own`: the public answers HappyToHelp sent itself. One in other words replaced the draft, and nobody corrected anything. */
export function draftOutcome(thread:DeskThread|null,draft:Pick<WriteRow,'base_id'|'content'>,own:ReadonlySet<string|null>):{outcome:Outcome;sent:string|null}|null{
 const ended={outcome:'thrown_away' as const,sent:null}
 if(!thread)return ended
 const next=saidAfter(thread,draft.base_id)?.[0]
 if(!next)return thread.ticket.status==='finished'?ended:null
 if(next.from==='customer')return {outcome:'overtaken',sent:null}
 const answers=suggested(draft.content??'')
 if(answers.some(answer=>sameWords(next.text,answer)))return {outcome:'sent_as_written',sent:null}
 if(own.has(next.id))return {outcome:'replaced',sent:null}
 return answers.some(answer=>likeness(next.text,answer)>=.5)?{outcome:'sent_changed',sent:next.text}:ended
}
export function median(values:readonly number[]){
 const sorted=[...values].sort((a,b)=>a-b),middle=Math.floor(sorted.length/2)
 return !sorted.length?null:sorted.length%2?sorted[middle]!:Math.round((sorted[middle-1]!+sorted[middle]!)/2)
}

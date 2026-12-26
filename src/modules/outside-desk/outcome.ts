import type {DeskThread} from './contract'
import type {WriteRow} from './store'
import {saidAfter} from './thread'
import {likeness,sameWords} from './words'

export type Outcome='sent_as_written'|'sent_changed'|'thrown_away'|'overtaken'|'replaced'
/** What became of a draft, read from what was said in public after the message it answers. Null while a later read can settle it.
 * `sent_changed`: at least half of the words are shared. `thrown_away` with `sent`: a person answered in words of their own. Both are
 * what the agent can learn from.
 * `own`: the public answers HappyToHelp sent itself. One in other words replaced the draft, and nobody corrected anything. */
export function draftOutcome(thread:DeskThread|null,draft:Pick<WriteRow,'base_id'|'remote_id'|'content'>,own:ReadonlySet<string|null>):{outcome:Outcome;sent:string|null}|null{
 const ended={outcome:'thrown_away' as const,sent:null}
 if(!thread)return ended
 const next=saidAfter(thread,draft.base_id)?.[0]
 if(!next)return thread.ticket.status==='finished'?ended:null
 if(next.from==='customer')return {outcome:'overtaken',sent:null}
 // A look can read the answer before the note lands and settle after the write succeeds.
 // Even a finished ticket can have a missing note. Leave the outcome open for a fuller read.
 const note=thread.messages.findIndex(message=>!message.public&&message.id===draft.remote_id)
 if(note<0)return null
 // The desk can give both the same second. Compare their places in the thread.
 if(note>thread.messages.indexOf(next))return ended
 const words=draft.content??''
 if(sameWords(next.text,words))return {outcome:'sent_as_written',sent:null}
 if(own.has(next.id))return {outcome:'replaced',sent:null}
 return likeness(next.text,words)>=.5?{outcome:'sent_changed',sent:next.text}:{...ended,sent:next.text}
}
/** The drafts that the agent can learn from, as a condition on outside_writes. */
export const corrected="outcome IN ('sent_changed','thrown_away') AND sent_text IS NOT NULL"
export function median(values:readonly number[]){
 const sorted=[...values].sort((a,b)=>a-b),middle=Math.floor(sorted.length/2)
 return !sorted.length?null:sorted.length%2?sorted[middle]!:Math.round((sorted[middle-1]!+sorted[middle]!)/2)
}

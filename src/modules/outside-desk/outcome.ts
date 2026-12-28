import type {DeskThread} from './contract'
import type {WriteRow} from './store'
import {likeness,sameWords} from './words'

type Outcome='sent_as_written'|'sent_changed'|'thrown_away'|'overtaken'|'replaced'
type Comparison='later'|'answered_first'|'unknown'|'finished'
type Finding={outcome:Outcome|null;comparison:Comparison|null;sent:string|null}
const unknown:Finding={outcome:null,comparison:'unknown',sent:null}

/** Compare only the first public turn after the customer. A later follow-up cannot rescue
 * a note that arrived too late. IDs identify messages, never their order within a second. */
export function draftOutcome(thread:DeskThread|null,draft:Pick<WriteRow,'base_id'|'remote_id'|'content'|'body'>,own:ReadonlySet<string|null>):Finding|null{
 if(!thread)return unknown
 const {messages}=thread,base=messages.findIndex(m=>m.public&&m.id===draft.base_id)
 if(base<0||!messages[base]!.at||messages[base]!.uncertain)return unknown
 // Older versions could also draft against an already public company answer.
 const replies=messages[base]!.from==='customer'?messages.slice(base+1).filter(m=>m.public):[messages[base]!]
 const [next]=replies
 if(!next&&thread.ticket.status!=='finished')return null
 // A tie between public turns also leaves us unable to pick the first one.
 if(next&&(next.uncertain||!next.at||next.at<messages[base]!.at||replies.slice(1).some(m=>m.at<=next.at)))return unknown
 if(next?.from==='customer')return {outcome:'overtaken',comparison:null,sent:null}
 const position=messages.findIndex(m=>m.id===draft.remote_id),note=messages[position]
 if(!note||note.public||note.uncertain||note.from!=='company'||position<=base||note.at<messages[base]!.at)return unknown
 if(!next)return {outcome:null,comparison:'finished',sent:null}
 if(messages.indexOf(next)<position)return next.at<note.at?{outcome:null,comparison:'answered_first',sent:null}:unknown
 if(next.at<=note.at||note.edited||next.edited||!draft.body||!sameWords(note.text,draft.body))return unknown
 if(!draft.content||sameWords(next.text,'')||sameWords(draft.content,''))return unknown
 const words=draft.content
 if(sameWords(next.text,words))return {outcome:'sent_as_written',comparison:'later',sent:null}
 if(own.has(next.id))return {outcome:'replaced',comparison:null,sent:null}
 return {outcome:likeness(next.text,words)>=.5?'sent_changed':'thrown_away',comparison:'later',sent:next.text}
}

/** outcome_at closes a check even when no comparison was possible. Keep only the category
 * with the counts. Earlier versions saved word matches without checking the private note. */
export const laterAnswer=(column='rests_on')=>`json_extract(${column},'$.comparison')='later'`
export const recordedOutcome=`CASE
 WHEN outcome IN ('overtaken','replaced') OR ${laterAnswer()} THEN outcome
 WHEN json_extract(rests_on,'$.comparison') IN ('answered_first','finished') THEN json_extract(rests_on,'$.comparison')
 WHEN outcome IS NOT NULL OR outcome_at IS NOT NULL OR content IS NULL THEN 'unknown' END`
export const corrected=`${laterAnswer()} AND outcome IN ('sent_changed','thrown_away') AND sent_text IS NOT NULL`
export function median(values:readonly number[]){
 const sorted=[...values].sort((a,b)=>a-b),middle=Math.floor(sorted.length/2)
 return !sorted.length?null:sorted.length%2?sorted[middle]!:Math.round((sorted[middle-1]!+sorted[middle]!)/2)
}

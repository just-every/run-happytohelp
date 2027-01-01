import type {Env} from '../../platform/env'
import {KEEP_DAYS} from './keep'
import {recordedOutcome} from './outcome'
import {askedState,notAQuestion} from './own-notes'
import {vendorName,type DeskRow} from './store'

interface Waited {tickets:number;median_minutes:number|null}
interface Measurement extends Waited {checked_at?:number;search?:{at?:number;listed:number;pending:number;unreadable:number}}
const before=(row:Pick<DeskRow,'before_json'>):Measurement|null=>row.before_json?JSON.parse(row.before_json):null
/** The internal cursor can be moved back to revisit a partial look. */
export const lastLook=(row:Pick<DeskRow,'before_json'|'looked_at'>)=>before(row)?.checked_at??row.looked_at
/** The last successful open search, not the number of waits or the limit on the list shown to the agent. */
export function reach(row:DeskRow){
 const search=before(row)?.search,looks_at=search?.listed??null,beyond=looks_at===null||row.open_total===null?null:Math.max(0,row.open_total-looks_at)
 const coverage=[
  row.look_error&&'The last look failed. Saved waits may be out of date.',
  'Saved waits can lag behind the desk. Last look can skip a ticket whose update time stayed the same. Open it by number before using a draft. Only tickets visible to the connected account are covered.',
  row.vendor==='freshdesk'?'Freshdesk searches status Open in no guaranteed order.':'Zendesk searches new and open tickets by oldest opening. Only the newest 100 comments per ticket are checked.',
  search?`The last successful search listed ${looks_at} of ${row.open_total} results.`:'Search coverage is not yet known.',
  search&&!search.at&&'The time of that search is unknown.',
  search?.pending&&`That look left ${search.pending} ${search.pending===1?'thread':'threads'} still to read.`,
  search?.unreadable&&`${search.unreadable} could not be read in full.`,
  (row.look_error||beyond||search?.pending||search?.unreadable)&&'A longer wait may be missing. Check the oldest open tickets in the desk.',
 ].filter(Boolean).join(' ')
 return {looks_at,beyond,searched_at:search?.at??null,coverage}
}
// Older drafts could start from the very public answer that ended the wait. Until a
// fresh thread establishes the order they have no verified comparison.
const result=`coalesce(${recordedOutcome},CASE WHEN t.state='answered' AND w.base_id=t.last_public_id THEN 'unknown' ELSE 'waiting' END)`
const tickets='outside_tickets t ON t.id=w.ticket_id AND t.project_id=w.project_id'
const draft=`w.kind='note' AND w.state='done' AND ${notAQuestion('w.rests_on')}`
const notes=`w.project_id=? AND ${draft}`
const onTicket=`w.ticket_id=t.id AND w.project_id=t.project_id AND ${draft}`
// has_draft belongs to the saved public message. The newest draft on the ticket
// may be for an earlier message, or for one a numbered read found before a look.
export const waitingDrafts=`EXISTS(SELECT 1 FROM outside_writes w WHERE ${onTicket} AND w.base_id=t.last_public_id) has_draft,
 (SELECT json_object('note_id',w.remote_id,'for_message_id',w.base_id,'drafted_at',w.created_at)
  FROM outside_writes w WHERE ${onTicket} AND w.content IS NOT NULL ORDER BY w.created_at DESC,w.id LIMIT 1) latest_draft`
/** Read the counts and, only for settings, the matching tickets in one snapshot. */
async function measure(env:Env,row:DeskRow,withTickets:boolean){
 const initial=before(row)
 const drafts={written:0,sent_as_written:0,sent_changed:0,thrown_away:0,answered_first:0,unknown:0,finished:0,overtaken:0,replaced:0,waiting:0}
 const [{results:groups},{results:[counts]},{results:[waiting]},recent]=await env.DB.batch<any>([
  env.DB.prepare(`SELECT ${result} result,count(*) total FROM outside_writes w LEFT JOIN ${tickets} WHERE ${notes} GROUP BY result`).bind(row.project_id),
  env.DB.prepare(`SELECT count(*) FILTER(WHERE kind='answer') answers_sent,
   ${['stands','answered','taken_back','ended'].map(state=>`count(*) FILTER(WHERE ${askedState()}='${state}') q_${state}`)} FROM outside_writes WHERE project_id=? AND state='done'`).bind(row.project_id),
  env.DB.prepare("SELECT count(*) tickets,min(waiting_since) oldest_since FROM outside_tickets WHERE project_id=? AND state='waiting'").bind(row.project_id),
  ...withTickets?[env.DB.prepare(`SELECT w.number,t.url,w.remote_id note_id,${result} result,
   w.base_id for_message_id,w.created_at drafted_at,t.last_public_id saved_message_id,t.seen_at ticket_seen_at
   FROM outside_writes w JOIN ${tickets}
   WHERE ${notes} AND w.content IS NOT NULL AND t.state<>'erased' AND t.stamp<>'gone'
   ORDER BY w.created_at DESC,w.id LIMIT 10`).bind(row.project_id)]:[],
 ])
 for(const {result,total} of groups as {result:keyof typeof drafts;total:number}[]){drafts[result]=total;drafts.written+=total}
 const {answers_sent,q_stands,q_answered,q_taken_back,q_ended}=counts as Record<string,number>,questions={stands:q_stands!,answered:q_answered!,taken_back:q_taken_back!,ended:q_ended!}
 const report={
  desk:vendorName[row.vendor],account:row.account,connected_at:row.connected_at,
  waiting_now:{...waiting as {tickets:number;oldest_since:number|null},looked_at:lastLook(row),look_error:row.look_error,...reach(row)},open_there:row.open_total,
  drafts,questions:{asked:questions.stands+questions.answered+questions.taken_back+questions.ended,...questions},answers_sent:answers_sent!,
  first_answer:{before:initial?{tickets:initial.tickets,median_minutes:initial.median_minutes}:null,since:row.since_json?JSON.parse(row.since_json) as Waited:null},
 }
 return {report,recent_drafts:recent?.results}
}
export const reportForSettings=(env:Env,row:DeskRow)=>measure(env,row,true)
export const deskReport=async(env:Env,row:DeskRow)=>(await measure(env,row,false)).report
export const reportWords={
 waiting:`Read coverage before reporting the oldest saved wait. looked_at dates the overall look, which can skip individual tickets. searched_at dates the last Open search, which may be older. looks_at counts distinct listings then, beyond counts additional search results. A public receipt or a move to Pending can remove a wait while help is still due. For human review use happytohelp.outside_desk.list with follow_up set to recent, open or pending. Check the desk for gaps.`,
 drafts:'The last check compares only the first public reply to the customer if it clearly followed the private draft. sent_as_written means the same words, sent_changed different wording with at least half shared and thrown_away less than half. Wording cannot show who used a draft or why. answered_first means the reply came before the note. unknown includes tied times, missing evidence and old unchecked comparisons. Neither can teach a rule. finished means closed without a reply, overtaken means the customer wrote again first, replaced means another draft or a different agent answer. waiting means no result yet. Questions alone are separate.',
 questions:'Questions the agent asked the team, above a draft or in a private note of their own. answered: a teammate wrote on the ticket after it. stands: nobody has yet. taken_back: the agent no longer needs it. ended: the ticket was finished or the note removed first.',
 first_answer:'The desk’s median minutes to first response on up to 100 recently opened tickets before connection and since. Acknowledgments may count. These times cannot establish delivery or resolution.',
 kept:`The text of a ticket, its drafts and answers are deleted here ${KEEP_DAYS} days after the saved wait ends, even if help is still due. The counts stay until the desk is disconnected.`,
}

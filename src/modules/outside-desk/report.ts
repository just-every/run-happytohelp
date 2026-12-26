import type {Env} from '../../platform/env'
import {KEEP_DAYS} from './keep'
import {askedState,notAQuestion} from './own-notes'
import {vendorName,type DeskRow} from './store'

interface Waited {tickets:number;median_minutes:number|null}
interface Measurement extends Waited {search?:{listed:number;pending:number;unreadable:number}}
const before=(row:DeskRow):Measurement|null=>row.before_json?JSON.parse(row.before_json):null
/** The last successful open search, not the number of waits or the limit on the list shown to the agent. */
export function reach(row:DeskRow){
 const search=before(row)?.search,looks_at=search?.listed??null,beyond=looks_at===null||row.open_total===null?null:Math.max(0,row.open_total-looks_at)
 const coverage=[
  row.look_error&&'The last look failed. Saved waits may be out of date.',
  'Search is limited to tickets the connected account can see.',
  row.vendor==='freshdesk'?'Freshdesk searches status Open in no guaranteed order.':'Zendesk searches new and open tickets by oldest opening. Only the newest 100 comments per ticket are checked.',
  search?`The last successful search listed ${looks_at} of ${row.open_total} results.`:'Search coverage is not yet known.',
  search?.pending&&`That look left ${search.pending} ${search.pending===1?'thread':'threads'} still to read.`,
  search?.unreadable&&`${search.unreadable} could not be read in full.`,
  (row.look_error||beyond||search?.pending||search?.unreadable)&&'A longer wait may be missing. Check the oldest open tickets in the desk.',
 ].filter(Boolean).join(' ')
 return {looks_at,beyond,coverage}
}
/** Only what was counted. The desk's own times say how long customers waited, before HappyToHelp was connected and since. */
export async function deskReport(env:Env,row:DeskRow){
 const initial=before(row)
 const note=`kind='note' AND state='done' AND ${notAQuestion()}`,became=(outcome:string)=>`count(*) FILTER(WHERE outcome='${outcome}' AND ${notAQuestion()}) ${outcome}`
 const [{results:[counts]},{results:[waiting]}]=await env.DB.batch<any>([
  env.DB.prepare(`SELECT count(*) FILTER(WHERE ${note}) written,${['sent_as_written','sent_changed','thrown_away','overtaken','replaced'].map(became)},
   count(*) FILTER(WHERE ${note} AND outcome IS NULL AND content IS NOT NULL) waiting,count(*) FILTER(WHERE kind='answer' AND state='done') answers_sent,
   ${['stands','answered','taken_back','ended'].map(state=>`count(*) FILTER(WHERE state='done' AND ${askedState()}='${state}') q_${state}`)} FROM outside_writes WHERE project_id=?`).bind(row.project_id),
  env.DB.prepare("SELECT count(*) tickets,min(waiting_since) oldest_since FROM outside_tickets WHERE project_id=? AND state='waiting'").bind(row.project_id),
 ])
 const {answers_sent,q_stands,q_answered,q_taken_back,q_ended,...drafts}=counts as Record<string,number>,questions={stands:q_stands!,answered:q_answered!,taken_back:q_taken_back!,ended:q_ended!}
 return {
  desk:vendorName[row.vendor],account:row.account,connected_at:row.connected_at,
  waiting_now:{...waiting as {tickets:number;oldest_since:number|null},...reach(row)},open_there:row.open_total,
  drafts:drafts as Record<'written'|'sent_as_written'|'sent_changed'|'thrown_away'|'overtaken'|'replaced'|'waiting',number>,questions:{asked:questions.stands+questions.answered+questions.taken_back+questions.ended,...questions},answers_sent:answers_sent!,
  first_answer:{before:initial?{tickets:initial.tickets,median_minutes:initial.median_minutes}:null,since:row.since_json?JSON.parse(row.since_json) as Waited:null},
 }
}
export const reportWords={
 waiting:`Read coverage before reporting the oldest known wait. looks_at counts distinct tickets listed by the last open search. beyond counts additional search results. Some open tickets already have answers. Zendesk searches up to 1,000 by oldest opening and Freshdesk up to 300 with status Open in no guaranteed order. Some threads take further looks. Mention gaps and failures and ask someone to check the desk.`,
 drafts:'Counted from what was said in public on the ticket after the draft. sent_as_written: the same words. sent_changed: at least half of the words. thrown_away: another answer, or finished without one. overtaken: the customer wrote again first. replaced: the agent wrote a newer draft, or sent an answer in other words. waiting: nobody has acted on it. Questions to the team are not among them.',
 questions:'Questions the agent asked the team, above a draft or in a private note of their own. answered: a teammate wrote on the ticket after it. stands: nobody has yet. taken_back: the agent no longer needs it. ended: the ticket was finished or the note removed first.',
 first_answer:'The desk’s own times: minutes from opening to the first public answer, by the clock, in the middle of up to 100 of the newest answered tickets opened before the connection and since. The same number for both does not say why it changed.',
 kept:`The text of a ticket, its drafts and answers are deleted here ${KEEP_DAYS} days after nobody waits on the company there. The counts stay until the desk is disconnected.`,
}

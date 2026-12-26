import type {Env} from '../../platform/env'
import {LISTED} from './contract'
import {KEEP_DAYS} from './keep'
import {askedState,notAQuestion} from './own-notes'
import {unreadable,waitingSql} from './pending'
import {vendorName,type DeskRow} from './store'

/** How far a look reaches, beside every count of who waits: `beyond` are open there and not among the tickets it lists. */
export const reach=(row:DeskRow)=>({looks_at:LISTED,unreadable:unreadable(row.named_json).length,beyond:row.open_total===null?null:Math.max(0,row.open_total-LISTED)})
interface Waited {tickets:number;median_minutes:number|null}
/** Only what was counted. The desk's own times say how long customers waited, before HappyToHelp was connected and since. */
export async function deskReport(env:Env,row:DeskRow){
 const note=`kind='note' AND state='done' AND ${notAQuestion()}`,became=(outcome:string)=>`count(*) FILTER(WHERE outcome='${outcome}' AND ${notAQuestion()}) ${outcome}`
 const [{results:[counts]},{results:[waiting]}]=await env.DB.batch<any>([
  env.DB.prepare(`SELECT count(*) FILTER(WHERE ${note}) written,${['sent_as_written','sent_changed','thrown_away','overtaken','replaced'].map(became)},
   count(*) FILTER(WHERE ${note} AND outcome IS NULL AND content IS NOT NULL) waiting,count(*) FILTER(WHERE kind='answer' AND state='done') answers_sent,
   ${['stands','answered','taken_back','ended'].map(state=>`count(*) FILTER(WHERE state='done' AND ${askedState()}='${state}') q_${state}`)} FROM outside_writes WHERE project_id=?`).bind(row.project_id),
  env.DB.prepare(`SELECT count(*) tickets,min(waiting_since) oldest_since FROM outside_tickets t WHERE project_id=? AND ${waitingSql}`).bind(row.project_id),
 ])
 const {answers_sent,q_stands,q_answered,q_taken_back,q_ended,...drafts}=counts as Record<string,number>,questions={stands:q_stands!,answered:q_answered!,taken_back:q_taken_back!,ended:q_ended!}
 return {
  desk:vendorName[row.vendor],account:row.account,connected_at:row.connected_at,
  waiting_now:{...waiting as {tickets:number;oldest_since:number|null},...reach(row)},open_there:row.open_total,
  drafts:drafts as Record<'written'|'sent_as_written'|'sent_changed'|'thrown_away'|'overtaken'|'replaced'|'waiting',number>,questions:{asked:questions.stands+questions.answered+questions.taken_back+questions.ended,...questions},answers_sent:answers_sent!,
  first_answer:{before:row.before_json?JSON.parse(row.before_json) as Waited:null,since:row.since_json?JSON.parse(row.since_json) as Waited:null},
 }
}
export const reportWords={
 unreadable:'Tickets the desk listed or HappyToHelp knew about but could not read. When above zero, the waiting list and oldest time are incomplete, even if the list is empty. Say so and ask someone who already has access to check in the desk.',
 waiting:`A look lists the open tickets that changed last, at most looks_at of them. beyond is how many more are open there: on those a customer can wait, also longer than oldest_since, without being counted here. When it is above 0, say so with the number and ask that somebody checks the oldest open tickets in that desk.`,
 drafts:'Counted from what was said in public on the ticket after the draft. sent_as_written: the same words. sent_changed: at least half of the words. thrown_away: another answer, or finished without one. overtaken: the customer wrote again first. replaced: the agent wrote a newer draft, or sent an answer in other words. waiting: nobody has acted on it. Questions to the team are not among them.',
 questions:'Questions the agent asked the team, above a draft or in a private note of their own. answered: a teammate wrote on the ticket after it. stands: nobody has yet. taken_back: the agent no longer needs it. ended: the ticket was finished or the note removed first.',
 first_answer:'The desk’s own times: minutes from opening to the first public answer, by the clock, in the middle of up to 100 of the newest answered tickets opened before the connection and since. The same number for both does not say why it changed.',
 kept:`The text of a ticket, its drafts and answers are deleted here ${KEEP_DAYS} days after nobody waits on the company there. The counts stay until the desk is disconnected.`,
}

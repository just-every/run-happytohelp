import type {Env} from '../../platform/env'
import {KEEP_DAYS} from './keep'
import {vendorName,type DeskRow} from './store'

interface Waited {tickets:number;median_minutes:number|null}
/** Only what was counted. The desk's own times say how long customers waited, before HappyToHelp was connected and since. */
export async function deskReport(env:Env,row:DeskRow){
 const [{results:[counts]},{results:[waiting]}]=await env.DB.batch<any>([
  env.DB.prepare(`SELECT count(*) FILTER(WHERE kind='note' AND state='done') written,count(*) FILTER(WHERE outcome='sent_as_written') sent_as_written,count(*) FILTER(WHERE outcome='sent_changed') sent_changed,
   count(*) FILTER(WHERE outcome='thrown_away') thrown_away,count(*) FILTER(WHERE outcome='overtaken') overtaken,count(*) FILTER(WHERE outcome='replaced') replaced,
   count(*) FILTER(WHERE kind='note' AND state='done' AND outcome IS NULL AND content IS NOT NULL) waiting,count(*) FILTER(WHERE kind='answer' AND state='done') answers_sent FROM outside_writes WHERE project_id=?`).bind(row.project_id),
  env.DB.prepare("SELECT count(*) tickets,min(waiting_since) oldest_since FROM outside_tickets WHERE project_id=? AND state='waiting'").bind(row.project_id),
 ])
 const {answers_sent,...drafts}=counts as Record<string,number>
 return {
  desk:vendorName[row.vendor],account:row.account,connected_at:row.connected_at,
  waiting_now:waiting as {tickets:number;oldest_since:number|null},open_there:row.open_total,
  drafts:drafts as Record<'written'|'sent_as_written'|'sent_changed'|'thrown_away'|'overtaken'|'replaced'|'waiting',number>,answers_sent:answers_sent!,
  first_answer:{before:row.before_json?JSON.parse(row.before_json) as Waited:null,since:row.since_json?JSON.parse(row.since_json) as Waited:null},
 }
}
export const reportWords={
 drafts:'Counted from what was said in public on the ticket after the draft. sent_as_written: the same words. sent_changed: at least half of the words. thrown_away: another answer, or finished without one. overtaken: the customer wrote again first. replaced: the agent wrote a newer draft, or sent an answer in other words. waiting: nobody has acted on it. A draft with two answers to choose from counts by the one that was sent.',
 first_answer:'The desk’s own times: minutes from opening to the first public answer, by the clock, in the middle of up to 100 of the newest answered tickets opened before the connection and since. The same number for both does not say why it changed.',
 kept:`The text of a ticket, its drafts and answers are deleted here ${KEEP_DAYS} days after nobody waits on the company there. The counts stay until the desk is disconnected.`,
}

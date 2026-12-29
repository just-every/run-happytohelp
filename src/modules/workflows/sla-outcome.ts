import {machineMessageSql} from './sla-events'

/** How a recorded commitment stands. A response target is met only by a public answer. A wait that Solved or Closed
 * ended first is `ended_without_answer`: neither met nor breached, unless it was already late. */
export type SlaOutcome='met'|'breached'|'pending'|'ended_without_answer'

/** One rule for the ticket, the reports and their downloads: `clock` is an entry of the clocks of the saved state `s`.
 * Versions before 0.4.160 did not record what ended a wait. An answer ends it at its own moment, so the ticket's journal
 * tells it, or the messages from before that journal. A ticket whose clocks are rebuilt records it in `answered`. */
export const slaAnsweredSql=(clock='j.value')=>{
 const ended=`json_extract(${clock},'$.completed_at')`
 return `CASE WHEN json_extract(${clock},'$.metric')='resolution' OR ${ended} IS NULL THEN NULL ELSE coalesce(json_extract(${clock},'$.answered'),
  EXISTS(SELECT 1 FROM workflow_events answer LEFT JOIN message_authorship a ON a.message_id=json_extract(answer.after_json,'$.message_id')
   WHERE answer.project_id=s.project_id AND answer.conversation_id=s.conversation_id AND answer.kind='operator_reply' AND answer.at=${ended}
   AND coalesce(json_extract(answer.after_json,'$.is_note'),0)=0 AND NOT ${machineMessageSql("json_extract(answer.after_json,'$.actor_role')")})
  OR EXISTS(SELECT 1 FROM messages m LEFT JOIN message_authorship a ON a.message_id=m.id
   WHERE m.project_id=s.project_id AND m.conversation_id=s.conversation_id AND m.created_at=${ended} AND m.actor_role<>'contact' AND NOT ${machineMessageSql('m.actor_role')})) END`
}
/** `now` is the bound moment of the read: a running clock past its due time is late before the next check records it. */
export const slaOutcomeSql=(now:string,clock='j.value')=>`CASE
 WHEN json_extract(${clock},'$.breached')=1 THEN 'breached'
 WHEN json_extract(${clock},'$.completed_at') IS NULL THEN CASE WHEN json_extract(s.state_json,'$.pause_reason') IS NULL
  AND json_extract(s.state_json,'$.status') NOT IN ('solved','closed') AND json_extract(${clock},'$.due_at')<=${now} THEN 'breached' ELSE 'pending' END
 WHEN ${slaAnsweredSql(clock)}=0 THEN 'ended_without_answer' ELSE 'met' END`

/** The figures every report shows for one commitment. A wait that ended without an answer stays out of the rate. */
export const slaCountsSql=`SUM(outcome='met') met,SUM(outcome='breached') breached,SUM(outcome='pending') pending,SUM(outcome='ended_without_answer') ended_without_answer`
export type SlaCounts={met:number;breached:number;pending:number;ended_without_answer:number}
export function slaRate({met,breached,pending,ended_without_answer}:SlaCounts){
 const denominator=met+breached
 return {met,breached,pending,ended_without_answer,denominator,rate:denominator?met/denominator:null}
}

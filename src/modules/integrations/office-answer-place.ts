import type {Env} from '../../platform/env'

/** Where an answer belongs that was written before something its ticket already holds. */
export interface AnswerPlace {revision:number;at:number;eventAt:number}

/** The place of an answer written at `at`: before the first message that is younger than it and that it does not
 * name itself. Null when nothing is, so that it goes to the end. An email carries the time it was written; any other
 * message has the time it came in. A workspace notice has no part in it. */
export async function answerPlace(env:Env,projectId:string,conversationId:string,at:number,related:string[]):Promise<AnswerPlace|null>{
 const next=await env.DB.prepare(`WITH told AS (SELECT m.revision,m.created_at,m.actor_role,receipt.id mail,coalesce(json_extract(receipt.evidence_json,'$.written'),CASE WHEN json_extract(receipt.evidence_json,'$.sent')=1 THEN 0 ELSE m.created_at END) written
   FROM messages m LEFT JOIN inbound_emails receipt ON receipt.project_id=m.project_id AND receipt.message_id=m.id WHERE m.project_id=?1 AND m.conversation_id=?2)
  SELECT later.revision,later.created_at,(SELECT created_at FROM told WHERE revision=later.revision-1) before
  FROM told later WHERE later.actor_role<>'system' AND later.written>?3 AND later.revision>(SELECT min(revision) FROM told)
   AND later.revision>coalesce((SELECT max(revision) FROM told WHERE mail IN (SELECT value FROM json_each(?4))),0) ORDER BY later.revision LIMIT 1`)
  .bind(projectId,conversationId,at,JSON.stringify(related)).first<{revision:number;created_at:number;before:number}>()
 if(!next)return null
 const shown=Math.min(Math.max(at,next.before),next.created_at)
 return {revision:next.revision,at:shown,eventAt:Math.min(shown,next.created_at-1)}
}

// What refers to a message by its number in the ticket. A message that moves up by one takes it along.
const followers:[table:string,column:string][]=[['conversation_reads','revision'],['conversation_tracking','cycle_start_revision'],['conversation_resolutions','resolved_revision'],['conversation_resolutions','cycle_start_revision'],
 ['conversation_handoffs','revision'],['ai_handoff_receipts','revision'],['operator_notification_activity','revision'],['operator_notifications','through_revision'],['triage_jobs','source_revision'],['ai_generations','source_revision'],
 ['notification_publications','revision'],['workflow_schedules','expected_revision']]

/** Runs in the transaction that admits the answer, after the ticket moved on to it as to any other. The answer goes to
 * its place, the messages after it move up by one, and the ticket's last message is again the one it was: whoever
 * waited still waits. The journal gets it at its own time and no rule runs, because nobody answers now; the rules still
 * due for the later question run, and a reply scheduled to it goes out. The outbox has nothing left to tell, so neither
 * the customer nor a teammate is mailed. */
export function placeAnswer(env:Env,messageId:string,ticket:{id:string;projectId:string;last_message_id:string|null},place:AnswerPlace){
 const admitted='EXISTS(SELECT 1 FROM messages WHERE id=?1)',write=(sql:string,...values:unknown[])=>env.DB.prepare(sql).bind(messageId,...values)
 return [
  // Through the negative numbers, because two messages can never share one.
  write(`UPDATE messages SET revision=-revision WHERE conversation_id=?2 AND revision>=?3 AND ${admitted}`,ticket.id,place.revision),
  write(`UPDATE messages SET revision=CASE WHEN id=?1 THEN ?3 ELSE 1-revision END,created_at=CASE WHEN id=?1 THEN ?4 ELSE created_at END WHERE conversation_id=?2 AND revision<0 AND ${admitted}`,ticket.id,place.revision,place.at),
  ...followers.map(([table,column])=>write(`UPDATE ${table} SET ${column}=${column}+1 WHERE conversation_id=?2 AND ${column}>=?3 AND ${admitted}`,ticket.id,place.revision)),
  write(`UPDATE workflow_events SET revision=CASE WHEN event_key='message:'||?1 THEN ?3 ELSE revision+1 END WHERE project_id=?4 AND conversation_id=?2 AND revision>=?3 AND (state='pending' OR event_key='message:'||?1) AND ${admitted}`,ticket.id,place.revision,ticket.projectId),
  write(`UPDATE native_integration_events SET body=json_set(body,'$.revision',?2) WHERE id='message:'||?1`,place.revision),
  // A customer's new message clears what triage read from the one before. This one is not new.
  write(`UPDATE triage_settings SET enabled=2 WHERE project_id=?2 AND enabled=1 AND ${admitted}`,ticket.projectId),
  write(`UPDATE conversations SET last_message_id=?3 WHERE id=?2 AND last_message_id=?1`,ticket.id,ticket.last_message_id),
  write(`UPDATE triage_settings SET enabled=1 WHERE project_id=?2 AND enabled=2 AND ${admitted}`,ticket.projectId),
  write(`UPDATE workflow_events SET at=max(?3,coalesce((SELECT min(first.at) FROM workflow_events first WHERE first.project_id=workflow_events.project_id AND first.conversation_id=?2 AND first.id<>workflow_events.id),?3)),
   before_json=json_remove(before_json,'$.status_id','$.status_category'),after_json=json_remove(after_json,'$.status_id','$.status_category'),state='complete',rules_done=1,routing_done=1,time_reset_done=1
   WHERE event_key='message:'||?1 AND conversation_id=?2`,ticket.id,place.eventAt),
  write('UPDATE conversation_outbox SET delivered_at=created_at WHERE message_id=?1'),
 ]
}

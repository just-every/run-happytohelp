// Ticket metadata and its journal event share the writer's timestamp. The
// operation binds the exact history row, including for an older queued event.
export const legacyTicketEventSql=`e.kind='changed' AND e.source='api' AND EXISTS(
 SELECT 1 FROM h2h_agent_operations op JOIN ticket_history h ON h.id=json_extract(op.result_json,'$.history_id')
 WHERE op.project_id=e.project_id AND op.target_type='conversation' AND op.target_id=e.conversation_id
 AND h.project_id=e.project_id AND h.conversation_id=e.conversation_id AND h.source='api' AND h.at=e.at)`
export const legacyWorkflowAllowedSql='NOT EXISTS(SELECT 1 FROM agent_door_effect_head WHERE id=1)'
export const runEventJoin=`LEFT JOIN workflow_events e ON e.id=CAST(substr(r.event_id,7) AS INTEGER)
 AND r.event_id='event:'||e.id AND r.project_id=e.project_id AND r.conversation_id=e.conversation_id`
export const runOriginSql=`CASE
 WHEN e.event_key LIKE 'delegated-update:%' OR CASE WHEN json_valid(r.explanation) THEN json_type(r.explanation,'$.delegatedOperationId') IS NOT NULL ELSE 0 END THEN 'reviewed'
 WHEN r.event_id LIKE 'event:%' AND e.id IS NULL THEN 'unbound'
 WHEN ${legacyTicketEventSql} THEN 'legacy'
 WHEN r.event_id LIKE 'time:%' AND json_valid(r.explanation) THEN
  CASE WHEN json_extract(r.explanation,'$.legacyClock')=1 THEN 'legacy'
   WHEN json_type(r.explanation,'$.legacyClock') IS NULL AND EXISTS(SELECT 1 FROM h2h_agent_operations op
    WHERE op.project_id=r.project_id AND op.target_id=r.conversation_id AND op.target_type='conversation'
    AND json_type(op.result_json,'$.history_id') IS NOT NULL) THEN 'clock' END
 END`
export const noticeOriginSql=`SELECT ${runOriginSql} FROM workflow_runs r ${runEventJoin} WHERE r.id=?`

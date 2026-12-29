import {noticeReceiptJoin} from './notice-permission'

// Ticket metadata and its journal event share the writer's timestamp. The
// operation binds the exact history row, including for an older queued event.
export const legacyTicketEventSql=`e.kind='changed' AND e.source='api' AND EXISTS(
 SELECT 1 FROM h2h_agent_operations op JOIN ticket_history h ON h.id=json_extract(op.result_json,'$.history_id')
 WHERE op.project_id=e.project_id AND op.target_type='conversation' AND op.target_id=e.conversation_id
 AND h.project_id=e.project_id AND h.conversation_id=e.conversation_id AND h.source='api' AND h.at=e.at)`
export const legacyWorkflowAllowedSql='NOT EXISTS(SELECT 1 FROM agent_door_effect_head WHERE id=1)'
// A manager-caused customer notice at a Business-paired installation goes only under the owner's standing approval of
// workflow notices, while his Business runs and he is still the workspace owner. The ticket row is c. A Business that may
// only ask leaves no policy here, so its record holds them back.
export const legacyCustomerNoticeSql=`(NOT EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND envelope IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM agent_door_business_asks)
 OR EXISTS(SELECT 1 FROM agent_door_standing_approvals s JOIN agent_door_state ds ON ds.id=1
  JOIN memberships m ON m.project_id=c.project_id AND m.user_id=s.native_owner AND m.role='owner'
  ${noticeReceiptJoin}
  WHERE s.surface='happytohelp.workflows.notice.customer' AND s.revoked_at IS NULL
  AND s.business=json_extract(ds.envelope,'$.business') AND s.installation=json_extract(ds.envelope,'$.sub')
  AND ds.local_paused=0 AND json_extract(ds.envelope,'$.paused')=0
  AND NOT EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=1)))`
// A manager's reply through the agent door: its native operation names the message this operator_reply event carries.
// A customer notice it triggers waits for the same standing approval on /1; a reviewed /2 document keeps deciding as before.
const managerReplyEventSql=`e.kind='operator_reply' AND EXISTS(SELECT 1 FROM h2h_agent_operations op
 WHERE op.project_id=e.project_id AND op.target_type='conversation' AND op.target_id=e.conversation_id
 AND json_extract(op.result_json,'$.message_id')=e.last_message_id)`
export const managerReplyNoticeSql=`(EXISTS(SELECT 1 FROM agent_door_effect_head WHERE id=1) OR ${legacyCustomerNoticeSql})`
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
export const managerReplySql=`SELECT coalesce(${managerReplyEventSql},0) FROM workflow_runs r ${runEventJoin} WHERE r.id=?`

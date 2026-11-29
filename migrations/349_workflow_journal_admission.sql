-- An event always keeps its journal identity and before/after evidence. If
-- there is no configured consumer, it can enter the journal already complete.
-- Policies enabled later still run the SLA backstop and time rules discover
-- new episodes from the canonical ticket and its retained journal.

DROP TRIGGER workflow_created;
CREATE TRIGGER workflow_created AFTER UPDATE OF last_message_id ON conversations WHEN OLD.last_message_id IS NULL AND NEW.last_message_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM move_in_native_fences f WHERE f.project_id=NEW.project_id AND f.conversation_id=NEW.id) AND NOT EXISTS(SELECT 1 FROM contact_erasures e WHERE e.project_id=NEW.project_id AND e.contact_id=NEW.contact_id) BEGIN
 INSERT OR IGNORE INTO workflow_events(id,event_key,project_id,conversation_id,kind,at,source,revision,last_message_id,ticket_version,after_json,state,rules_done,routing_done,time_reset_done,attempts)
 SELECT (SELECT next_id FROM workflow_event_sequence WHERE id=1),'created:'||NEW.id,NEW.project_id,NEW.id,'created',NEW.updated_at,NEW.ticket_source,NEW.revision,NEW.last_message_id,NEW.ticket_version,json_object('status_id',NEW.status_id,'status_category',NEW.status_category,'assigned_to',NEW.assigned_to,'group_id',NEW.group_id,'subject',NEW.subject,'priority',NEW.priority,'channel',NEW.channel,'brand_id',NEW.brand_id,'requester_id',NEW.requester_id,'contact_id',NEW.contact_id,'revision',NEW.revision,'last_message_id',NEW.last_message_id,'ticket_version',NEW.ticket_version,'actor_role',(SELECT actor_role FROM messages WHERE id=NEW.last_message_id)),
  CASE WHEN done THEN 'complete' ELSE 'pending' END,done,done,done,done
 FROM (WITH decision AS MATERIALIZED (SELECT coalesce(NEW.ticket_source IN ('customer_reply','dashboard')
  AND NOT EXISTS(SELECT 1 FROM workflow_rules r WHERE r.project_id=NEW.project_id AND r.state='published'
   AND (r.kind<>'time' OR EXISTS(SELECT 1 FROM workflow_time_state t WHERE t.rule_id=r.id AND t.conversation_id=NEW.id)))
  AND NOT EXISTS(SELECT 1 FROM sla_policies p JOIN workflow_calendars cal ON cal.project_id=p.project_id AND cal.id=p.calendar_id
   WHERE p.project_id=NEW.project_id AND p.active=1 AND cal.active=1)
  AND NOT EXISTS(SELECT 1 FROM ticket_sla_state WHERE project_id=NEW.project_id AND conversation_id=NEW.id)
  AND NOT EXISTS(SELECT 1 FROM sla_alerts WHERE project_id=NEW.project_id AND conversation_id=NEW.id AND state='open')
  AND NOT EXISTS(SELECT 1 FROM reporting_legacy_conversations WHERE project_id=NEW.project_id AND conversation_id=NEW.id)
  AND NOT EXISTS(SELECT 1 FROM move_in_conversations WHERE project_id=NEW.project_id AND conversation_id=NEW.id)
  AND NOT EXISTS(SELECT 1 FROM project_settings WHERE project_id=NEW.project_id AND json_extract(settings_json,'$.deleted_at') IS NOT NULL),0) done) SELECT done FROM decision);
END;

DROP TRIGGER workflow_changed;
CREATE TRIGGER workflow_changed AFTER UPDATE OF revision,status_id,status_category,priority,assigned_to,group_id,subject,channel ON conversations WHEN OLD.last_message_id IS NOT NULL AND NEW.last_message_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM move_in_native_fences f WHERE f.project_id=NEW.project_id AND f.conversation_id=NEW.id) AND NOT EXISTS(SELECT 1 FROM contact_erasures e WHERE e.project_id=NEW.project_id AND e.contact_id=NEW.contact_id) AND ((NEW.revision<>OLD.revision AND (SELECT actor_role FROM messages WHERE id=NEW.last_message_id) IS NOT 'system') OR NEW.status_id<>OLD.status_id OR NEW.status_category<>OLD.status_category OR NEW.priority<>OLD.priority OR NEW.assigned_to IS NOT OLD.assigned_to OR NEW.group_id IS NOT OLD.group_id OR NEW.subject<>OLD.subject OR NEW.channel<>OLD.channel) BEGIN
 INSERT OR IGNORE INTO workflow_events(id,event_key,project_id,conversation_id,kind,at,source,revision,last_message_id,ticket_version,before_json,after_json,state,rules_done,routing_done,time_reset_done,attempts)
 SELECT (SELECT next_id FROM workflow_event_sequence WHERE id=1),CASE WHEN NEW.revision<>OLD.revision THEN 'message:'||NEW.last_message_id ELSE 'changed:'||lower(hex(randomblob(16))) END,NEW.project_id,NEW.id,CASE WHEN NEW.revision<>OLD.revision AND (SELECT actor_role FROM messages WHERE id=NEW.last_message_id)='contact' THEN 'customer_reply' WHEN NEW.revision<>OLD.revision AND (SELECT actor_role FROM messages WHERE id=NEW.last_message_id) IS NOT 'system' THEN 'operator_reply' ELSE 'changed' END,NEW.updated_at,NEW.ticket_source,NEW.revision,NEW.last_message_id,NEW.ticket_version,json_object('status_id',OLD.status_id,'status_category',OLD.status_category,'assigned_to',OLD.assigned_to,'group_id',OLD.group_id,'subject',OLD.subject,'priority',OLD.priority,'channel',OLD.channel,'brand_id',OLD.brand_id,'requester_id',OLD.requester_id,'contact_id',OLD.contact_id,'revision',OLD.revision,'last_message_id',OLD.last_message_id,'ticket_version',OLD.ticket_version),json_patch(json_object('status_id',NEW.status_id,'status_category',NEW.status_category,'assigned_to',NEW.assigned_to,'group_id',NEW.group_id,'subject',NEW.subject,'priority',NEW.priority,'channel',NEW.channel,'brand_id',NEW.brand_id,'requester_id',NEW.requester_id,'contact_id',NEW.contact_id,'revision',NEW.revision,'last_message_id',NEW.last_message_id,'ticket_version',NEW.ticket_version),json_object('message_id',CASE WHEN NEW.revision<>OLD.revision THEN NEW.last_message_id ELSE NULL END,'actor_role',CASE WHEN NEW.revision<>OLD.revision THEN (SELECT actor_role FROM messages WHERE id=NEW.last_message_id) ELSE NULL END,'is_note',0)),
  CASE WHEN done THEN 'complete' ELSE 'pending' END,done,(done AND (NEW.revision=OLD.revision OR (SELECT actor_role FROM messages WHERE id=NEW.last_message_id)='contact')),done,(done AND (NEW.revision=OLD.revision OR (SELECT actor_role FROM messages WHERE id=NEW.last_message_id)='contact'))
 FROM (WITH decision AS MATERIALIZED (SELECT coalesce(NEW.ticket_source IN ('customer_reply','dashboard')
  AND NOT EXISTS(SELECT 1 FROM workflow_rules r WHERE r.project_id=NEW.project_id AND r.state='published'
   AND (r.kind<>'time' OR EXISTS(SELECT 1 FROM workflow_time_state t WHERE t.rule_id=r.id AND t.conversation_id=NEW.id)))
  AND NOT EXISTS(SELECT 1 FROM sla_policies p JOIN workflow_calendars cal ON cal.project_id=p.project_id AND cal.id=p.calendar_id
   WHERE p.project_id=NEW.project_id AND p.active=1 AND cal.active=1)
  AND NOT EXISTS(SELECT 1 FROM ticket_sla_state WHERE project_id=NEW.project_id AND conversation_id=NEW.id)
  AND NOT EXISTS(SELECT 1 FROM sla_alerts WHERE project_id=NEW.project_id AND conversation_id=NEW.id AND state='open')
  AND NOT EXISTS(SELECT 1 FROM reporting_legacy_conversations WHERE project_id=NEW.project_id AND conversation_id=NEW.id)
  AND NOT EXISTS(SELECT 1 FROM move_in_conversations WHERE project_id=NEW.project_id AND conversation_id=NEW.id)
  AND NOT EXISTS(SELECT 1 FROM project_settings WHERE project_id=NEW.project_id AND json_extract(settings_json,'$.deleted_at') IS NOT NULL),0) done) SELECT done FROM decision);
END;

-- Keep only pending events and held leases in the corresponding indexes.
DROP INDEX workflow_events_pending;
DROP INDEX workflow_events_due;
CREATE INDEX workflow_events_due ON workflow_events(coalesce(next_attempt_at,0),project_id,id) WHERE state='pending';
DROP INDEX workflow_events_pending_ids;
CREATE INDEX workflow_events_pending_ids ON workflow_events(project_id,conversation_id,id) WHERE state='pending';
DROP INDEX workflow_events_lease;
CREATE INDEX workflow_events_lease ON workflow_events(lease_token) WHERE lease_token IS NOT NULL;

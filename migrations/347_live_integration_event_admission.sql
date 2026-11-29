-- A native event is queued only for destinations subscribed at commit.
-- Settings never replay history for newly enabled destinations.

DROP TRIGGER native_integration_created;
CREATE TRIGGER native_integration_created AFTER INSERT ON conversation_tracking WHEN NEW.initial_history_complete=1 BEGIN
 INSERT INTO native_integration_events SELECT 'created:'||c.id,c.project_id,c.id,c.contact_id,'conversation.created',json_object('conversation_id',c.id),c.created_at,NULL FROM conversations c WHERE c.id=NEW.conversation_id AND NOT EXISTS(SELECT 1 FROM inbound_emails mail WHERE mail.project_id=c.project_id AND mail.conversation_id=c.id AND mail.automatic=1)
 AND EXISTS(SELECT 1 FROM native_integration_destinations d, json_each(d.events_json) e WHERE d.project_id=c.project_id AND d.enabled=1 AND e.value='conversation.created');
END;

DROP TRIGGER native_integration_message;
CREATE TRIGGER native_integration_message AFTER INSERT ON conversation_outbox BEGIN
 INSERT OR IGNORE INTO native_integration_events SELECT 'message:'||m.id,m.project_id,m.conversation_id,c.contact_id,'message.created',json_object('conversation_id',m.conversation_id,'message_id',m.id,'revision',m.revision),m.created_at,NULL FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE m.id=NEW.message_id AND NOT EXISTS(SELECT 1 FROM inbound_emails mail WHERE mail.project_id=m.project_id AND mail.local_id=m.local_id AND mail.automatic=1 AND mail.conversation_id=m.conversation_id)
 AND EXISTS(SELECT 1 FROM native_integration_destinations d, json_each(d.events_json) e WHERE d.project_id=m.project_id AND d.enabled=1 AND e.value='message.created');
END;

DROP TRIGGER native_integration_resolved;
CREATE TRIGGER native_integration_resolved AFTER INSERT ON conversation_resolutions
 WHEN EXISTS(SELECT 1 FROM native_integration_destinations d, json_each(d.events_json) e WHERE d.project_id=NEW.project_id AND d.enabled=1 AND e.value='conversation.resolved') BEGIN
 INSERT INTO native_integration_events VALUES('resolved:'||NEW.id,NEW.project_id,NEW.conversation_id,NEW.contact_id,'conversation.resolved',json_object('conversation_id',NEW.conversation_id,'resolution_id',NEW.id,'outcome',NEW.outcome),NEW.resolved_at,NULL);
END;

DROP TRIGGER api_status_event;
CREATE TRIGGER api_status_event AFTER UPDATE OF status_id,status_category ON conversations
 WHEN (NEW.status_id<>OLD.status_id OR NEW.status_category<>OLD.status_category) AND EXISTS(SELECT 1 FROM native_integration_destinations d, json_each(d.events_json) e WHERE d.project_id=NEW.project_id AND d.enabled=1 AND e.value='conversation.status_changed') BEGIN
 INSERT INTO native_integration_events SELECT lower(hex(randomblob(16))),NEW.project_id,NEW.id,NEW.contact_id,'conversation.status_changed',json_object('conversation_id',NEW.id,'previous_status_id',OLD.status_id,'previous_status_category',OLD.status_category,'status_id',NEW.status_id,'status_category',NEW.status_category,'source_product',a.source_product,'source_ref',a.source_ref),NEW.updated_at,NULL FROM (SELECT 1) LEFT JOIN api_conversations a ON a.conversation_id=NEW.id;
END;

DROP TRIGGER api_assignment_event;
CREATE TRIGGER api_assignment_event AFTER UPDATE OF assigned_to ON conversations
 WHEN (NEW.assigned_to IS NOT OLD.assigned_to) AND EXISTS(SELECT 1 FROM native_integration_destinations d, json_each(d.events_json) e WHERE d.project_id=NEW.project_id AND d.enabled=1 AND e.value='conversation.assigned') BEGIN
 INSERT INTO native_integration_events SELECT lower(hex(randomblob(16))),NEW.project_id,NEW.id,NEW.contact_id,'conversation.assigned',json_object('conversation_id',NEW.id,'assigned_to',NEW.assigned_to,'source_product',a.source_product,'source_ref',a.source_ref),NEW.updated_at,NULL FROM (SELECT 1) LEFT JOIN api_conversations a ON a.conversation_id=NEW.id;
END;

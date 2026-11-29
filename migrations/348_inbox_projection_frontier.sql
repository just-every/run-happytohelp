-- Copy the committed version even when another writer uses the nested version trigger.

DROP TRIGGER inbox_conversation_order;
CREATE TRIGGER inbox_conversation_order AFTER UPDATE OF last_message_id,updated_at ON conversations
 WHEN NEW.last_message_id IS NOT OLD.last_message_id OR NEW.updated_at IS NOT OLD.updated_at BEGIN
 UPDATE inbox_entries SET sort_at=coalesce((SELECT created_at FROM messages WHERE id=NEW.last_message_id),NEW.updated_at),
 updated_at=NEW.updated_at,
 contact_revision=coalesce((SELECT revision FROM messages m WHERE m.id=NEW.last_message_id
  AND m.actor_role='contact' AND m.intent_hash IS NOT NULL AND (contact_revision IS NULL OR revision>contact_revision)
  AND NOT EXISTS(SELECT 1 FROM move_in_message_sources s WHERE s.message_id=m.id)),contact_revision),
  assigned_to=NEW.assigned_to,status_id=NEW.status_id,status_category=NEW.status_category,
  unresolved=NEW.resolved_at IS NULL,counts_open=coalesce(NEW.resolved_at,0)=0,ticket_version=(SELECT ticket_version FROM conversations WHERE id=NEW.id)
 WHERE conversation_id=NEW.id AND NEW.last_message_id IS NOT OLD.last_message_id AND (NEW.assigned_to IS NOT OLD.assigned_to OR NEW.status_id IS NOT OLD.status_id OR NEW.status_category IS NOT OLD.status_category OR (NEW.resolved_at IS NULL) IS NOT (OLD.resolved_at IS NULL) OR (coalesce(NEW.resolved_at,0)=0) IS NOT (coalesce(OLD.resolved_at,0)=0));
 UPDATE inbox_entries SET sort_at=coalesce((SELECT created_at FROM messages WHERE id=NEW.last_message_id),NEW.updated_at),
 updated_at=NEW.updated_at,
 contact_revision=coalesce((SELECT revision FROM messages m WHERE m.id=NEW.last_message_id
  AND m.actor_role='contact' AND m.intent_hash IS NOT NULL AND (contact_revision IS NULL OR revision>contact_revision)
  AND NOT EXISTS(SELECT 1 FROM move_in_message_sources s WHERE s.message_id=m.id)),contact_revision),ticket_version=(SELECT ticket_version FROM conversations WHERE id=NEW.id)
 WHERE conversation_id=NEW.id AND NOT (NEW.assigned_to IS NOT OLD.assigned_to OR NEW.status_id IS NOT OLD.status_id OR NEW.status_category IS NOT OLD.status_category OR (NEW.resolved_at IS NULL) IS NOT (OLD.resolved_at IS NULL) OR (coalesce(NEW.resolved_at,0)=0) IS NOT (coalesce(OLD.resolved_at,0)=0)) AND (NEW.last_message_id IS NOT OLD.last_message_id OR sort_at IS NOT
  coalesce((SELECT created_at FROM messages WHERE id=NEW.last_message_id),NEW.updated_at));
 UPDATE inbox_entries SET updated_at=NEW.updated_at,ticket_version=(SELECT ticket_version FROM conversations WHERE id=NEW.id)
 WHERE conversation_id=NEW.id AND updated_at IS NOT NEW.updated_at AND NOT (NEW.assigned_to IS NOT OLD.assigned_to OR NEW.status_id IS NOT OLD.status_id OR NEW.status_category IS NOT OLD.status_category OR (NEW.resolved_at IS NULL) IS NOT (OLD.resolved_at IS NULL) OR (coalesce(NEW.resolved_at,0)=0) IS NOT (coalesce(OLD.resolved_at,0)=0));
END;

DROP TRIGGER inbox_conversation_placement;
CREATE TRIGGER inbox_conversation_placement AFTER UPDATE OF assigned_to,status_id,status_category,resolved_at ON conversations
 WHEN (NEW.assigned_to IS NOT OLD.assigned_to OR NEW.status_id IS NOT OLD.status_id OR NEW.status_category IS NOT OLD.status_category OR (NEW.resolved_at IS NULL) IS NOT (OLD.resolved_at IS NULL) OR (coalesce(NEW.resolved_at,0)=0) IS NOT (coalesce(OLD.resolved_at,0)=0))
 AND NEW.last_message_id IS OLD.last_message_id AND NEW.id IS OLD.id AND NEW.project_id IS OLD.project_id
 AND NEW.contact_id IS OLD.contact_id AND NEW.group_id IS OLD.group_id AND NEW.priority IS OLD.priority AND NEW.channel IS OLD.channel BEGIN
 UPDATE inbox_entries SET assigned_to=NEW.assigned_to,status_id=NEW.status_id,status_category=NEW.status_category,
  unresolved=NEW.resolved_at IS NULL,counts_open=coalesce(NEW.resolved_at,0)=0,
  updated_at=NEW.updated_at,ticket_version=(SELECT ticket_version FROM conversations WHERE id=NEW.id)
 WHERE conversation_id=NEW.id;
END;

-- These indexes are only sought with a concrete group or company.

DROP INDEX inbox_entries_company;
CREATE INDEX inbox_entries_company ON inbox_entries(project_id,company_id,sort_at DESC,conversation_id DESC) WHERE company_id IS NOT NULL;

DROP INDEX inbox_entries_group_order;
CREATE INDEX inbox_entries_group_order ON inbox_entries(project_id,group_id,sort_at DESC,conversation_id DESC) WHERE group_id IS NOT NULL;

DROP INDEX inbox_entries_group_status_order;
CREATE INDEX inbox_entries_group_status_order ON inbox_entries(project_id,group_id,status_category,sort_at DESC,conversation_id DESC) WHERE group_id IS NOT NULL;

DROP INDEX inbox_entries_group_sort_week_created_at;
CREATE INDEX inbox_entries_group_sort_week_created_at ON inbox_entries(project_id,group_id,(CASE WHEN typeof(sort_at) IN ('integer','real') THEN CAST(sort_at/604800000 AS INTEGER) END),CAST(created_at AS REAL)) WHERE group_id IS NOT NULL;

DROP INDEX inbox_entries_group_sort_week_updated_at;
CREATE INDEX inbox_entries_group_sort_week_updated_at ON inbox_entries(project_id,group_id,(CASE WHEN typeof(sort_at) IN ('integer','real') THEN CAST(sort_at/604800000 AS INTEGER) END),CAST(updated_at AS REAL)) WHERE group_id IS NOT NULL;

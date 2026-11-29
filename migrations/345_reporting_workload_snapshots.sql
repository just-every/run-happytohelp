-- Keep one workload snapshot per ticket; reports expand that ticket's
-- dimensions only after selecting the cohort or the active backlog.
CREATE TABLE reporting_workload_snapshots(
 conversation_id TEXT PRIMARY KEY REFERENCES reporting_conversations(conversation_id) ON DELETE CASCADE,
 project_id TEXT NOT NULL,
 scope_key TEXT NOT NULL,
 team_id TEXT,
 brand_id TEXT NOT NULL,
 imported INTEGER NOT NULL,
 created_at INTEGER NOT NULL,
 dimensions TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX reporting_workload_scope_created ON reporting_workload_snapshots(project_id,scope_key,created_at);

INSERT INTO reporting_workload_snapshots(conversation_id,project_id,scope_key,team_id,brand_id,imported,created_at,dimensions)
 SELECT conversation_id,project_id,scope_key,team_id,brand_id,imported,created_at,
  json_group_array(json_array(dimension,item_id,item_key) ORDER BY dimension,item_id)
 FROM reporting_workload_items GROUP BY conversation_id;

DROP TRIGGER reporting_workload_item_insert;
DROP TRIGGER reporting_workload_item_delete;
DROP TRIGGER reporting_workload_conversation_insert;
DROP TRIGGER reporting_workload_conversation_tags_insert;
DROP TRIGGER reporting_workload_conversation_tags_delete;
DROP TRIGGER reporting_workload_conversation_tags_update;
DROP TRIGGER reporting_workload_contact_companies_insert;
DROP TRIGGER reporting_workload_contact_companies_delete;
DROP TRIGGER reporting_workload_contact_companies_update;
DROP TRIGGER reporting_workload_move_in_conversations_insert;
DROP TRIGGER reporting_workload_move_in_conversations_delete;
DROP TRIGGER reporting_workload_move_in_conversations_update;
DROP TRIGGER reporting_workload_reporting_legacy_conversations_insert;
DROP TRIGGER reporting_workload_reporting_legacy_conversations_delete;
DROP TRIGGER reporting_workload_reporting_legacy_conversations_update;
DROP TRIGGER reporting_workload_conversation_merges_insert;
DROP TRIGGER reporting_workload_conversation_merges_delete;
DROP TRIGGER reporting_workload_conversation_merges_update;
DROP TRIGGER reporting_workload_company_update;

DROP TRIGGER reporting_conversation_update;
DROP TABLE reporting_workload_items;

CREATE VIEW reporting_workload_items AS
 SELECT w.project_id,w.conversation_id,json_extract(d.value,'$[0]') dimension,json_extract(d.value,'$[1]') item_id,
  json_extract(d.value,'$[2]') item_key,w.scope_key,w.team_id,w.brand_id,w.imported,w.created_at,c.status_category
 FROM reporting_workload_snapshots w JOIN reporting_conversations c USING(conversation_id)
 CROSS JOIN json_each(w.dimensions) d;

CREATE VIEW reporting_workload_key_delta AS
 SELECT NULL project_id,NULL scope_key,NULL team_id,NULL brand_id,NULL imported,NULL created_at,
  NULL dimension,NULL item_key,NULL amount WHERE 0;

CREATE TRIGGER reporting_workload_key_apply INSTEAD OF INSERT ON reporting_workload_key_delta BEGIN
 DELETE FROM reporting_workload_keys WHERE NEW.amount=-1 AND project_id=NEW.project_id AND scope_key=NEW.scope_key
  AND key_id=json_array(NEW.dimension,NEW.item_key) AND items=1;
 UPDATE reporting_workload_keys SET items=items-1,
  first_created_at= CASE WHEN first_created_at=NEW.created_at THEN (
   SELECT min(s.created_at) FROM reporting_workload_snapshots s
   WHERE s.project_id=NEW.project_id AND s.scope_key=NEW.scope_key AND EXISTS(
    SELECT 1 FROM json_each(s.dimensions) d WHERE json_extract(d.value,'$[0]')=NEW.dimension
     AND json_extract(d.value,'$[2]') IS NEW.item_key)
  ) ELSE first_created_at END
 WHERE NEW.amount=-1 AND project_id=NEW.project_id AND scope_key=NEW.scope_key AND key_id=json_array(NEW.dimension,NEW.item_key);
 INSERT INTO reporting_workload_keys(project_id,scope_key,key_id,dimension,item_key,team_id,brand_id,imported,first_created_at,items)
 SELECT NEW.project_id,NEW.scope_key,json_array(NEW.dimension,NEW.item_key),NEW.dimension,NEW.item_key,
  NEW.team_id,NEW.brand_id,NEW.imported,NEW.created_at,1 WHERE NEW.amount=1
 ON CONFLICT(project_id,scope_key,key_id) DO UPDATE SET
  items=items+1,first_created_at=min(first_created_at,excluded.first_created_at);
END;

CREATE TRIGGER reporting_workload_snapshot_added AFTER INSERT ON reporting_workload_snapshots BEGIN
 INSERT INTO reporting_workload_key_delta
 SELECT NEW.project_id,NEW.scope_key,NEW.team_id,NEW.brand_id,NEW.imported,NEW.created_at,
  json_extract(d.value,'$[0]'),json_extract(d.value,'$[2]'),1 FROM json_each(NEW.dimensions) d;
END;

CREATE TRIGGER reporting_workload_snapshot_removed AFTER DELETE ON reporting_workload_snapshots BEGIN
 INSERT INTO reporting_workload_key_delta
 SELECT OLD.project_id,OLD.scope_key,OLD.team_id,OLD.brand_id,OLD.imported,OLD.created_at,
  json_extract(d.value,'$[0]'),json_extract(d.value,'$[2]'),-1 FROM json_each(OLD.dimensions) d;
END;

CREATE TRIGGER reporting_workload_snapshot_changed AFTER UPDATE ON reporting_workload_snapshots BEGIN
 INSERT INTO reporting_workload_key_delta
 SELECT OLD.project_id,OLD.scope_key,OLD.team_id,OLD.brand_id,OLD.imported,OLD.created_at,
  json_extract(d.value,'$[0]'),json_extract(d.value,'$[2]'),-1 FROM json_each(OLD.dimensions) d
 WHERE OLD.project_id IS NOT NEW.project_id OR OLD.scope_key IS NOT NEW.scope_key
  OR OLD.created_at IS NOT NEW.created_at OR NOT EXISTS(SELECT 1 FROM json_each(NEW.dimensions) v WHERE v.value=d.value);
 INSERT INTO reporting_workload_key_delta
 SELECT NEW.project_id,NEW.scope_key,NEW.team_id,NEW.brand_id,NEW.imported,NEW.created_at,
  json_extract(d.value,'$[0]'),json_extract(d.value,'$[2]'),1 FROM json_each(NEW.dimensions) d
 WHERE OLD.project_id IS NOT NEW.project_id OR OLD.scope_key IS NOT NEW.scope_key
  OR OLD.created_at IS NOT NEW.created_at OR NOT EXISTS(SELECT 1 FROM json_each(OLD.dimensions) v WHERE v.value=d.value);
END;

CREATE VIEW reporting_workload_refresh AS SELECT NULL conversation_id WHERE 0;

CREATE TRIGGER reporting_workload_refresh_apply INSTEAD OF INSERT ON reporting_workload_refresh BEGIN
 DELETE FROM reporting_workload_snapshots WHERE conversation_id=NEW.conversation_id
  AND NOT EXISTS(SELECT 1 FROM reporting_workload_source WHERE conversation_id=NEW.conversation_id);
 INSERT INTO reporting_workload_snapshots(conversation_id,project_id,scope_key,team_id,brand_id,imported,created_at,dimensions)
 SELECT conversation_id,project_id,scope_key,team_id,brand_id,imported,created_at,
  json_group_array(json_array(dimension,item_id,item_key) ORDER BY dimension,item_id)
 FROM reporting_workload_source WHERE conversation_id=NEW.conversation_id GROUP BY conversation_id
 ON CONFLICT(conversation_id) DO UPDATE SET project_id=excluded.project_id,scope_key=excluded.scope_key,
  team_id=excluded.team_id,brand_id=excluded.brand_id,imported=excluded.imported,
  created_at=excluded.created_at,dimensions=excluded.dimensions
 WHERE project_id IS NOT excluded.project_id OR scope_key IS NOT excluded.scope_key
  OR created_at IS NOT excluded.created_at OR dimensions IS NOT excluded.dimensions;
END;

CREATE TRIGGER reporting_conversation_dimensions AFTER UPDATE OF project_id,created_at,assigned_to,group_id,brand_id,channel,contact_id ON conversations
 WHEN NEW.project_id IS NOT OLD.project_id OR NEW.created_at IS NOT OLD.created_at OR NEW.assigned_to IS NOT OLD.assigned_to
  OR NEW.group_id IS NOT OLD.group_id OR NEW.brand_id IS NOT OLD.brand_id
  OR NEW.channel IS NOT OLD.channel OR NEW.contact_id IS NOT OLD.contact_id BEGIN
 DELETE FROM reporting_conversations WHERE conversation_id=NEW.id AND NEW.project_id IS NOT OLD.project_id
  AND NOT EXISTS(SELECT 1 FROM messages m WHERE m.project_id=NEW.project_id AND m.conversation_id=NEW.id);
 UPDATE reporting_conversations SET project_id=NEW.project_id,created_at=NEW.created_at
 WHERE conversation_id=NEW.id AND (project_id IS NOT NEW.project_id OR created_at IS NOT NEW.created_at);
 INSERT OR IGNORE INTO reporting_conversations(conversation_id,project_id,created_at,status_category)
 SELECT NEW.id,NEW.project_id,NEW.created_at,NEW.status_category WHERE NEW.project_id IS NOT OLD.project_id
  AND EXISTS(SELECT 1 FROM messages m WHERE m.project_id=NEW.project_id AND m.conversation_id=NEW.id);
 INSERT INTO reporting_workload_refresh SELECT NEW.id WHERE EXISTS(
  SELECT 1 FROM reporting_conversations WHERE conversation_id=NEW.id);
END;

CREATE TRIGGER reporting_conversation_status AFTER UPDATE OF status_category ON conversations
 WHEN NEW.status_category IS NOT OLD.status_category BEGIN
 UPDATE reporting_conversations SET status_category=NEW.status_category
 WHERE conversation_id=NEW.id AND status_category IS NOT NEW.status_category;
END;

CREATE TRIGGER reporting_workload_conversation_insert AFTER INSERT ON reporting_conversations BEGIN
 INSERT INTO reporting_workload_refresh SELECT c.id FROM conversations c WHERE c.id=NEW.conversation_id;
END;

CREATE TRIGGER reporting_workload_conversation_tags_insert AFTER INSERT ON conversation_tags BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=NEW.project_id AND id=NEW.conversation_id));
END;

CREATE TRIGGER reporting_workload_conversation_tags_delete AFTER DELETE ON conversation_tags BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=OLD.project_id AND id=OLD.conversation_id));
END;

CREATE TRIGGER reporting_workload_conversation_tags_update AFTER UPDATE ON conversation_tags BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=OLD.project_id AND id=OLD.conversation_id) OR (project_id=NEW.project_id AND id=NEW.conversation_id));
END;

CREATE TRIGGER reporting_workload_contact_companies_insert AFTER INSERT ON contact_companies BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=NEW.project_id AND contact_id=NEW.contact_id));
END;

CREATE TRIGGER reporting_workload_contact_companies_delete AFTER DELETE ON contact_companies BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=OLD.project_id AND contact_id=OLD.contact_id));
END;

CREATE TRIGGER reporting_workload_contact_companies_update AFTER UPDATE ON contact_companies BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=OLD.project_id AND contact_id=OLD.contact_id) OR (project_id=NEW.project_id AND contact_id=NEW.contact_id));
END;

CREATE TRIGGER reporting_workload_move_in_conversations_insert AFTER INSERT ON move_in_conversations BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=NEW.project_id AND id=NEW.conversation_id));
END;

CREATE TRIGGER reporting_workload_move_in_conversations_delete AFTER DELETE ON move_in_conversations BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=OLD.project_id AND id=OLD.conversation_id));
END;

CREATE TRIGGER reporting_workload_move_in_conversations_update AFTER UPDATE ON move_in_conversations BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=OLD.project_id AND id=OLD.conversation_id) OR (project_id=NEW.project_id AND id=NEW.conversation_id));
END;

CREATE TRIGGER reporting_workload_reporting_legacy_conversations_insert AFTER INSERT ON reporting_legacy_conversations BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=NEW.project_id AND id=NEW.conversation_id));
END;

CREATE TRIGGER reporting_workload_reporting_legacy_conversations_delete AFTER DELETE ON reporting_legacy_conversations BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=OLD.project_id AND id=OLD.conversation_id));
END;

CREATE TRIGGER reporting_workload_reporting_legacy_conversations_update AFTER UPDATE ON reporting_legacy_conversations BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=OLD.project_id AND id=OLD.conversation_id) OR (project_id=NEW.project_id AND id=NEW.conversation_id));
END;

CREATE TRIGGER reporting_workload_conversation_merges_insert AFTER INSERT ON conversation_merges BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=NEW.project_id AND id=NEW.source_id));
END;

CREATE TRIGGER reporting_workload_conversation_merges_delete AFTER DELETE ON conversation_merges BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=OLD.project_id AND id=OLD.source_id));
END;

CREATE TRIGGER reporting_workload_conversation_merges_update AFTER UPDATE ON conversation_merges BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE (project_id=OLD.project_id AND id=OLD.source_id) OR (project_id=NEW.project_id AND id=NEW.source_id));
END;

CREATE TRIGGER reporting_workload_company_update AFTER UPDATE OF merged_into ON companies BEGIN
 INSERT INTO reporting_workload_refresh SELECT id FROM conversations WHERE id IN (SELECT id FROM conversations WHERE project_id=NEW.project_id AND contact_id IN (SELECT contact_id FROM contact_companies WHERE project_id=NEW.project_id AND company_id=NEW.id));
END;

-- A file an agent handed over for a mail that has not left. With the mail it becomes a file of that message (media) in the same commit.
-- What never leaves is deleted here, and its bytes with it.
CREATE TABLE agent_files(id TEXT PRIMARY KEY,project_id TEXT NOT NULL,added_by TEXT NOT NULL,agent_id TEXT NOT NULL,contact_id TEXT,email TEXT,
 object_key TEXT NOT NULL,filename TEXT NOT NULL,content_type TEXT NOT NULL,size INTEGER NOT NULL,sha256 TEXT NOT NULL,created_at INTEGER NOT NULL,uploaded_at INTEGER,expires_at INTEGER NOT NULL);
CREATE INDEX agent_files_end ON agent_files(expires_at);
CREATE TRIGGER agent_file_dispose AFTER DELETE ON agent_files WHEN NOT EXISTS(SELECT 1 FROM media WHERE object_key=OLD.object_key) BEGIN
 INSERT OR IGNORE INTO api_upload_disposals VALUES(OLD.object_key);
END;
CREATE TRIGGER agent_file_erasure AFTER UPDATE OF metadata_json ON contacts WHEN json_extract(NEW.metadata_json,'$.is_erasing')=1 OR json_extract(NEW.metadata_json,'$.is_erased')=1 BEGIN
 INSERT OR IGNORE INTO contact_erasure_objects(project_id,contact_id,kind,source_id,object_key) SELECT project_id,NEW.id,'media',id,object_key FROM agent_files
  WHERE project_id=NEW.project_id AND (contact_id=NEW.id OR email IN (lower(trim(OLD.email)),lower(trim(json_extract(OLD.metadata_json,'$.provided_email')))));
 DELETE FROM agent_files WHERE project_id=NEW.project_id AND (contact_id=NEW.id OR email IN (lower(trim(OLD.email)),lower(trim(json_extract(OLD.metadata_json,'$.provided_email')))));
END;

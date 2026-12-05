-- A poll is a read. Provision random job handles alongside the grant and
-- conversation, including both creation orders and pre-upgrade backlog.
CREATE TABLE h2h_draft_work_wakes (
 id INTEGER PRIMARY KEY,
 wake_key TEXT UNIQUE NOT NULL DEFAULT (
  lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||
  substr('89ab',(random() & 3)+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))
 ),
 grant_id TEXT,
 conversation_id TEXT,
 current INTEGER NOT NULL DEFAULT 1 CHECK(current IN (0,1)),
 CHECK(current=0 OR (grant_id IS NOT NULL AND conversation_id IS NOT NULL))
);
CREATE UNIQUE INDEX draft_work_current ON h2h_draft_work_wakes(conversation_id,grant_id) WHERE current=1;
CREATE INDEX draft_work_ticket ON h2h_draft_work_wakes(conversation_id);

CREATE VIEW h2h_draft_work_grants AS
 SELECT g.project_id,g.id AS grant_id FROM edition_grants g
 WHERE g.revoked_at IS NULL AND g.token_hash IS NOT NULL AND g.expires_at>unixepoch()*1000
 AND json(g.scopes)=json_array('support.drafts.prepare')
 AND json(g.targets)=json_array('projects/'||g.project_id||'/draft-jobs/next');
CREATE VIEW h2h_draft_work_sources AS
 SELECT c.id AS conversation_id,g.grant_id FROM conversations c
 JOIN h2h_draft_work_grants g ON g.project_id=c.project_id
 WHERE NOT EXISTS(SELECT 1 FROM contacts ct WHERE ct.id=c.contact_id AND ct.project_id=c.project_id AND
  (json_extract(ct.metadata_json,'$.is_erasing')=1 OR json_extract(ct.metadata_json,'$.is_erased')=1))
 AND NOT EXISTS(SELECT 1 FROM contact_erasures e WHERE e.project_id=c.project_id AND e.contact_id=c.contact_id);

INSERT INTO h2h_draft_work_wakes(conversation_id,grant_id) SELECT * FROM h2h_draft_work_sources;
CREATE TRIGGER draft_work_ticket_insert AFTER INSERT ON conversations BEGIN
 INSERT INTO h2h_draft_work_wakes(conversation_id,grant_id)
 SELECT * FROM h2h_draft_work_sources WHERE conversation_id=NEW.id;
END;
CREATE TRIGGER draft_work_grant_insert AFTER INSERT ON edition_grants WHEN NEW.token_hash IS NOT NULL BEGIN
 INSERT INTO h2h_draft_work_wakes(conversation_id,grant_id)
 SELECT * FROM h2h_draft_work_sources WHERE grant_id=NEW.id;
END;
CREATE TRIGGER draft_work_grant_activated AFTER UPDATE OF token_hash ON edition_grants
 WHEN OLD.token_hash IS NULL AND NEW.token_hash IS NOT NULL BEGIN
 INSERT INTO h2h_draft_work_wakes(conversation_id,grant_id)
 SELECT * FROM h2h_draft_work_sources WHERE grant_id=NEW.id
 ON CONFLICT(conversation_id,grant_id) WHERE current=1 DO NOTHING;
END;

-- Keep issued keys recognizable even after a stale zero, erasure or the
-- replay window. They must never become ordinary unbound selection keys.
CREATE TRIGGER draft_work_next_generation AFTER UPDATE OF current ON h2h_draft_work_wakes
 WHEN OLD.current=1 AND NEW.current=0 AND NEW.conversation_id IS NOT NULL BEGIN
 INSERT INTO h2h_draft_work_wakes(conversation_id,grant_id)
 SELECT * FROM h2h_draft_work_sources WHERE conversation_id=NEW.conversation_id AND grant_id=NEW.grant_id;
END;
CREATE TRIGGER draft_work_frontier AFTER UPDATE OF last_message_id,contact_id,requester_id ON conversations
 WHEN (OLD.last_message_id IS NOT NULL AND NEW.last_message_id IS NOT OLD.last_message_id)
  OR NEW.contact_id IS NOT OLD.contact_id OR NEW.requester_id IS NOT OLD.requester_id BEGIN
 UPDATE h2h_draft_work_wakes SET current=0 WHERE conversation_id=NEW.id AND current=1;
 INSERT INTO h2h_draft_work_wakes(conversation_id,grant_id)
 SELECT * FROM h2h_draft_work_sources WHERE conversation_id=NEW.id
 ON CONFLICT(conversation_id,grant_id) WHERE current=1 DO NOTHING;
END;
CREATE TRIGGER draft_work_occupied AFTER INSERT ON macro_drafts BEGIN
 UPDATE h2h_draft_work_wakes SET current=0 WHERE conversation_id=NEW.conversation_id AND current=1;
END;
CREATE TRIGGER draft_work_editing AFTER INSERT ON reply_draft_editors BEGIN
 UPDATE h2h_draft_work_wakes SET current=0 WHERE conversation_id=NEW.conversation_id AND current=1;
END;
CREATE TRIGGER draft_work_ticket_deleted AFTER DELETE ON conversations BEGIN
 UPDATE h2h_draft_work_wakes SET current=0,conversation_id=NULL,grant_id=NULL WHERE conversation_id=OLD.id;
END;
CREATE TRIGGER draft_work_contact_erased AFTER INSERT ON contact_erasures BEGIN
 UPDATE h2h_draft_work_wakes SET current=0,conversation_id=NULL,grant_id=NULL WHERE conversation_id IN
  (SELECT id FROM conversations WHERE project_id=NEW.project_id AND contact_id=NEW.contact_id);
END;

-- Only native intake reserves a new ticket. An empty dashboard ticket or
-- imported conversation has no reservation, even if its revision is zero.
CREATE TABLE customer_ticket_starts(
 conversation_id TEXT PRIMARY KEY REFERENCES conversations(id) ON DELETE CASCADE
);
CREATE TRIGGER customer_ticket_started AFTER UPDATE OF revision ON conversations
WHEN OLD.revision=0 AND NEW.revision>0 BEGIN
 DELETE FROM customer_ticket_starts WHERE conversation_id=NEW.id;
END;

-- One private row per newly committed incoming message. Nothing is inferred
-- or enqueued from existing transcript rows during this upgrade.
CREATE TABLE customer_turns(
 message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
 project_id TEXT NOT NULL, conversation_id TEXT NOT NULL,
 origin TEXT NOT NULL, action TEXT NOT NULL CHECK(action IN ('opened','appended','followup')),
 received_at INTEGER, released_at INTEGER, committed_at INTEGER NOT NULL,
 event_type TEXT CHECK(event_type IN ('product.ticket_opened','product.customer_reply')),
 event_key TEXT UNIQUE, authority TEXT,
 state TEXT NOT NULL CHECK(state IN ('excluded','pending','sending','unknown','recorded','duplicate','paused','conflict','revoked','refused')),
 attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER, attempted_at INTEGER, settled_at INTEGER,
 CHECK((event_key IS NULL)=(event_type IS NULL))
);
CREATE INDEX customer_turn_due ON customer_turns(next_at) WHERE next_at IS NOT NULL;
CREATE TRIGGER customer_turn_erased AFTER UPDATE OF erased_at ON messages WHEN NEW.erased_at IS NOT NULL BEGIN
 DELETE FROM customer_turns WHERE message_id=NEW.id;
END;

-- Even a short Stop between scheduled passes fences work waiting for
-- dispatch. A resumed installation can measure only later admissions.
CREATE TRIGGER customer_turn_business_stop AFTER UPDATE OF stopped,rev,owner_id ON bs_settings
WHEN NEW.stopped=1 OR NEW.rev IS NOT OLD.rev OR NEW.owner_id IS NOT OLD.owner_id BEGIN
 UPDATE customer_turns SET state='revoked',next_at=NULL,settled_at=CAST(unixepoch('subsec')*1000 AS INTEGER)
 WHERE next_at IS NOT NULL;
END;
CREATE TRIGGER customer_turn_policy_stop AFTER UPDATE OF local_paused,envelope ON agent_door_state
WHEN NEW.local_paused=1 OR CASE WHEN json_valid(NEW.envelope) THEN
 json_extract(NEW.envelope,'$.paused') IS NOT 0 OR json_extract(NEW.envelope,'$.seq') IS NOT json_extract(OLD.envelope,'$.seq')
 OR json_extract(OLD.envelope,'$.exp')<=unixepoch() OR json_extract(NEW.envelope,'$.exp')<=unixepoch() ELSE 1 END BEGIN
 UPDATE customer_turns SET state='revoked',next_at=NULL,settled_at=CAST(unixepoch('subsec')*1000 AS INTEGER)
 WHERE next_at IS NOT NULL;
END;

CREATE TRIGGER customer_turn_policy_removed AFTER DELETE ON agent_door_state BEGIN
 UPDATE customer_turns SET state='revoked',next_at=NULL,settled_at=CAST(unixepoch('subsec')*1000 AS INTEGER)
 WHERE next_at IS NOT NULL;
END;

-- API append responses name the destination, including a Closed follow-up
-- whose original ticket key differs. Private notes have no public message.
CREATE INDEX customer_turn_api_receipt ON api_appends(project_id,
 json_extract(response_json,'$.data.conversation_id'),json_extract(response_json,'$.data.id'))
 WHERE json_valid(response_json);

-- A remote Stop or rejected credential also retires siblings, even those
-- in backoff. A new deployment must independently establish permission.
CREATE TABLE customer_turn_blocks(binding TEXT PRIMARY KEY, reason TEXT NOT NULL);
CREATE TRIGGER customer_turn_relay_stop AFTER INSERT ON customer_turn_blocks BEGIN
 UPDATE customer_turns SET state=NEW.reason,next_at=NULL,settled_at=CAST(unixepoch('subsec')*1000 AS INTEGER)
 WHERE next_at IS NOT NULL AND json_extract(authority,'$[2]')=NEW.binding;
END;
CREATE TRIGGER customer_turn_settings_removed AFTER DELETE ON bs_settings BEGIN
 UPDATE customer_turns SET state='revoked',next_at=NULL,settled_at=CAST(unixepoch('subsec')*1000 AS INTEGER)
 WHERE next_at IS NOT NULL;
END;
CREATE TRIGGER customer_turn_rebind AFTER UPDATE OF owner_user_id,project_id ON h2h_business_project BEGIN
 UPDATE customer_turns SET state='revoked',next_at=NULL,settled_at=CAST(unixepoch('subsec')*1000 AS INTEGER)
 WHERE next_at IS NOT NULL;
END;
CREATE TRIGGER customer_turn_unlink AFTER DELETE ON h2h_business_project BEGIN
 UPDATE customer_turns SET state='revoked',next_at=NULL,settled_at=CAST(unixepoch('subsec')*1000 AS INTEGER)
 WHERE next_at IS NOT NULL;
END;

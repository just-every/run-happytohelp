-- What a company's manager would have done with one customer message, and what
-- somebody says happened outside HappyToHelp. Nothing reads this table to send,
-- queue, notify or change a ticket.
CREATE TABLE switch_on_turns(
 message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
 project_id TEXT NOT NULL REFERENCES projects(id),
 conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 would TEXT CHECK(would IN ('reply','act','hold','none')),
 reply TEXT NOT NULL DEFAULT '', action TEXT NOT NULL DEFAULT '', needs TEXT NOT NULL DEFAULT '',
 proposed_at INTEGER,
 outside TEXT CHECK(outside IN ('answered','not_answered')),
 outside_text TEXT NOT NULL DEFAULT '', outside_at INTEGER,
 outside_by TEXT CHECK(outside_by IN ('person','agent')),
 CHECK(would IS NOT NULL OR outside IS NOT NULL)
);
CREATE INDEX switch_on_conversation ON switch_on_turns(conversation_id);
-- Recent customer messages, whatever date their ticket carries.
CREATE INDEX switch_on_messages ON messages(project_id,created_at) WHERE actor_role='contact';

-- A proposed reply can repeat any part of its conversation. Erasing one message
-- removes every record kept for that conversation.
CREATE TRIGGER switch_on_message_erased AFTER UPDATE OF erased_at ON messages WHEN NEW.erased_at IS NOT NULL BEGIN
 DELETE FROM switch_on_turns WHERE conversation_id=NEW.conversation_id;
END;

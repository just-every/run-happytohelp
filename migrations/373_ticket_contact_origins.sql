-- Only new insertions supply evidence. Reconciliation can change the access
-- principal on messages and tickets, but never moves an original author.
-- A NULL message identifies the opening requester, even on an empty ticket.
CREATE TABLE ticket_contact_origins (
 project_id TEXT NOT NULL,
 conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 message_id TEXT UNIQUE REFERENCES messages(id) ON DELETE CASCADE,
 contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
 ref TEXT NOT NULL
);
CREATE INDEX ticket_contact_conversation ON ticket_contact_origins(conversation_id);
CREATE UNIQUE INDEX ticket_opening_requester ON ticket_contact_origins(conversation_id) WHERE message_id IS NULL;
CREATE INDEX ticket_contact_writer ON ticket_contact_origins(contact_id,project_id,conversation_id);

CREATE TRIGGER ticket_requester_insert AFTER INSERT ON conversations
WHEN NOT EXISTS(SELECT 1 FROM move_in_native_fences WHERE project_id=NEW.project_id AND conversation_id=NEW.id)
BEGIN
 INSERT INTO ticket_contact_origins
 SELECT NEW.project_id,NEW.id,NULL,ct.id,lower(hex(randomblob(16))) FROM contacts ct
 WHERE ct.project_id=NEW.project_id AND ct.id=coalesce(NEW.requester_id,NEW.contact_id)
 AND ct.id<>('no-requester:'||NEW.project_id)
 AND json_extract(ct.metadata_json,'$.is_deleted') IS NOT 1
 AND json_extract(ct.metadata_json,'$.is_erasing') IS NOT 1
 AND json_extract(ct.metadata_json,'$.is_erased') IS NOT 1;
END;

-- Reuse a random reference only within this ticket. Never derive it from
-- a mailbox, profile, message text, source identifier or delivery claim.
CREATE TRIGGER ticket_contact_insert AFTER INSERT ON messages
WHEN NEW.actor_role='contact' AND NEW.erased_at IS NULL BEGIN
 INSERT INTO ticket_contact_origins
 SELECT NEW.project_id,NEW.conversation_id,NEW.id,ct.id,
 coalesce((SELECT ref FROM ticket_contact_origins prior WHERE prior.project_id=NEW.project_id
  AND prior.contact_id=NEW.actor_id AND prior.conversation_id=NEW.conversation_id LIMIT 1),lower(hex(randomblob(16))))
 FROM contacts ct JOIN conversations c ON c.project_id=ct.project_id AND c.id=NEW.conversation_id
 WHERE ct.project_id=NEW.project_id AND ct.id=NEW.actor_id AND ct.id<>('no-requester:'||NEW.project_id)
 AND json_extract(ct.metadata_json,'$.is_deleted') IS NOT 1
 AND json_extract(ct.metadata_json,'$.is_erasing') IS NOT 1
 AND json_extract(ct.metadata_json,'$.is_erased') IS NOT 1
 -- The Freshdesk mapper assigns the description to the exported requester.
 -- Only subsequent conversation entries have their own recorded user_id.
 AND NOT EXISTS(SELECT 1 FROM move_in_conversations i WHERE i.project_id=NEW.project_id
  AND i.conversation_id=NEW.conversation_id AND i.vendor='freshdesk'
  AND NEW.local_id='import:description:'||i.source_id);
END;

CREATE TRIGGER ticket_contact_turn_erased AFTER UPDATE OF erased_at ON messages
WHEN NEW.erased_at IS NOT NULL BEGIN
 DELETE FROM ticket_contact_origins WHERE message_id=NEW.id;
END;

-- Fence the whole alias set before erasure removes the mailbox links, even
-- when the ticket now belongs to someone else.
CREATE TRIGGER ticket_contact_erased AFTER UPDATE OF metadata_json ON contacts
WHEN json_extract(NEW.metadata_json,'$.is_erased')=1 BEGIN
 DELETE FROM ticket_contact_origins WHERE project_id=NEW.project_id AND contact_id IN (
  SELECT NEW.id UNION ALL SELECT contact_id FROM mailbox_contact_aliases
   WHERE project_id=NEW.project_id AND canonical_id=NEW.id);
END;

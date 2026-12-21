-- No retrospective bindings. A current contact cannot prove an old destination.
-- Rotate opaque mailbox revisions without copying private addresses into the journal.
CREATE TABLE notification_address_versions (
 contact_id TEXT PRIMARY KEY, canonical TEXT, preference TEXT, approved TEXT
);
CREATE TRIGGER notification_address_change AFTER UPDATE OF email,metadata_json ON contacts
WHEN NEW.email IS NOT OLD.email
 OR json_extract(NEW.metadata_json,'$.provided_email') IS NOT json_extract(OLD.metadata_json,'$.provided_email')
 OR json_extract(NEW.metadata_json,'$.provided_email_source') IS NOT json_extract(OLD.metadata_json,'$.provided_email_source')
BEGIN
 INSERT INTO notification_address_versions(contact_id,canonical,preference,approved)
 VALUES(NEW.id,
  iif(NEW.email IS NOT OLD.email,hex(randomblob(16)),NULL),
  hex(randomblob(16)),
  iif(json_extract(NEW.metadata_json,'$.provided_email_source')='operator'
   OR json_extract(OLD.metadata_json,'$.provided_email_source')='operator',hex(randomblob(16)),NULL))
 ON CONFLICT(contact_id) DO UPDATE SET canonical=coalesce(excluded.canonical,canonical),
  preference=excluded.preference,approved=coalesce(excluded.approved,approved);
END;
-- A reused contact ID always starts a new generation, even if the original
-- predates this migration. Undoing an import leaves no orphan revisions.
CREATE TRIGGER notification_address_created AFTER INSERT ON contacts BEGIN
 INSERT OR REPLACE INTO notification_address_versions VALUES(NEW.id,hex(randomblob(16)),hex(randomblob(16)),hex(randomblob(16)));
END;
CREATE TRIGGER notification_address_removed AFTER DELETE ON contacts BEGIN
 DELETE FROM notification_address_versions WHERE contact_id=OLD.id;
END;

CREATE TABLE notification_publications (
 kind TEXT NOT NULL, work_id TEXT NOT NULL, project_id TEXT NOT NULL,
 conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 requester_id TEXT NOT NULL, channel TEXT NOT NULL, revision INTEGER NOT NULL,
 actor_id TEXT, policy TEXT NOT NULL, audience TEXT NOT NULL, requester_rule TEXT, disposition TEXT, revoked INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(kind,work_id)
);
CREATE INDEX notification_publication_ticket ON notification_publications(conversation_id);

-- Link the actual primary (which can be a participant) and sibling claims to
-- their contacts even after reassignment. Addresses stay on email_deliveries.
CREATE TABLE notification_delivery_contacts (
 delivery_id TEXT PRIMARY KEY REFERENCES email_deliveries(id) ON DELETE CASCADE,
 project_id TEXT NOT NULL, conversation_id TEXT NOT NULL, message_id TEXT NOT NULL,
 contact_id TEXT NOT NULL, destination TEXT NOT NULL
);
CREATE INDEX notification_delivery_owner ON notification_delivery_contacts(project_id,contact_id);

-- Moving a ticket back is not a new authorization. Keep the original
-- evidence, including on claims that already reached a provider.
CREATE TRIGGER notification_requester_changed AFTER UPDATE OF contact_id,requester_id ON conversations
WHEN NEW.contact_id IS NOT OLD.contact_id OR
 coalesce(NEW.requester_id,NEW.contact_id) IS NOT coalesce(OLD.requester_id,OLD.contact_id)
BEGIN
 UPDATE notification_publications SET revoked=1 WHERE conversation_id=OLD.id AND revoked=0;
END;

-- The explicit To, CC and BCC belong to a single immutable native command.
-- Forgetting them during erasure cannot turn it into a default-address send.
CREATE TRIGGER notification_options_removed AFTER DELETE ON email_message_options BEGIN
 UPDATE notification_publications SET revoked=1 WHERE kind='message' AND work_id IN
  (SELECT id FROM messages WHERE project_id=OLD.project_id AND conversation_id=OLD.conversation_id
   AND local_id=OLD.local_id AND actor_id=OLD.agent_id);
END;

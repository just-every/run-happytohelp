-- HappyToHelp uses native membership and workspace authority for the current
-- owner. The operator projection keeps the candidate's identity and epoch.
CREATE TABLE oa_owner_mailboxes (
 operator_id TEXT PRIMARY KEY REFERENCES oa_operators(id) ON DELETE CASCADE,
 operator_version INTEGER NOT NULL,
 email TEXT NOT NULL
);
CREATE TRIGGER oa_owner_mailbox_address_changed AFTER UPDATE OF email ON oa_operators
 WHEN NEW.email<>OLD.email
 BEGIN DELETE FROM oa_owner_mailboxes WHERE operator_id=NEW.id; END;
CREATE VIEW oa_mail_proof_owner AS SELECT id,version,lower(email) AS email FROM h2h_first_owner;

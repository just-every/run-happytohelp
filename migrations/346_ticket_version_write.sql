-- Admission and ticket edits advance the version in their canonical update.
-- Writers outside those doors still receive the existing automatic bump.
DROP TRIGGER ticket_version_update;
CREATE TRIGGER ticket_version_update AFTER UPDATE OF updated_at,revision ON conversations
 WHEN NEW.ticket_version<>OLD.ticket_version+1 BEGIN
 UPDATE conversations SET ticket_version=OLD.ticket_version+1 WHERE id=NEW.id;
END;

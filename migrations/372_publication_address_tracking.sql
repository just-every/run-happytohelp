-- Imported contacts without a publication need no mailbox history. Start
-- tracking the first time an address participates in an audience, including
-- excluded participants. NULL is the initial revision observed by the insert.
DROP TRIGGER notification_address_created;
DROP TRIGGER notification_address_removed;
DROP TRIGGER notification_address_change;

-- Preserve every existing version and only mark identities present in real
-- 371 publications. This creates no new authorization for earlier work.
INSERT OR IGNORE INTO notification_address_versions(contact_id)
 SELECT json_extract(person.value,'$[0]')
 FROM notification_publications p, json_each(p.audience) person;

CREATE TRIGGER notification_address_bound AFTER INSERT ON notification_publications BEGIN
 INSERT OR IGNORE INTO notification_address_versions(contact_id)
  SELECT json_extract(value,'$[0]') FROM json_each(NEW.audience);
END;

-- Keep the marker on deletion. Recreating an ID, even with the very same
-- address, must invalidate all earlier bindings to the deleted identity.
CREATE TRIGGER notification_address_reused AFTER INSERT ON contacts BEGIN
 UPDATE notification_address_versions
 SET canonical=hex(randomblob(16)),preference=hex(randomblob(16)),approved=hex(randomblob(16))
 WHERE contact_id=NEW.id;
END;

CREATE TRIGGER notification_address_change AFTER UPDATE OF email,metadata_json ON contacts
WHEN NEW.email IS NOT OLD.email
 OR json_extract(NEW.metadata_json,'$.provided_email') IS NOT json_extract(OLD.metadata_json,'$.provided_email')
 OR json_extract(NEW.metadata_json,'$.provided_email_source') IS NOT json_extract(OLD.metadata_json,'$.provided_email_source')
BEGIN
 UPDATE notification_address_versions SET
  canonical=iif(NEW.email IS NOT OLD.email,hex(randomblob(16)),canonical),
  preference=hex(randomblob(16)),
  approved=iif(json_extract(NEW.metadata_json,'$.provided_email_source')='operator'
   OR json_extract(OLD.metadata_json,'$.provided_email_source')='operator',hex(randomblob(16)),approved)
 WHERE contact_id=NEW.id;
END;

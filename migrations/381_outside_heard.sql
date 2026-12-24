-- When HappyToHelp learnt of the message a customer in the kept desk waits with.
-- happytohelp.outside.list gives it as the time of the event. It belongs to that
-- one message: a later look at the ticket, or a ticket that waits again with the
-- same message, does not move it. The store notes it by itself, so a Worker from
-- before this migration notes it too.
ALTER TABLE outside_tickets ADD COLUMN heard_id TEXT;
ALTER TABLE outside_tickets ADD COLUMN heard_at INTEGER;
-- What is known already is no news.
UPDATE outside_tickets SET heard_id=last_public_id;
-- told_id names the message from the start when it is older than the connection.
CREATE TRIGGER outside_ticket_heard_first AFTER INSERT ON outside_tickets WHEN NEW.state='waiting'
BEGIN
 UPDATE outside_tickets SET heard_id=NEW.last_public_id,
  heard_at=iif(NEW.told_id IS NEW.last_public_id,NULL,CAST(round(unixepoch('subsec')*1000) AS INTEGER))
  WHERE id=NEW.id;
END;
CREATE TRIGGER outside_ticket_heard AFTER UPDATE OF state,last_public_id ON outside_tickets
WHEN NEW.state='waiting' AND NEW.heard_id IS NOT NEW.last_public_id
BEGIN
 UPDATE outside_tickets SET heard_id=NEW.last_public_id,heard_at=CAST(round(unixepoch('subsec')*1000) AS INTEGER) WHERE id=NEW.id;
END;
CREATE INDEX outside_ticket_heard_at ON outside_tickets(project_id,heard_at) WHERE state='waiting' AND heard_at IS NOT NULL;
-- What the agent put to the owner, found by the message it answers.
CREATE INDEX agent_door_approvals_message ON agent_door_approvals(json_extract(saved,'$.args.id'),json_extract(saved,'$.args.last_message_id'))
 WHERE json_extract(saved,'$.args.last_message_id') IS NOT NULL;
-- Blocked people with an address, to leave them out without reading every contact.
CREATE INDEX contacts_blocked_address ON contacts(project_id,email)
 WHERE json_extract(metadata_json,'$.is_blocked') IS 1 AND email IS NOT NULL;

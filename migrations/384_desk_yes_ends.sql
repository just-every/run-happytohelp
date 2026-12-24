-- The owner's yes to later answers in the other desk is for the desk he saw. It
-- ends in the statement that disconnects that desk, for every answer and for one
-- kind of them, and the requests that wait for a yes there close with it.
-- Connecting the same desk again without disconnecting it only updates its row,
-- so that yes goes on. Agents work in the one workspace that is linked to the
-- Business. A desk of another workspace ends nothing.
CREATE TRIGGER outside_desk_ends_yes AFTER DELETE ON outside_desks
WHEN EXISTS(SELECT 1 FROM h2h_business_project WHERE project_id=OLD.project_id)
BEGIN
 UPDATE agent_door_standing_approvals SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),revoked_by='system:ended'
 WHERE revoked_at IS NULL AND surface GLOB 'happytohelp.outside_desk.answer.*';
 -- A yes that is being carried out writes its own outcome over this one.
 UPDATE agent_door_approvals SET state='expired',version=version+1,
  result=json_set(json_extract(saved,'$.result'),'$.outcome','refused','$.code','no_desk_connected','$.fields',json_object('reason','The desk this was for has been disconnected.'))
 WHERE state IN ('pending','executing') AND json_extract(saved,'$.tool')='happytohelp.outside_desk.answer' AND json_extract(saved,'$.tombstone') IS NULL;
END;
-- A call that read the old desk can file its request just after that. A yes to it stands for nothing: only one to a ticket
-- of the desk that is connected now does.
CREATE TRIGGER outside_desk_yes_is_for_this_desk BEFORE INSERT ON agent_door_standing_approvals
WHEN NEW.surface GLOB 'happytohelp.outside_desk.answer.*' AND NOT EXISTS(
 SELECT 1 FROM agent_door_approvals yes JOIN outside_tickets ticket ON ticket.id=json_extract(yes.saved,'$.args.id')
 JOIN h2h_business_project link ON link.project_id=ticket.project_id WHERE yes.id=NEW.granted_by_approval)
BEGIN SELECT RAISE(IGNORE); END;
-- What an earlier version left behind. A yes stays if it was to a ticket of the desk that is connected now. Where the words of
-- its request are deleted already, it stays if that answer was sent after this desk was connected, to the millisecond.
UPDATE agent_door_standing_approvals SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),revoked_by='system:ended'
WHERE revoked_at IS NULL AND surface GLOB 'happytohelp.outside_desk.answer.*' AND NOT EXISTS(
 SELECT 1 FROM outside_desks desk JOIN h2h_business_project link ON link.project_id=desk.project_id
 JOIN agent_door_approvals yes ON yes.id=agent_door_standing_approvals.granted_by_approval
 WHERE EXISTS(SELECT 1 FROM outside_tickets ticket WHERE ticket.project_id=desk.project_id AND ticket.id=json_extract(yes.saved,'$.args.id'))
  OR yes.state='executed' AND agent_door_standing_approvals.granted_at>strftime('%Y-%m-%dT%H:%M:%fZ',desk.connected_at/1000.0,'unixepoch'));
-- And a request about a ticket of a desk that is gone.
UPDATE agent_door_approvals SET state='expired',version=version+1,
 result=json_set(json_extract(saved,'$.result'),'$.outcome','refused','$.code','no_desk_connected','$.fields',json_object('reason','The desk this was for has been disconnected.'))
WHERE state='pending' AND json_extract(saved,'$.tool')='happytohelp.outside_desk.answer' AND json_extract(saved,'$.tombstone') IS NULL
 AND NOT EXISTS(SELECT 1 FROM outside_tickets ticket WHERE ticket.id=json_extract(agent_door_approvals.saved,'$.args.id'));

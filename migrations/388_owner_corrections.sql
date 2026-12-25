-- What an agent keeps from one correction of the owner or a teammate: one general line in the agent's own words, and the exact
-- wordings it replaces, copied from what the agent had written. It is never the owner's own rule. source is the refused request, the
-- changed draft or the write it comes from, and each is settled once. A line for one customer (only_here) stays with that customer.
-- One that is replaced or removed keeps its source and no words, so that the same correction is not offered again.
CREATE TABLE owner_corrections(
 id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 source TEXT, place TEXT NOT NULL CHECK(place IN ('here','desk')), ticket_id TEXT, number TEXT, customer TEXT, only_here INTEGER NOT NULL DEFAULT 0,
 made_by TEXT NOT NULL CHECK(made_by IN ('owner','teammate')), made_at INTEGER NOT NULL,
 says TEXT NOT NULL, instead_json TEXT NOT NULL DEFAULT '[]', older_json TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL,
 ended TEXT CHECK(ended IN ('replaced','removed'))
);
CREATE UNIQUE INDEX owner_correction_source ON owner_corrections(project_id,source) WHERE source IS NOT NULL;
CREATE INDEX owner_correction_project ON owner_corrections(project_id,made_at);
-- The last draft an agent left on a ticket here, in its own words. The editor holds what a person makes of it.
CREATE TABLE agent_draft_words(
 id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, conversation_id TEXT NOT NULL,
 content TEXT NOT NULL, saved_at INTEGER NOT NULL, UNIQUE(project_id,conversation_id)
);
-- An erased person's words go, and a line that was for them alone. A general line names nobody and loses its way back to them.
CREATE TRIGGER owner_correction_erasure AFTER UPDATE OF metadata_json ON contacts WHEN json_extract(NEW.metadata_json,'$.is_erasing')=1 OR json_extract(NEW.metadata_json,'$.is_erased')=1 BEGIN
 DELETE FROM agent_draft_words WHERE project_id=NEW.project_id AND conversation_id IN (SELECT id FROM conversations WHERE project_id=NEW.project_id AND contact_id=NEW.id);
 DELETE FROM owner_corrections WHERE project_id=NEW.project_id AND place='here' AND only_here=1 AND (customer=NEW.id OR ticket_id IN (SELECT id FROM conversations WHERE project_id=NEW.project_id AND contact_id=NEW.id));
 UPDATE owner_corrections SET source=NULL,ticket_id=NULL,customer=NULL WHERE project_id=NEW.project_id AND place='here' AND (customer=NEW.id OR ticket_id IN (SELECT id FROM conversations WHERE project_id=NEW.project_id AND contact_id=NEW.id));
END;
CREATE TRIGGER owner_correction_desk_erasure AFTER UPDATE OF state ON outside_tickets WHEN NEW.state='erased' AND OLD.state<>'erased' BEGIN
 DELETE FROM owner_corrections WHERE project_id=NEW.project_id AND place='desk' AND only_here=1 AND (ticket_id=NEW.id OR customer=OLD.customer_hash);
 UPDATE owner_corrections SET source=NULL,ticket_id=NULL,number=NULL,customer=NULL WHERE project_id=NEW.project_id AND place='desk' AND (ticket_id=NEW.id OR customer=OLD.customer_hash);
END;
-- A rule that the owner takes off the page Your help desk takes its wordings along, and all of them go with the desk.
CREATE TRIGGER owner_correction_rule_removed AFTER DELETE ON outside_rules WHEN OLD.source='correction' BEGIN
 UPDATE owner_corrections SET ended='removed',says='',instead_json='[]',older_json='[]' WHERE id=OLD.id AND ended IS NULL;
END;
CREATE TRIGGER owner_correction_desk_gone AFTER DELETE ON outside_desks BEGIN
 DELETE FROM owner_corrections WHERE project_id=OLD.project_id AND place='desk';
END;

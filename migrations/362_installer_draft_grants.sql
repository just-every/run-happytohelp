-- Base fb780271: modules/agent-door/schema/agent-door.sql, default-seed 0048_agent_installer_grants.sql.
CREATE TABLE IF NOT EXISTS agent_door_installer_grants (
  id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, request_jti TEXT NOT NULL UNIQUE, kid TEXT NOT NULL,
  agent TEXT NOT NULL, agent_name TEXT NOT NULL, job TEXT NOT NULL, scopes TEXT NOT NULL, sponsor TEXT NOT NULL,
  issued_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER, revoked_by TEXT, revoked_person TEXT
);
CREATE INDEX IF NOT EXISTS agent_door_installer_grants_agent ON agent_door_installer_grants(agent,job);

-- Capture the target in the issuance transaction. A later workspace link can
-- retire this grant, but cannot move its target or inherit its wake keys.
ALTER TABLE agent_door_installer_grants ADD COLUMN project_id TEXT;
DROP VIEW h2h_draft_work_grants;
CREATE VIEW h2h_draft_work_grants AS
 SELECT g.project_id,g.id AS grant_id FROM edition_grants g
 WHERE g.revoked_at IS NULL AND g.token_hash IS NOT NULL AND g.expires_at>unixepoch()*1000
 AND json(g.scopes)=json_array('support.drafts.prepare')
 AND json(g.targets)=json_array('projects/'||g.project_id||'/draft-jobs/next')
 UNION ALL
 SELECT g.project_id,g.id FROM agent_door_installer_grants g
 JOIN h2h_business_project link ON link.singleton=1 AND link.owner_user_id=g.sponsor AND link.project_id=g.project_id
 WHERE g.revoked_at IS NULL AND g.expires_at>unixepoch()*1000 AND g.job='support-drafts'
 AND json(g.scopes)=json_array('happytohelp.drafts.prepare');

CREATE TRIGGER h2h_installer_draft_target AFTER INSERT ON agent_door_installer_grants BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM h2h_agent_sponsor_owner WHERE id=NEW.sponsor)
  THEN RAISE(ABORT,'workspace owner changed') END;
 UPDATE agent_door_installer_grants SET project_id=(SELECT project_id FROM h2h_agent_sponsor_owner WHERE id=NEW.sponsor) WHERE id=NEW.id;
 INSERT INTO h2h_draft_work_wakes(conversation_id,grant_id)
 SELECT * FROM h2h_draft_work_sources WHERE grant_id=NEW.id;
END;

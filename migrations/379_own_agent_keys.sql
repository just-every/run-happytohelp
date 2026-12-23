-- The keys an owner makes for his own agent share agent_door_installer_grants. Each is bound to the linked
-- workspace like an installer grant, but any current owner of that workspace can make one, not only the owner
-- who claimed the installation. An older version of HappyToHelp admits none of these rows.
DROP TRIGGER h2h_installer_draft_target;
CREATE TRIGGER h2h_installer_draft_target AFTER INSERT ON agent_door_installer_grants WHEN NEW.agent NOT GLOB 'own:*' BEGIN
 SELECT RAISE(ABORT,'workspace owner changed')
 WHERE NOT EXISTS(SELECT 1 FROM h2h_agent_sponsor_owner WHERE id=NEW.sponsor);
 UPDATE agent_door_installer_grants SET project_id=(SELECT project_id FROM h2h_agent_sponsor_owner WHERE id=NEW.sponsor) WHERE id=NEW.id;
 INSERT INTO h2h_draft_work_wakes(conversation_id,grant_id)
 SELECT * FROM h2h_draft_work_sources WHERE grant_id=NEW.id;
END;
CREATE TRIGGER h2h_own_key_target AFTER INSERT ON agent_door_installer_grants WHEN NEW.agent GLOB 'own:*' BEGIN
 SELECT RAISE(ABORT,'workspace owner changed')
 WHERE NOT EXISTS(SELECT 1 FROM h2h_business_project link JOIN memberships m ON m.project_id=link.project_id
  WHERE link.singleton=1 AND m.user_id=NEW.sponsor AND m.role='owner');
 UPDATE agent_door_installer_grants SET project_id=(SELECT project_id FROM h2h_business_project WHERE singleton=1) WHERE id=NEW.id;
END;
CREATE INDEX agent_door_installer_grants_sponsor ON agent_door_installer_grants(sponsor);

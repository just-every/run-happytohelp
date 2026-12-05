-- Resolve the same owner and workspace for signed admission and durable retirement.
CREATE VIEW h2h_agent_sponsor_owner AS
 SELECT owner.id,owner.project_id,lower(owner.email) AS email FROM h2h_first_owner owner
 JOIN oa_operators directory ON directory.id=owner.id AND directory.project_id=owner.project_id
  AND directory.role='owner' AND directory.status='active' AND directory.email=owner.email COLLATE NOCASE
 JOIN h2h_business_project link ON link.singleton=1 AND link.owner_user_id=owner.id AND link.project_id=owner.project_id;

CREATE VIEW h2h_agent_sponsor_custody_lost AS
 SELECT s.challenge FROM agent_door_owner_sponsors s
 WHERE s.ended IS NULL AND NOT EXISTS(
  SELECT 1 FROM h2h_agent_sponsor_owner owner WHERE owner.id=s.native_owner_id AND owner.email=s.email
   AND NOT EXISTS(SELECT 1 FROM h2h_import_door_claim custody WHERE custody.installation_id=s.door_key
    AND (custody.owner_id<>owner.id OR custody.project_id<>owner.project_id)));

-- Recovering a previous owner or workspace state cannot reactivate an old challenge.
CREATE TRIGGER h2h_agent_sponsor_claim_changed AFTER UPDATE OF claim_id ON owner_setup
 WHEN NEW.claim_id<>OLD.claim_id BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch() WHERE ended IS NULL;
END;
CREATE TRIGGER h2h_agent_sponsor_claim_removed AFTER DELETE ON owner_setup BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch() WHERE ended IS NULL;
END;
CREATE TRIGGER h2h_agent_sponsor_workspace_changed AFTER UPDATE OF project_id,owner_user_id ON h2h_business_project
 WHEN NEW.project_id<>OLD.project_id OR NEW.owner_user_id<>OLD.owner_user_id BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch() WHERE ended IS NULL;
END;
CREATE TRIGGER h2h_agent_sponsor_workspace_removed AFTER DELETE ON h2h_business_project BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch() WHERE ended IS NULL;
END;
CREATE TRIGGER h2h_agent_sponsor_directory_changed AFTER UPDATE OF id,role,status,email,project_id ON oa_operators
 WHEN OLD.role='owner' BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch()
 WHERE challenge IN (SELECT challenge FROM h2h_agent_sponsor_custody_lost);
END;
CREATE TRIGGER h2h_agent_sponsor_directory_removed AFTER DELETE ON oa_operators WHEN OLD.role='owner' BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch()
 WHERE ended IS NULL AND native_owner_id=OLD.id;
END;
CREATE TRIGGER h2h_agent_sponsor_membership_changed AFTER UPDATE OF role,project_id,user_id ON memberships
 WHEN OLD.role='owner' BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch()
 WHERE challenge IN (SELECT challenge FROM h2h_agent_sponsor_custody_lost);
END;
CREATE TRIGGER h2h_agent_sponsor_membership_removed AFTER DELETE ON memberships WHEN OLD.role='owner' BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch()
 WHERE challenge IN (SELECT challenge FROM h2h_agent_sponsor_custody_lost);
END;
CREATE TRIGGER h2h_agent_sponsor_project_status_insert AFTER INSERT ON project_settings
 WHEN json_extract(NEW.settings_json,'$.deleted_at') IS NOT NULL OR json_extract(NEW.settings_json,'$.suspended_at') IS NOT NULL BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch()
 WHERE challenge IN (SELECT challenge FROM h2h_agent_sponsor_custody_lost);
END;
CREATE TRIGGER h2h_agent_sponsor_project_status_changed AFTER UPDATE OF settings_json ON project_settings
 WHEN json_extract(OLD.settings_json,'$.deleted_at') IS NULL AND json_extract(OLD.settings_json,'$.suspended_at') IS NULL
 AND (json_extract(NEW.settings_json,'$.deleted_at') IS NOT NULL OR json_extract(NEW.settings_json,'$.suspended_at') IS NOT NULL) BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch()
 WHERE challenge IN (SELECT challenge FROM h2h_agent_sponsor_custody_lost);
END;
CREATE TRIGGER h2h_agent_sponsor_import_claim_added AFTER INSERT ON h2h_import_door_claim BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch()
 WHERE challenge IN (SELECT challenge FROM h2h_agent_sponsor_custody_lost);
END;
CREATE TRIGGER h2h_agent_sponsor_import_claim_changed AFTER UPDATE ON h2h_import_door_claim BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch()
 WHERE challenge IN (SELECT challenge FROM h2h_agent_sponsor_custody_lost);
END;
CREATE TRIGGER h2h_agent_sponsor_import_claim_removed AFTER DELETE ON h2h_import_door_claim BEGIN
 UPDATE agent_door_owner_sponsors SET ended='native_owner_changed',ended_at=unixepoch()
 WHERE challenge IN (SELECT challenge FROM h2h_agent_sponsor_custody_lost);
END;

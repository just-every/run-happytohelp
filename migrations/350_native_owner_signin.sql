-- Rer reads these two Base names when issuing a grant. The setup claim, owner
-- membership, workspace binding and identity revision all remain native.
CREATE VIEW oa_bootstrap AS SELECT claim_id FROM owner_setup WHERE singleton=1;
CREATE VIEW oa_operators AS
 WITH candidates AS (
  SELECT u.id,u.email,u.created_at,m.project_id,m.role,'active' AS status,
         coalesce(e.epoch,0) AS version
  FROM oa_bootstrap b
  JOIN users u ON u.id=b.claim_id
  JOIN memberships m ON m.user_id=u.id AND m.role='owner'
  JOIN projects p ON p.id=m.project_id
  LEFT JOIN identity_recovery_epochs e ON e.user_id=u.id
  WHERE b.claim_id<>'existing-installation'
    AND NOT EXISTS (SELECT 1 FROM project_settings ps WHERE ps.project_id=p.id
      AND (json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL OR json_extract(ps.settings_json,'$.suspended_at') IS NOT NULL))
    AND (NOT EXISTS (SELECT 1 FROM h2h_business_project) OR EXISTS (
      SELECT 1 FROM h2h_business_project h WHERE h.singleton=1 AND h.owner_user_id=u.id AND h.project_id=p.id))
    AND (NOT EXISTS (SELECT 1 FROM h2h_import_door_claim) OR EXISTS (
      SELECT 1 FROM h2h_import_door_claim h WHERE h.owner_id=u.id AND h.project_id=p.id))
    AND (EXISTS (SELECT 1 FROM h2h_business_project) OR EXISTS (SELECT 1 FROM h2h_import_door_claim)
      OR (p.created_at=u.created_at AND (SELECT count(*) FROM memberships mm JOIN projects pp ON pp.id=mm.project_id
        WHERE mm.user_id=u.id AND mm.role='owner' AND pp.created_at=u.created_at)=1))
 )
 SELECT * FROM candidates WHERE (SELECT count(*) FROM candidates)=1;

CREATE TABLE oa_owner_signins (
 id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE,
 operator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, operator_version INTEGER NOT NULL,
 created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, consumed_at INTEGER,
 project_id TEXT
);
-- Base supplies the owner and version. Bind the native workspace at issuance
-- too, so changing the installation's project cannot move an outstanding link.
CREATE TRIGGER oa_owner_signins_project AFTER INSERT ON oa_owner_signins BEGIN
 UPDATE oa_owner_signins SET project_id=(SELECT project_id FROM oa_operators WHERE id=NEW.operator_id AND version=NEW.operator_version)
 WHERE id=NEW.id;
END;

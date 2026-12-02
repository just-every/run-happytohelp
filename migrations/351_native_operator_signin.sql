-- The released rer writer needs an upsertable directory. Native identity stays
-- authoritative. Only the reserved CLI operator can start without a native row.
CREATE TABLE oa_operators (
 id TEXT PRIMARY KEY,
 email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 display_name TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('owner','member')),
 status TEXT NOT NULL CHECK(status IN ('active','revoked')),
 created_at INTEGER NOT NULL,
 version INTEGER NOT NULL DEFAULT 0,
 project_id TEXT REFERENCES projects(id),
 provisioned INTEGER NOT NULL DEFAULT 0 CHECK(provisioned IN (0,1))
);
CREATE TABLE oa_tokens (
 id TEXT PRIMARY KEY,
 token_hash TEXT NOT NULL UNIQUE,
 kind TEXT NOT NULL CHECK(kind='magic'),
 operator_id TEXT NOT NULL REFERENCES oa_operators(id) ON DELETE CASCADE,
 operator_version INTEGER NOT NULL,
 return_to TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 consumed_at INTEGER,
 revoked_at INTEGER,
 admission TEXT UNIQUE
);
CREATE VIEW oa_sessions AS SELECT actor_id AS operator_id FROM sessions WHERE role='operator';

CREATE TRIGGER oa_operator_check BEFORE INSERT ON oa_operators WHEN NEW.provisioned=0 BEGIN
 SELECT RAISE(ABORT,'native operator unavailable')
  WHERE NEW.role<>'member' OR NEW.email<>'operator@rer.invalid'
   OR NEW.project_id IS NOT NULL OR NOT EXISTS(SELECT 1 FROM h2h_first_owner)
   OR EXISTS(SELECT 1 FROM users WHERE id=NEW.id OR lower(email)=NEW.email);
END;
CREATE TRIGGER oa_operator_bind AFTER INSERT ON oa_operators WHEN NEW.provisioned=0 BEGIN
 UPDATE oa_operators SET project_id=(SELECT project_id FROM h2h_first_owner) WHERE id=NEW.id;
END;

CREATE VIEW h2h_owner_signin_projection AS
 SELECT o.id,o.email,u.name AS display_name,o.role,o.status,o.created_at,o.version,o.project_id,1 AS provisioned
 FROM h2h_first_owner o JOIN users u ON u.id=o.id;
CREATE VIEW h2h_signin_projection AS
 SELECT * FROM h2h_owner_signin_projection
 UNION ALL
 SELECT u.id,u.email,u.name,'member','active',u.created_at,coalesce(e.epoch,0),o.project_id,1
 FROM h2h_first_owner o JOIN memberships m ON m.project_id=o.project_id AND m.role='operator'
 JOIN users u ON u.id=m.user_id AND u.email='operator@rer.invalid'
 LEFT JOIN identity_recovery_epochs e ON e.user_id=u.id;
INSERT INTO oa_operators SELECT * FROM h2h_signin_projection;

CREATE TRIGGER oa_owner_membership AFTER INSERT ON memberships WHEN NEW.role='owner' BEGIN
 INSERT INTO oa_operators SELECT * FROM h2h_owner_signin_projection WHERE id=NEW.user_id
 ON CONFLICT(id) DO UPDATE SET email=excluded.email,display_name=excluded.display_name,
  status='active',version=excluded.version,project_id=excluded.project_id WHERE oa_operators.role='owner';
END;
CREATE TRIGGER oa_signin_epoch_insert AFTER INSERT ON identity_recovery_epochs BEGIN
 UPDATE oa_operators SET version=NEW.epoch WHERE id=NEW.user_id;
END;
CREATE TRIGGER oa_signin_epoch_update AFTER UPDATE OF epoch ON identity_recovery_epochs BEGIN
 UPDATE oa_operators SET version=NEW.epoch WHERE id=NEW.user_id;
END;
CREATE TRIGGER oa_signin_owner_details AFTER UPDATE OF name,email ON users BEGIN
 UPDATE oa_operators SET email=NEW.email,display_name=NEW.name WHERE id=NEW.id AND role='owner';
END;

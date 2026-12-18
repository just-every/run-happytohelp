CREATE TABLE IF NOT EXISTS agent_door_state (
  id INTEGER PRIMARY KEY CHECK(id=1), envelope TEXT, local_document TEXT,
  local_revision INTEGER NOT NULL DEFAULT 0, local_paused INTEGER NOT NULL DEFAULT 0,
  decision_lock TEXT, decision_until INTEGER
);
CREATE TABLE IF NOT EXISTS agent_door_agents (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, specialist TEXT, sponsor TEXT NOT NULL,
  sponsor_name TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0,
  window INTEGER NOT NULL DEFAULT 0, requests INTEGER NOT NULL DEFAULT 0, tombstone TEXT
);
CREATE TABLE IF NOT EXISTS agent_door_audit (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, at TEXT NOT NULL,
  agent TEXT NOT NULL, classes TEXT NOT NULL, row TEXT NOT NULL, evidence TEXT
);
CREATE INDEX IF NOT EXISTS agent_door_audit_agent ON agent_door_audit(agent,sequence);
CREATE TABLE IF NOT EXISTS agent_door_calls (
  agent TEXT NOT NULL, key TEXT NOT NULL, digest TEXT NOT NULL, decision_id TEXT NOT NULL,
  created_at INTEGER NOT NULL, state TEXT NOT NULL, outcome TEXT, expires_at INTEGER, PRIMARY KEY(agent,key)
);
CREATE TABLE IF NOT EXISTS agent_door_approvals (
  id TEXT PRIMARY KEY, state TEXT NOT NULL, saved TEXT NOT NULL, approvals TEXT NOT NULL DEFAULT '[]',
  result TEXT, version INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agent_door_reviews (
  id TEXT PRIMARY KEY, state TEXT NOT NULL, saved TEXT NOT NULL, marked_by TEXT, marked_at TEXT
);
CREATE TABLE IF NOT EXISTS agent_door_events (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, uri TEXT NOT NULL, event TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS agent_door_events_uri ON agent_door_events(uri,sequence);
CREATE TABLE IF NOT EXISTS agent_door_usage (
  decision_id TEXT PRIMARY KEY, at INTEGER NOT NULL, seed TEXT NOT NULL, specialist TEXT, agent TEXT NOT NULL,
  classes TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS agent_door_usage_day ON agent_door_usage(at);

CREATE INDEX IF NOT EXISTS agent_door_calls_expiry ON agent_door_calls(expires_at);
CREATE TABLE IF NOT EXISTS agent_door_relay (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT, decision_id TEXT NOT NULL, business TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS agent_door_relay_business ON agent_door_relay(business,sequence);
CREATE INDEX IF NOT EXISTS agent_door_relay_decision ON agent_door_relay(decision_id,sequence);
-- Executions inherit only their decision's membership, including no membership.
-- Erasure drops the link, door and consent; preserve its existing membership.
-- Plain INSERT then DELETE: an outer UPSERT's conflict policy overrides a trigger's.
CREATE TRIGGER IF NOT EXISTS agent_door_relay_audit_insert AFTER INSERT ON agent_door_audit
WHEN json_extract(NEW.row,'$.door')='mcp' AND json_extract(NEW.row,'$.consent') IS NOT NULL
BEGIN
  INSERT INTO agent_door_relay(decision_id,business)
    SELECT NEW.id,business FROM (SELECT CASE WHEN json_extract(NEW.row,'$.decision_id') IS NOT NULL THEN
      (SELECT business FROM agent_door_relay WHERE decision_id=json_extract(NEW.row,'$.decision_id') ORDER BY sequence DESC LIMIT 1)
    ELSE COALESCE((SELECT business FROM agent_door_relay WHERE decision_id=NEW.id ORDER BY sequence DESC LIMIT 1),
      (SELECT json_extract(envelope,'$.business') FROM agent_door_state WHERE id=1)) END AS business)
    WHERE business IS NOT NULL;
  DELETE FROM agent_door_relay WHERE decision_id=NEW.id AND (
    sequence<(SELECT MAX(sequence) FROM agent_door_relay WHERE decision_id=NEW.id)
    OR (json_extract(NEW.row,'$.decision_id') IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM agent_door_relay WHERE decision_id=json_extract(NEW.row,'$.decision_id'))));
END;
CREATE TRIGGER IF NOT EXISTS agent_door_relay_audit_update AFTER UPDATE ON agent_door_audit
WHEN EXISTS(SELECT 1 FROM agent_door_relay WHERE decision_id=NEW.id)
  OR (json_extract(NEW.row,'$.door')='mcp' AND json_extract(NEW.row,'$.consent') IS NOT NULL)
BEGIN
  INSERT INTO agent_door_relay(decision_id,business)
    SELECT NEW.id,business FROM (SELECT CASE WHEN json_extract(NEW.row,'$.decision_id') IS NOT NULL THEN
      (SELECT business FROM agent_door_relay WHERE decision_id=json_extract(NEW.row,'$.decision_id') ORDER BY sequence DESC LIMIT 1)
    ELSE COALESCE((SELECT business FROM agent_door_relay WHERE decision_id=NEW.id ORDER BY sequence DESC LIMIT 1),
      (SELECT json_extract(envelope,'$.business') FROM agent_door_state WHERE id=1)) END AS business)
    WHERE business IS NOT NULL;
  DELETE FROM agent_door_relay WHERE decision_id=NEW.id AND (
    sequence<(SELECT MAX(sequence) FROM agent_door_relay WHERE decision_id=NEW.id)
    OR (json_extract(NEW.row,'$.decision_id') IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM agent_door_relay WHERE decision_id=json_extract(NEW.row,'$.decision_id'))));
END;
CREATE TRIGGER IF NOT EXISTS agent_door_relay_approval AFTER UPDATE OF state ON agent_door_approvals
WHEN EXISTS(SELECT 1 FROM agent_door_relay WHERE decision_id=json_extract(NEW.saved,'$.decision_id'))
BEGIN
  INSERT INTO agent_door_relay(decision_id,business)
    SELECT decision_id,business FROM agent_door_relay WHERE decision_id=json_extract(NEW.saved,'$.decision_id') ORDER BY sequence DESC LIMIT 1;
  DELETE FROM agent_door_relay WHERE decision_id=json_extract(NEW.saved,'$.decision_id')
    AND sequence<(SELECT MAX(sequence) FROM agent_door_relay WHERE decision_id=json_extract(NEW.saved,'$.decision_id'));
END;
CREATE TRIGGER IF NOT EXISTS agent_door_relay_review AFTER UPDATE OF state ON agent_door_reviews
WHEN EXISTS(SELECT 1 FROM agent_door_relay WHERE decision_id=json_extract(NEW.saved,'$.decision_id'))
BEGIN
  INSERT INTO agent_door_relay(decision_id,business)
    SELECT decision_id,business FROM agent_door_relay WHERE decision_id=json_extract(NEW.saved,'$.decision_id') ORDER BY sequence DESC LIMIT 1;
  DELETE FROM agent_door_relay WHERE decision_id=json_extract(NEW.saved,'$.decision_id')
    AND sequence<(SELECT MAX(sequence) FROM agent_door_relay WHERE decision_id=json_extract(NEW.saved,'$.decision_id'));
END;

CREATE TABLE agent_door_retired_refs (digest TEXT PRIMARY KEY, marker TEXT NOT NULL);

-- Installer-issued agent grants: the installing agent's own scoped, revocable grant, minted under install
-- authority (a key ring only the deployer can set). Installation authority: never archived, exported or restored.
CREATE TABLE IF NOT EXISTS agent_door_installer_grants (
  id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, request_jti TEXT NOT NULL UNIQUE, kid TEXT NOT NULL,
  agent TEXT NOT NULL, agent_name TEXT NOT NULL, job TEXT NOT NULL, scopes TEXT NOT NULL, sponsor TEXT NOT NULL,
  issued_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER, revoked_by TEXT, revoked_person TEXT
);
CREATE INDEX IF NOT EXISTS agent_door_installer_grants_agent ON agent_door_installer_grants(agent,job);
CREATE TABLE IF NOT EXISTS agent_door_effect_head (
  id INTEGER PRIMARY KEY CHECK(id=1),
  business TEXT NOT NULL,
  installation TEXT NOT NULL,
  seq INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  authority TEXT NOT NULL,
  iat INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS agent_door_receiver_qualifications (
  id TEXT PRIMARY KEY NOT NULL,
  business_id TEXT NOT NULL,
  installation_id TEXT NOT NULL,
  seed TEXT NOT NULL,
  scope TEXT NOT NULL,
  statement_json TEXT NOT NULL CHECK(json_valid(statement_json)),
  withdrawn_at TEXT
) WITHOUT ROWID;
CREATE UNIQUE INDEX IF NOT EXISTS agent_door_receiver_active_scope
  ON agent_door_receiver_qualifications(business_id, installation_id, seed, scope) WHERE withdrawn_at IS NULL;
CREATE TRIGGER IF NOT EXISTS agent_door_receiver_qualification_new_id
  BEFORE INSERT ON agent_door_receiver_qualifications
  WHEN EXISTS (SELECT 1 FROM agent_door_receiver_qualifications WHERE id=NEW.id OR
    (business_id=NEW.business_id AND installation_id=NEW.installation_id AND seed=NEW.seed AND scope=NEW.scope AND withdrawn_at IS NULL))
  BEGIN SELECT RAISE(ABORT,'receiver_qualification_exists'); END;
CREATE TRIGGER IF NOT EXISTS agent_door_receiver_qualification_withdraw_only
  BEFORE UPDATE ON agent_door_receiver_qualifications
  WHEN NEW.id IS NOT OLD.id OR NEW.withdrawn_at IS NULL
    OR (OLD.withdrawn_at IS NOT NULL AND NEW.withdrawn_at IS NOT OLD.withdrawn_at)
    OR NOT (
      (OLD.withdrawn_at IS NULL AND NEW.business_id IS OLD.business_id AND NEW.installation_id IS OLD.installation_id
       AND NEW.seed IS OLD.seed AND NEW.scope IS OLD.scope AND NEW.statement_json IS OLD.statement_json)
      OR (NEW.business_id='' AND NEW.installation_id='' AND NEW.seed='' AND NEW.scope='' AND NEW.statement_json='{}')
    )
  BEGIN SELECT RAISE(ABORT,'receiver_qualification_immutable'); END;
CREATE TRIGGER IF NOT EXISTS agent_door_receiver_qualification_keep
  BEFORE DELETE ON agent_door_receiver_qualifications
  BEGIN SELECT RAISE(ABORT,'receiver_qualification_immutable'); END;
CREATE TABLE IF NOT EXISTS agent_door_standing_approvals (
  id TEXT PRIMARY KEY NOT NULL,
  business TEXT NOT NULL,
  installation TEXT NOT NULL,
  owner TEXT NOT NULL,
  native_owner TEXT NOT NULL,
  surface TEXT NOT NULL,
  rule TEXT NOT NULL,
  classes TEXT NOT NULL CHECK(json_valid(classes)),
  granted_at TEXT NOT NULL,
  granted_by_approval TEXT NOT NULL,
  revoked_at TEXT,
  revoked_by TEXT
) WITHOUT ROWID;
CREATE UNIQUE INDEX IF NOT EXISTS agent_door_standing_active
  ON agent_door_standing_approvals(business, installation, surface) WHERE revoked_at IS NULL;
CREATE TRIGGER IF NOT EXISTS agent_door_standing_revoke_only
  BEFORE UPDATE ON agent_door_standing_approvals
  WHEN OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL OR NEW.revoked_by IS NULL
    OR NEW.id IS NOT OLD.id OR NEW.business IS NOT OLD.business OR NEW.installation IS NOT OLD.installation
    OR NEW.owner IS NOT OLD.owner OR NEW.native_owner IS NOT OLD.native_owner OR NEW.surface IS NOT OLD.surface
    OR NEW.rule IS NOT OLD.rule OR NEW.classes IS NOT OLD.classes OR NEW.granted_at IS NOT OLD.granted_at
    OR NEW.granted_by_approval IS NOT OLD.granted_by_approval
  BEGIN SELECT RAISE(ABORT,'standing_approval_immutable'); END;

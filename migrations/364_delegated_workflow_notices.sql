-- Native operation, approval fingerprint and per-action mail evidence are admitted
-- together with the delegated ticket update. Store no recipient or message copy.
CREATE TABLE h2h_delegated_notices(
 operation_id TEXT NOT NULL REFERENCES h2h_agent_operations(id) ON DELETE CASCADE,
 project_id TEXT NOT NULL REFERENCES projects(id),
 conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 rule_id TEXT NOT NULL, version INTEGER NOT NULL, action_index INTEGER NOT NULL,
 grant_json TEXT NOT NULL, fingerprint TEXT NOT NULL, notice_digest TEXT NOT NULL, rules_digest TEXT NOT NULL,
 PRIMARY KEY(operation_id,rule_id,version,action_index)
);
CREATE TRIGGER h2h_delegated_notice_immutable BEFORE UPDATE ON h2h_delegated_notices
 BEGIN SELECT RAISE(ABORT,'Immutable delegated notification evidence'); END;
CREATE TABLE IF NOT EXISTS agent_door_effect_head (
  id INTEGER PRIMARY KEY CHECK(id=1),
  business TEXT NOT NULL,
  installation TEXT NOT NULL,
  seq INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  authority TEXT NOT NULL,
  iat INTEGER NOT NULL
);

-- Install only on editions opting in to the attested Business owner binding.
-- The consumed challenge remains as the audit record after its authority ends.
CREATE TABLE agent_door_owner_sponsors (
  challenge TEXT PRIMARY KEY NOT NULL, business TEXT NOT NULL, owner_id TEXT NOT NULL,
  native_owner_id TEXT NOT NULL, email TEXT NOT NULL, issuer TEXT NOT NULL,
  installation TEXT NOT NULL, origin TEXT NOT NULL, key_ring TEXT NOT NULL,
  door_key TEXT NOT NULL, binding_kid TEXT NOT NULL, revision_kid TEXT NOT NULL,
  seq INTEGER NOT NULL, revision INTEGER NOT NULL, revision_signature TEXT NOT NULL,
  bound_at INTEGER NOT NULL DEFAULT (unixepoch()), ended TEXT, ended_at INTEGER
);
CREATE INDEX agent_door_owner_sponsors_active ON agent_door_owner_sponsors(owner_id) WHERE ended IS NULL;

CREATE TRIGGER agent_door_owner_sponsor_replace AFTER INSERT ON agent_door_owner_sponsors BEGIN
  UPDATE agent_door_owner_sponsors SET ended='rebound',ended_at=unixepoch()
  WHERE ended IS NULL AND challenge<>NEW.challenge;
END;
CREATE TRIGGER agent_door_owner_sponsor_policy AFTER UPDATE OF envelope,local_paused ON agent_door_state BEGIN
  UPDATE agent_door_owner_sponsors SET ended='policy_changed',ended_at=unixepoch() WHERE ended IS NULL AND (
    NEW.local_paused<>0 OR json_extract(NEW.envelope,'$.paused') IS NOT 0
    OR json_extract(NEW.envelope,'$.business') IS NOT business OR json_extract(NEW.envelope,'$.seq') IS NOT seq
    OR json_extract(NEW.envelope,'$.revision_signature') IS NOT revision_signature);
END;
CREATE TRIGGER agent_door_owner_sponsor_policy_removed AFTER DELETE ON agent_door_state BEGIN
  UPDATE agent_door_owner_sponsors SET ended='policy_removed',ended_at=unixepoch() WHERE ended IS NULL;
END;
CREATE TRIGGER agent_door_owner_sponsor_settings AFTER INSERT ON bs_settings BEGIN
  UPDATE agent_door_owner_sponsors SET ended='business_settings',ended_at=unixepoch() WHERE ended IS NULL;
END;
CREATE TRIGGER agent_door_owner_sponsor_revoke_key AFTER INSERT ON ik_door_revoked_keys BEGIN
  UPDATE agent_door_owner_sponsors SET ended='key_revoked',ended_at=unixepoch()
  WHERE ended IS NULL AND door_key=NEW.installation_id AND NEW.kid IN (binding_kid,revision_kid);
END;

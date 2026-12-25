-- The owner can let the Business ask and not enter (scripts/business-access.mjs). What it signed last then stands here, as a limit beside
-- the owner's own rules, and never where it would let an agent in. Empty until the owner turns that on.
CREATE TABLE IF NOT EXISTS agent_door_business_asks (
  id INTEGER PRIMARY KEY CHECK(id=1),
  since INTEGER NOT NULL, turn TEXT NOT NULL,
  business TEXT, seq INTEGER NOT NULL DEFAULT -1, iat INTEGER NOT NULL DEFAULT 0, revision INTEGER, document TEXT,
  relayed INTEGER NOT NULL DEFAULT 0, stopped INTEGER NOT NULL DEFAULT 0
);
-- A rer that knows `deploy --business` asks here whether the owner has a password: sign-in mail through Run Edit Run ends with that setting.
CREATE VIEW rer_owner_passwords AS SELECT user_id AS operator_id FROM credentials;

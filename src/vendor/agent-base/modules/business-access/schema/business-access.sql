-- What a Business that may only ask has told this tool, apart from the state that lets one in (agent_door_state.envelope).
CREATE TABLE IF NOT EXISTS agent_door_business_asks (
  id INTEGER PRIMARY KEY CHECK(id=1),
  since INTEGER NOT NULL, turn TEXT NOT NULL,
  business TEXT, seq INTEGER NOT NULL DEFAULT -1, iat INTEGER NOT NULL DEFAULT 0, revision INTEGER, document TEXT,
  relayed INTEGER NOT NULL DEFAULT 0, stopped INTEGER NOT NULL DEFAULT 0
);

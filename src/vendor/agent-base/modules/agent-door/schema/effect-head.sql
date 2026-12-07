CREATE TABLE IF NOT EXISTS agent_door_effect_head (
  id INTEGER PRIMARY KEY CHECK(id=1),
  business TEXT NOT NULL,
  installation TEXT NOT NULL,
  seq INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  authority TEXT NOT NULL,
  iat INTEGER NOT NULL
);

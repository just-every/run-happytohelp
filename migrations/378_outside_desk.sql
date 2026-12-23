-- A company keeps the desk it has and its agent answers the open tickets
-- there. Nothing of that desk becomes a ticket or a contact here. Disconnect
-- deletes the desk's row, and everything below goes with it.
CREATE TABLE outside_desks(
 project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
 vendor TEXT NOT NULL CHECK(vendor IN ('zendesk','freshdesk')),
 account TEXT NOT NULL, client_id TEXT, scopes TEXT,
 state TEXT NOT NULL CHECK(state IN ('connected','reconnect')),
 access_ciphertext TEXT NOT NULL, refresh_ciphertext TEXT, access_expires_at INTEGER, refresh_expires_at INTEGER,
 generation INTEGER NOT NULL DEFAULT 1, refreshing_until INTEGER,
 author_id TEXT, author_name TEXT,
 hook_hash TEXT NOT NULL UNIQUE, hook_seen_at INTEGER, named_json TEXT NOT NULL DEFAULT '[]',
 next_look_at INTEGER NOT NULL, looked_at INTEGER, look_error TEXT, open_total INTEGER,
 before_json TEXT, since_json TEXT, measured_at INTEGER,
 connected_by TEXT NOT NULL, connected_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE outside_desk_authorizations(
 state_hash TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 actor_id TEXT NOT NULL, session_hash TEXT NOT NULL, account TEXT NOT NULL, client_id TEXT NOT NULL,
 verifier_ciphertext TEXT NOT NULL, redirect_uri TEXT NOT NULL, expires_at INTEGER NOT NULL
);
-- What is needed to know who waits: a line of the last message, never the
-- thread. The row is deleted a week after nobody waits on the company there.
-- An erased person's row keeps the number alone, so the ticket is not read again.
CREATE TABLE outside_tickets(
 id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES outside_desks(project_id) ON DELETE CASCADE,
 number TEXT NOT NULL, url TEXT NOT NULL, subject TEXT NOT NULL, customer_name TEXT, customer_hash TEXT,
 state TEXT NOT NULL CHECK(state IN ('waiting','answered','finished','erased')), stamp TEXT NOT NULL,
 last_public_id TEXT, excerpt TEXT NOT NULL DEFAULT '', waiting_since INTEGER, quiet_at INTEGER,
 earlier_json TEXT NOT NULL DEFAULT '[]', told_id TEXT, opened_at INTEGER NOT NULL, seen_at INTEGER NOT NULL,
 UNIQUE(project_id,number)
);
-- One row for each note or answer HappyToHelp puts in that desk, written
-- before the desk is asked. Only one per ticket can be without an answer.
CREATE TABLE outside_writes(
 id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES outside_desks(project_id) ON DELETE CASCADE,
 ticket_id TEXT NOT NULL, number TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('note','answer')),
 base_id TEXT NOT NULL, content TEXT, body TEXT, rests_on TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('sending','unconfirmed','done','changed','refused','failed')), remote_id TEXT,
 outcome TEXT CHECK(outcome IN ('sent_as_written','sent_changed','thrown_away','overtaken','replaced')), sent_text TEXT,
 created_at INTEGER NOT NULL, settled_at INTEGER, outcome_at INTEGER
);
CREATE UNIQUE INDEX outside_write_unsettled ON outside_writes(project_id,ticket_id) WHERE state IN ('sending','unconfirmed');
CREATE INDEX outside_write_ticket ON outside_writes(project_id,ticket_id,created_at);
-- The owner's own rules, and those the agent took from his corrections.
CREATE TABLE outside_rules(
 id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES outside_desks(project_id) ON DELETE CASCADE,
 content TEXT NOT NULL, source TEXT NOT NULL CHECK(source IN ('owner','correction')), number TEXT, created_at INTEGER NOT NULL
);

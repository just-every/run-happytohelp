-- The kinds of answer an agent names in its own words, and what became of each
-- answer it named so. A kind is found by the workspace, the tool and its name.
-- Only the name the agent gave the kind is text here, never an answer.
CREATE TABLE answer_kinds(
 id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 name TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX answer_kind_project ON answer_kinds(project_id,created_at);
-- One row for each request to the owner, each reply here and each note or answer
-- in the kept desk. id is the id of that request, message or write. A request
-- keeps for_kind when it asked for a lasting yes to the kind, and declined when
-- the owner said no: the words of a request are deleted before its count is.
CREATE TABLE answer_kind_marks(
 id TEXT PRIMARY KEY, kind_id TEXT NOT NULL REFERENCES answer_kinds(id) ON DELETE CASCADE,
 message_id TEXT REFERENCES messages(id) ON DELETE CASCADE,
 write_id TEXT REFERENCES outside_writes(id) ON DELETE CASCADE,
 for_kind INTEGER NOT NULL DEFAULT 0, declined INTEGER NOT NULL DEFAULT 0,
 -- Whether a person said yes to these words, or the standing yes they went out under.
 approved INTEGER NOT NULL DEFAULT 0, standing_id TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX answer_kind_mark ON answer_kind_marks(kind_id,created_at);
CREATE INDEX answer_kind_message ON answer_kind_marks(message_id) WHERE message_id IS NOT NULL;
CREATE INDEX answer_kind_write ON answer_kind_marks(write_id) WHERE write_id IS NOT NULL;
CREATE INDEX answer_kind_standing ON answer_kind_marks(standing_id) WHERE standing_id IS NOT NULL;

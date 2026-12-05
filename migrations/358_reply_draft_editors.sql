-- A dashboard editor reserves before accepting tab-local text or attachments.
-- Editor keys contain no content and are valid only while their session is live.
CREATE TABLE reply_draft_editors(
 project_id TEXT NOT NULL,
 conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 actor_id TEXT NOT NULL,
 editor_id TEXT NOT NULL,
 session_hash TEXT NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
 PRIMARY KEY(project_id,conversation_id,actor_id,editor_id),
 FOREIGN KEY(project_id,actor_id) REFERENCES memberships(project_id,user_id) ON DELETE CASCADE
);
CREATE INDEX reply_draft_editors_session ON reply_draft_editors(session_hash);

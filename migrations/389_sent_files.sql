-- Finds the earlier mails that carried a file of this size (agent-door/sent-before.ts). Their bytes are then compared by SHA-256.
-- size comes first: with project_id first, SQLite chose this index for the files of an inbox page and read every file of the workspace.
CREATE INDEX media_sent_size ON media(size,project_id) WHERE message_id IS NOT NULL;

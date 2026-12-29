-- Finds the earlier mails that carried a file of this size (agent-door/sent-before.ts). Their bytes are then compared by SHA-256.
CREATE INDEX media_sent_size ON media(project_id,size) WHERE message_id IS NOT NULL;

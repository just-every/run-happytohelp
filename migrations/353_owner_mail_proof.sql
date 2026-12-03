-- Base's deployment proof reserves each signed nonce once before sending.
CREATE TABLE oa_limits (key TEXT PRIMARY KEY, window INTEGER NOT NULL, count INTEGER NOT NULL);

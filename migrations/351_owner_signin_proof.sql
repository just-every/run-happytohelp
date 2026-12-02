-- An owner grant proves first-owner sign-in, independent of mailbox control
-- and any enrolled second factor. Preserve existing proof rows on upgrade.
CREATE TABLE session_factors_owner(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,method TEXT NOT NULL CHECK(method IN ('password','email_link','totp','webauthn','recovery','installation','owner_link')),verified_at INTEGER NOT NULL);
INSERT INTO session_factors_owner(token_hash,user_id,method,verified_at) SELECT token_hash,user_id,method,verified_at FROM session_factors;
DROP TABLE session_factors;
ALTER TABLE session_factors_owner RENAME TO session_factors;

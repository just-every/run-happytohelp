-- An owner grant proves first-owner sign-in, independent of mailbox control
-- and any enrolled second factor. Preserve existing proofs and their row IDs.
-- Avoid a rename, which revalidates unrelated views in historical archives.
CREATE TABLE session_factors_saved AS SELECT rowid AS saved_rowid,token_hash,user_id,method,verified_at FROM session_factors;
DROP TABLE session_factors;
CREATE TABLE session_factors(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,method TEXT NOT NULL CHECK(method IN ('password','email_link','totp','webauthn','recovery','installation','owner_link')),verified_at INTEGER NOT NULL);
INSERT INTO session_factors(rowid,token_hash,user_id,method,verified_at) SELECT saved_rowid,token_hash,user_id,method,verified_at FROM session_factors_saved;
DROP TABLE session_factors_saved;

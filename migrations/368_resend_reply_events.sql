-- Keep acceptance and its replay fence independent of later mail-server outcomes.
-- Only the Resend adapter records this association. Provider IDs are opaque.
CREATE TABLE resend_reply_receipts(
 delivery_id TEXT PRIMARY KEY REFERENCES email_deliveries(id) ON DELETE CASCADE,
 provider_id TEXT NOT NULL
);
CREATE INDEX resend_reply_provider ON resend_reply_receipts(provider_id);

CREATE TABLE resend_reply_events(
 event_hash TEXT PRIMARY KEY,
 delivery_id TEXT NOT NULL REFERENCES resend_reply_receipts(delivery_id) ON DELETE CASCADE,
 state TEXT NOT NULL CHECK(state IN ('delivered','bounced')),
 occurred_at INTEGER NOT NULL
);
CREATE INDEX resend_reply_latest ON resend_reply_events(delivery_id,occurred_at DESC,state);

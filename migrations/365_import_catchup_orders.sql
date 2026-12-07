-- A Business-signed, owner-approved Zendesk catch-up work order
-- (rer-import-order+jwt, zendesk-catchup/1). It is usable with general imports
-- off. Rows hold identifiers, digests and the signed order only; no source content.
CREATE TABLE h2h_import_orders (
 digest TEXT PRIMARY KEY CHECK(length(digest)=64),
 jti TEXT NOT NULL,
 installation_id TEXT NOT NULL, origin TEXT NOT NULL,
 business TEXT NOT NULL, business_owner TEXT NOT NULL,
 executor TEXT NOT NULL, sponsor_id TEXT NOT NULL, project_id TEXT NOT NULL,
 worker TEXT NOT NULL, signed_source TEXT NOT NULL, generation TEXT NOT NULL,
 policy_revision INTEGER NOT NULL, policy_seq INTEGER NOT NULL, policy_digest TEXT NOT NULL,
 source_manifest TEXT NOT NULL, expires INTEGER NOT NULL,
 order_jws TEXT NOT NULL, accepted_at INTEGER NOT NULL
);

-- The original native reviews an order names. The reviewer is the run's
-- stored actor and stays recorded; discarded_by is the delegated manager.
CREATE TABLE h2h_import_order_reviews (
 order_digest TEXT NOT NULL REFERENCES h2h_import_orders(digest),
 label TEXT NOT NULL, run_id TEXT NOT NULL, fingerprint TEXT NOT NULL, reviewer_id TEXT NOT NULL,
 discarded_at INTEGER, discarded_by TEXT, discard_operation TEXT,
 PRIMARY KEY(order_digest,label), UNIQUE(order_digest,run_id)
);

-- Fresh plans in an order's lineage. Apply, status, reconcile and Undo reach only these.
CREATE TABLE h2h_import_order_plans (
 order_digest TEXT NOT NULL REFERENCES h2h_import_orders(digest),
 plan_id TEXT NOT NULL, upload_id TEXT NOT NULL, manifest TEXT NOT NULL, agent_id TEXT NOT NULL, at INTEGER NOT NULL,
 PRIMARY KEY(order_digest,plan_id)
);

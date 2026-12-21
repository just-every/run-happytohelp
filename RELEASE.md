# HappyToHelp 0.4.105

Operators can distinguish customer questions from API submissions and see when a message arrived, left review and entered the ticket. A manager can read the public file metadata on the exact waiting turn without opening an attachment. Uncertain history stays unknown.

Reporting stays off on upgrade. Where measurement is already authorized and separately configured, a new opening or reply gets one stable event key. Native support works without a relay.

### Upgrading from 0.4.104

Pause writers, schedules, consumers and delivery. Drain in-flight work, record the serving Worker and bindings and back up D1, R2 and Durable Objects. Apply 370_customer_turns.sql after 369 before starting the new Worker. Keep the same stores, issuer bindings, grants, drafts, claims and notice holds. Check owner access and scoped reads. No backfill or mail configuration is needed.

### Returning to 0.4.104

Pause and drain again. Follow [retained-store undo](docs/AGENT-DOOR.md#upgrade-and-retained-store-undo) to reconcile attempts and retire all outstanding reports before switching. Verify zero pending retries. Keep migration 370, the ledger and current stores. Restore the 0.4.104 Worker and its bindings. Check owner access, holds, drafts and claims. Never replay jobs, submissions, approvals or provider requests.

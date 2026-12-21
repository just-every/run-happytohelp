# HappyToHelp 0.4.107

Support can now compare the opening requester with the author of each public message, even after a mailbox merge or ticket reassignment. Use the message ID and revision to distinguish identical turns. Contact references work within one ticket. Missing or erased evidence reads as unknown.

Use the signed ticket read or operator transcript. Customer views gain no author references. Requester access can transfer, while existing audience checks, approvals and Stop still govern replies.

### Upgrading from 0.4.106

Pause ingress, writers, agents, schedules, consumers and delivery. Drain requests, record the serving Worker and bindings and reconcile pending claims. Verify a joint backup of D1, R2 and Durable Objects. Apply `373_ticket_contact_origins.sql` once after 372. Start 0.4.107 in isolation. Check scoped reads, unknown older contact history, new turns on a synthetic store, erasure, Stop and audience holds before resuming. No backfill.

### Returning to 0.4.106

Pause and drain again. Keep the current stores, migration ledger and 373. Restore the recorded 0.4.106 Worker and bindings for isolated reads only. Its reads lack the new attribution and privacy checks. The database triggers still record new origins and remove erased ones if writes occur. Keep writers, agents, consumers, schedules and delivery paused until 0.4.107 or a corrected release returns. Reconcile claims and receipts, leave uncertain outcomes unknown and never replay work. See [retained-store instructions](docs/AGENT-DOOR.md#adopting-the-change-on-a-retained-store).

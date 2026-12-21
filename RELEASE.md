# HappyToHelp 0.4.106

Staff replies, scheduled answers and inquiry acknowledgments keep the audience recorded when the work was committed. Reassigning a requester can transfer access to earlier messages. It cannot redirect their email. A conflicting Reply-To from another ticket stops a staff send. Sponsored answers still use the eligible canonical address or an operator’s approved choice.

Check the ticket for accepted copies, stopped mail or an unknown result before following up. A provider’s acceptance does not prove delivery. The status can compare the primary copy with today’s preference without showing a private address.

### Upgrading from 0.4.105

Pause ingress, writers, agents, schedules, consumers and delivery. Drain active work, record the serving Worker and bindings and reconcile pending claims. Back up D1, R2 and Durable Objects together. After 370, apply 371_notification_publications.sql and then 372_publication_address_tracking.sql before starting the new Worker and consumers. Keep grants, drafts, holds, erasure records and delivery history. Check owner access, scoped reads, pending schedules and notice controls before resuming. Leave reporting off without independent permission.

### Returning to 0.4.105

Pause and drain again. Reconcile attempts against existing receipts and preserve uncertainty on missing responses. Follow [retained-store undo](docs/email.md#upgrade-and-retained-store-undo-for-migrations-371-and-372). Retain 370, 371 and 372 along with the migration ledger and current stores. Restore the recorded 0.4.105 Worker and bindings for isolated reads only. Keep writers, agents, job processing and mail paused until a guarded Worker is back. Never replay submissions, approvals, jobs or provider requests.

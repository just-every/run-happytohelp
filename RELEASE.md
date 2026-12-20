# HappyToHelp 0.4.100

When an assistant repeats a follow-up that a teammate already accepted, it can keep the conversation and give an authorized answer. The quote, owner, deadline, stop condition and dependency must still match. The repeat adds no commitment or acceptance record.

New, pending or changed promises still require review. A repeat cannot clear another reason for review, including a workspace rule to review dependency lookups. Checks for copied private details and unsupported English claims cannot catch every wording.

### Upgrading from 0.4.99

Pause writers, schedules and delivery. Drain outstanding work, record the serving Worker and bindings, and back up D1, R2 and Durable Objects. Switch to the new Worker on the same stores. No migration or change to permissions is required.

### Returning to 0.4.99

Pause and drain again. Restore the 0.4.99 Worker and its recorded bindings on the same stores. Keep migration 369, the ledger, history and replay records. Repeated proposals will again require review. Do not restore an old snapshot or replay messages, jobs, approvals, notifications or provider requests.

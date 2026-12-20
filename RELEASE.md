# HappyToHelp 0.4.102

When you import the repository as a project, setup uses your verified account email privately for the first owner. Enter your display name and widget website, then choose mail and AI settings. You can leave mail off and decide about AI later.

Local setup still accepts or generates a private password. Existing owners keep their sign-in.

### Upgrading from 0.4.101

Pause agents, writers, schedules and delivery. Drain work, record the Worker, plan and bindings, and back up D1, R2 and Durable Objects. Use the new source on the same stores. No migration is required. Keep existing generated secrets and any mailbox-issued bindings. Check owner sign-in before resuming.

### Returning to 0.4.101

Pause and drain again. Restore the recorded Worker and its matching configuration on the same stores. Keep migration 369, owners, decisions, receipts and replay records. The older source cannot start a new generic import. Do not rerun setup or replay jobs, publications, approvals or provider requests.

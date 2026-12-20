# HappyToHelp 0.4.101

When you approve a first public help article, your manager can publish future guides without asking each time only after HappyToHelp confirms publication of the exact draft you reviewed. If the draft changed or the outcome is uncertain, other requests stay open.

Confirmed earlier approvals still work under your current policy. Unconfirmed approvals remain in the history and grant no permission. You can take back standing approval in Agents.

### Upgrading from 0.4.100

Pause agents, writers, schedules and delivery. Drain outstanding work, record the Worker and bindings, and back up D1, R2 and Durable Objects. Install the new Worker on the same stores. No migration is required. Check the public article and its receipt before acting on an uncertain outcome.

### Returning to 0.4.100

Pause and drain again. Disable agent article publication before restoring the previous Worker and bindings on the same stores. Keep publication disabled until the fix is restored. The older Worker can honor unconfirmed approvals. Keep migration 369, the ledger, approvals, receipts and replay records. Never restore an older snapshot or replay approvals, jobs, notifications or provider requests.

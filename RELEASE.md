# HappyToHelp 0.4.104

Sponsored managers can page through every visible matching ticket and read just the customer message awaiting a reply, even beyond the transcript window. The list distinguishes the latest question from the start of a continuous wait. If changes disrupt a scan, restart at the first page.

A restricted saved reply stays in its draft slot until access returns or it is explicitly removed. Deferred teammate email skips an address that has changed. New project imports require a public display name. Native setup still accepts an omitted name.

### Upgrading from 0.4.103

Pause writers, consumers and delivery. Record the Worker and bindings and back up D1, R2 and Durable Objects. Keep the same stores, setup answers, issuer bindings, notice holds and cutoffs. No migration or new grant is needed. Check owner access before resuming.

### Returning to 0.4.103

Use the [compatibility build](docs/email.md#upgrade-and-undo) with the current stores. Keep the updated native modules and draft reader to prevent draft loss and stale delivery. Discard cursors. Never replay jobs, approvals or provider requests.

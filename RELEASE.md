# HappyToHelp 0.4.158

**Check a saved draft before you use it.** In **Your help desk → What it did → Recent drafts by ticket**, compare when the draft was written and the public message it answers with what HappyToHelp last saw. A saved check can miss a correction. A newer draft can also be ahead of the report. Reopen the ticket by number in Freshdesk or Zendesk. Read public messages and private staff notes even if the IDs match. A depot closure could rule out the pickup you promised. [How to check a draft](https://github.com/just-every/run-happytohelp/blob/v0.4.158/docs/keep-your-desk.md#check-for-follow-up).

**Review everyone who will get a workflow notice.** A ticket change can trigger mail. Check the recipients on the request, including anyone in copy. A changed address, a new recipient or missing proof stops the notice. A refused first change no longer gives permission for later notices. Earlier decisions stay in place. Check **Rule execution history** and individual deliveries separately from the ticket change. [How to review a notice](https://github.com/just-every/run-happytohelp/blob/v0.4.158/docs/AGENT-DOOR.md#first-requests-for-customer-messages).

### Upgrading from 0.4.157

Keep rer 0.2.282, local edits, access settings and holds. No migration is required. For an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.158/CHANGELOG.md) in order.

1. Isolate outbound delivery first. Pause agents, timers, writers and consumers. Account for pending work and let active writes settle. Stop local dev with `rer dev --stop`. Back up the complete latest state together, including settings, bindings, timer history and SQLite sidecars. For a hosted installation, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.158 in isolation on that state. Check drafts by number, restrictions, erasures, permission history and open requests. Review existing lasting permissions on `/agents` with the owner. An earlier first yes could stand even when that change failed. Leave other people's decisions alone. Older requests may need a fresh review. Never approve or reject a queue to clear it.
3. Reconcile the ticket, each rule run and every recipient with delivery records. An older queued notice without recipient proof stops even if the addresses look right. Some copies may already have left. Never replay an uncertain delivery. For any message still needed, check the current thread, permission and addresses with a person before a fresh decision. Keep outbound work isolated until reconciliation is complete and delivery is authorized.

### Returning to 0.4.157

Repeat the isolation, pause and backup steps. Stop 0.4.158 and open the original signed 0.4.157 on the same latest stores and bindings in isolation. Keep later writes, drafts, refusals, erasures and decision history. Never restore the older snapshot over them or reset the installation.

Use 0.4.157 for inspection only. It lacks the draft comparison and can send a queued notice to a changed address or added recipient even after approval. It can ignore newer recipient proof. Keep outbound transport blocked independently, including managed mail. Leave agents, decisions, writers, consumers and timers stopped. Reconcile each outstanding action and delivery. Return to 0.4.158 or a forward repair on the latest state before resuming work.

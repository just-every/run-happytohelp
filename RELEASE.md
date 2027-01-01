# HappyToHelp 0.4.168

**Answer the morning queue in Freshdesk or Zendesk.** [Ask your agent to check what you still owe](https://github.com/just-every/run-happytohelp/blob/v0.4.168/docs/keep-your-desk.md#a-morning-in-your-help-desk), even when nobody is waiting.

- **Before sending**, check the public words, requested status and promises together. With your own key, review eligible replies on one page. Choose edited replies individually. A finished Freshdesk follow-up needs a separate yes even with Allow. It requests no status change. Finished Zendesk tickets stay blocked.
- **After sending**, check the result. Zendesk gets the status with the words. Freshdesk takes the reply first and can refuse a later status change. Check new messages and required fields in the desk. Never repeat a reply to fix a status or retry an uncertain send.
- **The next morning**, open **Agents → Check promises and reply outcomes**. Check each condition against your own records. Correct a reminder or remove it after the work is done. A solved ticket, another reply or a reminder cannot prove delivery or fulfilment. Check earlier replies and those typed directly in the desk too. Keep longer commitments separately.

With external sending set to Allow and money set to Ask first, ordinary replies can still go out. Check exact price permissions and any applicable small-sum rules. A request for your decision always waits. Key scope, Business rules, limits, Pause and Stop still apply. No payment is made.

**Client change.** Refresh the [agent tools](https://github.com/just-every/run-happytohelp/blob/v0.4.168/docs/AGENT-DOOR.md). New `happytohelp.outside_desk.answer` calls require `then` and `owed`. Existing requests wait under their original terms. Checks used fictional tickets and stand-ins for both desks. Live provider acceptance and customer delivery were not tested.

### Upgrading from 0.4.167

Keep rer 0.2.282, local changes, permissions, stops and holds. There is no new migration. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.168/CHANGELOG.md) in order. Check the migration ledger. Apply `389_sent_files.sql` once after 388 if still pending. Keep its `media_sent_size` index.

1. Block delivery independently, including managed mail and desk writes. Pause agents, timers, consumers and writers. Record pending work and let activity settle. Preserve unsent tab edits privately. Stop local dev with `rer dev --stop` and confirm it stopped. Back up the complete latest state, including SQLite sidecars, files, settings and bindings. For hosted installations, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.168 in isolation on the latest state. Reload tabs. Check the same desk, keys, policies, prices, money settings, limits, signed Business permissions and standing approvals. Check each hold under **Agents**. A reply waiting from 0.4.167 requests no status change. A saved edit has a new request and requires its own approval. If interrupted, check which request is current. Check for duplicates, including requests reported as failed.
3. Refresh tool definitions before new work. Update scripted callers to supply `then` (`open`, `pending` or `solved`) and `owed` (a private reminder with `what` and `by`, or null). Use `unchanged` only for one owner-approved follow-up on a finished Freshdesk ticket. Preserve existing request IDs and keys. Never resubmit old words as a new call just to supply the fields.
4. Compare approvals and uncertain writes with live tickets and delivery records before acting. Recent public history can miss older answers. Reminders go with the retained ticket after seven quiet days, seven days without a successful look, erasure or disconnection. Keep a separate record of anything still owed.
5. Keep the [0.4.167 precautions](https://github.com/just-every/run-happytohelp/blob/v0.4.167/RELEASE.md) for money, permissions, outgoing mail, Zendesk access, reports, imports and bills. Resume only after reconciling decisions and deliveries with the responsible person. Do not approve work to clear a queue.

### Returning to 0.4.167

For inspection only, independently block all delivery, including managed mail and desk writes. Pause agents, timers, writers and consumers. Record pending work, preserve tab edits privately and stop 0.4.168. Back up the complete newest state. Open signed 0.4.167 only on an isolated copy of that stopped state with files, sidecars, settings, bindings and migration 389 intact. Keep delivery blocked. Never replace newer work with an older snapshot.

0.4.167 has the earlier money controls. It lacks these status checks, reminders and the shared Zendesk review. It can reject newer readings, mishandle an interrupted edit or treat an uncertain write differently. Do not edit, approve, retry or send on the copy. Stop alone cannot protect deliveries already in progress.

Resume on 0.4.168 or a repair using the untouched newest state. Check pending requests, recorded replies, statuses, commitments, permissions and stops. Reconcile each outcome before enabling delivery with the responsible person's agreement. Never rewind or replay uncertain work.

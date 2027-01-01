# HappyToHelp 0.4.169

**Check yesterday’s replies before you approve them.** [Ask your agent to compare them with the ticket and your records](https://github.com/just-every/run-happytohelp/blob/v0.4.169/docs/keep-your-desk.md#a-morning-in-your-help-desk) in Freshdesk or Zendesk.

- A saved draft is a private note. A proposal is waiting for a decision. A reminder comes from a recorded public reply. A returning agent with the same access can now find its own waiting words, reason, requested status and proposed promises.
- In **Agents**, check the proposal time and the customer’s terms. **Select all** skips earlier UTC days, unknown proposal times and past due dates, as well as edits and finished-ticket follow-ups. Check those replies individually. Decline an offer to repeat a refund already recorded in your shop. Keep a valid conditional return. There is no automatic check of outside records.
- Under **Check promises and reply outcomes**, a reminder due on 20 January can stay through 27 January UTC, up to 90 days from the reply. Undated reminders last 30 days. A correction never restarts the clock. Only the owner can correct or remove a reminder. Neither action changes the public reply or makes a payment.

**What stays here.** After seven quiet days, the ticket text goes. A confirmed reminder can stay with its references, access details and a fingerprint of the customer’s email for erasure. Without that match it goes too. Disconnection, erasure or seven days without a successful look can end it earlier. Keep your own record of longer work. No new authority to send or spend.

Refresh the [agent tools](https://github.com/just-every/run-happytohelp/blob/v0.4.169/docs/AGENT-DOOR.md#answer-in-the-desk-the-company-keeps). Check every page and keep explicit holds on replacements. The checks used fictional tickets and simulated desk responses.

### Upgrading from 0.4.168

Keep rer 0.2.282 and your local changes. There is no new migration. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.169/CHANGELOG.md) in order. Check the ledger and apply `389_sent_files.sql` once after 388 if missing. Keep the `media_sent_size` index.

1. Block delivery independently, including managed mail and desk writes. Pause agents, timers, consumers and writers. Let activity settle, record pending work and privately save unsent tab edits. Stop local dev with `rer dev --stop` and confirm it stopped. Back up the complete latest state, databases and sidecars, files, settings, bindings and keys together. For hosted installations, record the serving Worker and preserve D1, R2 and Durable Objects together. A portable export omits the kept desk.
2. Open 0.4.169 in isolation on the latest state. Reload tabs and fetch fresh Business approval previews. Check the account, access, rules, prices, money permissions, limits, Pause, Stop and every pending approval. Keep the original IDs and keys. Check the words, dates, conditions and amounts against current records, even with Allow. A proposal from before status choices still requests no status change.
3. Refresh tool definitions. The ordinary `happytohelp.outside_desk.list` puts pending `owner_answers` first. Follow `next_answer_offset` with `answer_offset`, including on numbered `read` for complete `waiting_answers`. A different key or consent cannot inspect or withdraw the proposal. Leave owner edits to the owner. Withdraw only your obsolete requests. Check the result and reread before making a replacement with a fresh idempotency key and `ask_owner`. A replacement without a hold could send immediately.
4. Reconcile uncertain writes with desk and delivery records. Keep the [0.4.168 precautions](https://github.com/just-every/run-happytohelp/blob/v0.4.168/RELEASE.md). Check existing reminders before and after the change. The new periods apply to retained replies from their original dates, even on open tickets. Data already erased or cleaned up cannot be recovered. Original approval history can still show proposed terms until ticket cleanup. A silent list does not establish fulfilment. Resume only after reconciling decisions and deliveries with the responsible person.

### Returning to 0.4.168

For inspection only, block all delivery independently, including managed mail and desk writes. Pause agents, timers, consumers and writers. Record pending work, preserve tab edits privately and stop 0.4.169. Back up the complete newest state. Open signed 0.4.168 only on a separate isolated copy of that stopped state, retaining 389, database sidecars, files, settings, bindings and keys. Keep timers and consumers off and all outbound traffic blocked.

0.4.168 lacks the new proposal reads and date checks. It can hide reminders after ticket cleanup and delete reminders sooner. Keep it away from the original. Do not edit, decide, retry, send or run cleanup on the copy. Stop alone cannot protect deliveries already in progress.

Stop the inspection copy. Resume on 0.4.169 or a repair using the untouched newest original. Check outstanding approvals, public replies, fulfilment, uncertain sends, permissions and stops against current records before enabling delivery with the responsible person’s agreement. Never rewind or replay.

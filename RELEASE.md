# HappyToHelp 0.4.166

**Find what you told a Freshdesk customer.** Ask your own agent by full name or email, even without a ticket number. It can show prior public replies on visible tickets updated in the last 90 days. If a name is ambiguous, give the address. Check identity and [search limits](https://github.com/just-every/run-happytohelp/blob/v0.4.166/docs/AGENT-DOOR.md#find-earlier-freshdesk-replies) before relying on an answer.

**Review the waiting replies together.** Codex and Claude Code can give you [one review link](https://github.com/just-every/run-happytohelp/blob/v0.4.166/docs/keep-your-desk.md#review-freshdesk-replies-together). Individual links and other clients' approval steps remain available.

- Nothing starts selected. Select all the displayed unedited Freshdesk replies from your own key, then untick exceptions. Local mail has its own button. Check recipients, words and count before pressing **Send**. No later request joins the selection.
- **Save for review** sends nothing. It rejects the original first. An interruption can leave only the rejection. Keep a private copy and check **Agents** before asking again. A correction needs its own tick.
- Each approval applies once and can succeed or fail independently. Check Freshdesk and delivery records before acting again. Stop cannot recall a write already admitted.

Without a Business there is no lasting approval by kind. Under **Agents**, allowing ordinary external answers can also allow other external messages. Answers marked `ask_owner` still wait. No policy, grant or permission changed. Tests used fictional tickets and a stand-in desk. No live delivery was tested.

### Upgrading from 0.4.165

Keep rer 0.2.282, local changes, permissions and holds. There is no new migration. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.166/CHANGELOG.md) in order. Check the migration ledger. Apply `389_sent_files.sql` once after 388 if still pending. Keep its `media_sent_size` index.

1. Block outbound delivery independently, including managed mail and desk writes. Pause agents, timers, consumers and writers. Record pending work and let activity settle. Preserve unsent tab edits privately. Stop local dev with `rer dev --stop` and confirm it stopped. Back up the complete latest state together, including SQLite sidecars, files, settings and bindings. For hosted installations, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.166 in isolation on the latest state. Reload old tabs. Under **Agents**, check that your saved answers, your keys, every stop and every waiting request are as you left them. Check that the same desk is connected. Open the review page for eligible Freshdesk replies. Compare old and revised requests with the latest ticket and leave each waiting until its owner has reviewed it.
3. Look under **Agents** for replies your agent reported as failed. They may be waiting there, some of them twice under different words. Check the ticket and delivery record before deciding whether any copy should go. Decline duplicates.
4. Keep the [0.4.161 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.161/RELEASE.md) in force. When outgoing email is off, answer in the original mailbox with **Copy reply** and check that thread first. Earlier **Send** entries can stand for mail that never left. Ask Zendesk before you connect to it. The [0.4.160 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.160/RELEASE.md) about response rates, merged waits, imported tickets and repeated bills also stay.
5. Reconcile pending actions and deliveries with the responsible person. Never repeat an uncertain send or approve work to clear a queue. Resume only with their agreement.

### Returning to 0.4.165

For inspection only, independently block all delivery, including managed mail and desk writes. Pause agents, timers, consumers and writers. Record pending work, preserve unsaved edits privately and stop 0.4.166. Back up the complete latest state. Open signed 0.4.165 only on a stopped, isolated copy of that state with files, sidecars, settings and bindings. Keep delivery blocked and migration 389 in place. Never overwrite newer work with an older snapshot.

On 0.4.165, choose Freshdesk replies individually. The new customer lookup, shared link for Codex and standalone delegation guidance go away. Decisions and keys persist. Rejections stand and corrections still need approval. Do not rely on Stop alone to block delivery. See the [0.4.165 precautions](https://github.com/just-every/run-happytohelp/blob/v0.4.165/RELEASE.md) for the earlier Stop risk before going back further. Return to 0.4.166 or a repair on the newest state. Reconcile each decision and delivery before resuming. Never replay an uncertain send.

# HappyToHelp 0.4.165

**Read and correct Freshdesk replies on one page.** Open **Agents** or follow the review link. See who asked, the question, private cautions and the proposed public answer together. [How to review replies](https://github.com/just-every/run-happytohelp/blob/v0.4.165/docs/keep-your-desk.md#review-freshdesk-replies-together).

- Choose each Freshdesk reply separately, then confirm the ones you chose together. **Tick all** applies only to local mail. Unchosen replies wait. Declining sends nothing.
- **Save for review** rejects the original. The correction needs its own approval. If saving stops between those steps, you may find only the rejection. Keep your changes privately and check **Agents** before asking again.
- Approval happens one request at a time. Some may finish while others fail. Check each result and the ticket in Freshdesk. A posted reply alone cannot confirm email delivery.

This covers eligible one-use requests from your own **Look, work and ask** key. Claude Code can return a shared link without opening a prompt for every reply. Other clients keep their approval steps. Existing keys, policy and permissions stay the same.

HappyToHelp now checks Stop again when recording a personal key's Freshdesk answer for sending. Stop cannot recall work already admitted. In local tests, a preloaded approval on 0.4.164 wrote once when only the stored Stop flag was set. With a signed Business Stop, both versions blocked the approvals we tried. We used fictional tickets and a stand-in desk. No live delivery was tested.

### Upgrading from 0.4.164

Keep rer 0.2.282, local changes, permissions and holds. There is no new migration. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.165/CHANGELOG.md) in order. Check the migration ledger. Apply `389_sent_files.sql` once after 388 if still pending. Keep its `media_sent_size` index.

1. Block outbound delivery independently, including managed mail. Pause agents, timers, consumers and writers. Record pending work and let activity settle. Preserve unsent tab edits privately. Stop local dev with `rer dev --stop` and confirm it stopped. Back up the complete latest state together, including SQLite sidecars, files, settings and bindings. For hosted installations, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.165 in isolation on the latest state. Reload old tabs. Under **Agents**, check that your saved answers, your keys, every stop and every waiting request are as you left them. Check that the same desk is connected. Open the review page for eligible Freshdesk replies. Compare old and revised requests with the latest ticket and leave each waiting until its owner has reviewed it.
3. Look under **Agents** for replies your agent reported as failed. They may be waiting there, some of them twice under different words. Check the ticket and delivery record before deciding whether any copy should go. Decline duplicates.
4. Keep the [0.4.161 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.161/RELEASE.md) in force. When outgoing email is off, answer in the original mailbox with **Copy reply** and check that thread first. Earlier **Send** entries can stand for mail that never left. Ask Zendesk before you connect to it. The [0.4.160 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.160/RELEASE.md) about response rates, merged waits, imported tickets and repeated bills also stay.
5. Reconcile pending actions and deliveries with the responsible person. Never repeat an uncertain send or approve work to clear a queue. Resume only with their agreement.

### Returning to 0.4.164

For inspection only, block all outbound delivery independently, including managed mail and desk writes. Pause agents, timers, consumers and writers. Record pending work, preserve unsaved edits privately and stop 0.4.165. Back up the complete newest state. Open signed 0.4.164 only on a stopped, isolated copy of that state with its files, sidecars, settings and bindings. Keep delivery blocked and migration 389 in place. Never overwrite newer work with an older snapshot.

**The old approval screens and Stop risk return.** Freshdesk replies leave the combined page. Check individual requests under **Agents**. A saved rejection stays rejected and any replacement is a separate request. Keys, permissions and pending approvals persist. A preloaded personal approval can still write on 0.4.164 with the Stop flag alone. Do not rely on that flag to block delivery.

Check the [0.4.164 precautions](https://github.com/just-every/run-happytohelp/blob/v0.4.164/RELEASE.md) before going back further. Return to 0.4.165 or a repair on the newest state. Reconcile each decision and delivery with the responsible person before resuming. Never replay an uncertain send.

# HappyToHelp 0.4.161

**On a Mac with outgoing mail off, answer in the original mailbox.** If HappyToHelp follows that mailbox, the reply box now shows the mailbox, subject and **Copy reply**. Before answering, open the original thread and check for new messages and replies from teammates. Copying does not check for changes.

**Copy reply** puts the exact edited text on the system clipboard. Remove article cards first. If copying is blocked, select and copy the text yourself. Paste into the original thread only if a reply is still needed. Check the recipients, attach files separately and send there. Edits stay in this tab only. A fresh session can show the original private draft. [How to reply](https://github.com/just-every/run-happytohelp/blob/v0.4.161/docs/keep-your-desk.md#reply-in-the-original-mailbox-on-your-mac).

**Check earlier replies.** With sending off, **Send** could record a reply and clear a private draft without delivering mail. Copying now sends nothing, records no answer and leaves the private draft intact. An older tab trying to send or send and close gets a refusal. This update neither repairs earlier entries nor recovers cleared drafts. Never infer delivery from a ticket or automatically replay a reply. Check the original thread, sent mail and any delivery records with your team.

**Moving Zendesk history?** [Upload JSON files without connecting](https://github.com/just-every/run-happytohelp/blob/v0.4.161/docs/moving-in.md#upload-zendesk-files). Check omissions, especially grouped tickets. Ask Zendesk before creating an OAuth client or connecting. Even a preview with the return script contacts Zendesk. Stop if permission is unclear.

### Upgrading from 0.4.160

Keep rer 0.2.282, local changes, permissions and holds. There is no new migration. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.161/CHANGELOG.md) in order. Check the migration ledger. Apply `389_sent_files.sql` once after 388 if still pending. Keep its `media_sent_size` index.

1. Block outbound delivery independently, including managed mail. Pause agents, timers, consumers and writers. Record pending work and let activity settle. Preserve unsent tab edits privately. Stop local dev with `rer dev --stop` and confirm it stopped. Back up the complete latest state together, including SQLite sidecars, files, settings and bindings. For hosted installations, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.161 in isolation on the latest state. Reload old tabs. Check that a followed mailbox ticket with local sending off offers **Copy reply** and retains its private draft. Check earlier answers in the original mailbox. Leave uncertain outcomes unresolved.
3. Keep the [0.4.160 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.160/RELEASE.md) in force. Past response rates can fall while old CSVs stay unchanged. Check merged waits and who a reply reaches. Compare imported tickets with the Inbox. An earlier file warning cannot prevent a duplicate bill or a bill sent to the wrong person.
4. Reconcile pending actions and deliveries with the responsible person. Never repeat an uncertain send or approve work to clear a queue. Resume only with their agreement.

### Returning to 0.4.160

Repeat the isolation, pause and backup steps. Stop 0.4.161. For inspection only, open signed 0.4.160 on a stopped, isolated copy of the latest stores and bindings. Keep delivery blocked and agents, timers, consumers and writers stopped. Leave migration 389 in place. Never restore an older snapshot over later work.

**Do not use Send there.** The risk of a false reply and a lost draft returns. Go forward to 0.4.161 or a repair on the latest state and reconcile outstanding replies before resuming.

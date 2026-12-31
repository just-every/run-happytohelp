# HappyToHelp 0.4.161

**When outgoing email is off, reply in the original mailbox.** On a Mac or a hosted copy, a ticket from a mailbox HappyToHelp follows now shows the mailbox, subject and **Copy reply** instead of **Send**. This includes missing email setup, owner-only mail and a workspace with email turned off even when a provider is configured.

**Check the original thread first.** Look for new messages and replies from teammates. If an answer is still needed, remove article cards and choose **Copy reply**. It puts the exact edited text on the system clipboard. Copy manually if blocked. Paste in the original thread, check recipients and attach files separately. Keep this tab open. Edits stay in this tab only and a fresh session can show the saved original. [How to reply](https://github.com/just-every/run-happytohelp/blob/v0.4.161/docs/keep-your-desk.md#reply-in-the-original-mailbox-when-sending-is-off).

Copying does not check the mailbox, send anything or record an answer. The customer stays on the waiting list and the saved private draft stays intact. An older tab trying to send or send and close gets a refusal.

**Check earlier replies.** With sending off, **Send** could end a wait and clear a draft without delivering mail. This update cannot repair earlier entries or recover lost drafts. Never infer delivery from a ticket or automatically replay a reply. Check the original thread, sent mail and delivery records with your team.

**Moving Zendesk history?** [Upload JSON files without connecting](https://github.com/just-every/run-happytohelp/blob/v0.4.161/docs/moving-in.md#upload-zendesk-files). Check omissions, especially grouped tickets. Ask Zendesk before creating an OAuth client or connecting. Even a preview with the return script contacts Zendesk. Stop if permission is unclear.

### Upgrading from 0.4.160

Keep rer 0.2.282, local changes, permissions and holds. There is no new migration. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.161/CHANGELOG.md) in order. Check the migration ledger. Apply `389_sent_files.sql` once after 388 if still pending. Keep its `media_sent_size` index.

1. Block outbound delivery independently, including managed mail. Pause agents, timers, consumers and writers. Record pending work and let activity settle. Preserve unsent tab edits privately. Stop local dev with `rer dev --stop` and confirm it stopped. Back up the complete latest state together, including SQLite sidecars, files, settings and bindings. For hosted installations, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.161 in isolation on the latest state. Reload old tabs. Check that a followed mailbox ticket with outgoing email off offers **Copy reply**, keeps the customer listed as waiting and retains its saved private draft. Check earlier answers in the original mailbox. Leave uncertain outcomes unresolved.
3. Keep the [0.4.160 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.160/RELEASE.md) in force. Past response rates can fall while old CSVs stay unchanged. Check merged waits and who a reply reaches. Compare imported tickets with the Inbox. An earlier file warning cannot prevent a duplicate bill or a bill sent to the wrong person.
4. Reconcile pending actions and deliveries with the responsible person. Never repeat an uncertain send or approve work to clear a queue. Resume only with their agreement.

### Returning to 0.4.160

Repeat the isolation, pause and backup steps. Stop 0.4.161. For inspection only, open signed 0.4.160 on a stopped, isolated copy of the latest stores and bindings. Keep delivery blocked and agents, timers, consumers and writers stopped. Leave migration 389 in place. Never restore an older snapshot over later work.

**Do not use Send there.** The risk of a false reply and a lost draft returns. Go forward to 0.4.161 or a repair on the latest state and reconcile outstanding replies before resuming.

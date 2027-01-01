# HappyToHelp 0.4.164

**An empty inbox can still mean six people are waiting in Freshdesk.** When you keep Freshdesk or Zendesk alongside HappyToHelp, your agent now sees the desk's name and where to look for those customers. In 0.4.163 the agent had to know to look there separately. [How to check both queues](https://github.com/just-every/run-happytohelp/blob/v0.4.164/docs/AGENT-DOOR.md#walk-the-waiting-queue).

**For the agent**
- Read `happytohelp.integrations.read` or the first page of an unfiltered `happytohelp.conversations.list`. If you see `outside_desk`, call `happytohelp.outside_desk.list` and check its coverage before reporting who waits. A text or email search can omit this reminder.
- `saved_waits` counts tickets at the last checks. It can be out of date. A failed check or a stopped connection can leave the old number in place. Until the first check finishes the number is unknown (`null`).
- If you lack access to that desk, say so. You see the desk name without a count. This also applies to teammates limited to certain tickets. Connected applications using workspace keys get no reminder.

**Your help desk** now explains all three keys. **Look only** reads tickets. **Look and work** can also leave private notes. Of these keys, only **Look, work and ask** can ask to send a customer reply. Existing permissions stay the same. Review your answers under **Agents** and choose **Save policy** for them to count. Until you save a policy a key lists no tools.

With **Ask first**, each reply still waits for your yes. Open the link in HappyToHelp and read the exact words before you approve or decline. Closing a client's prompt leaves the request waiting. Check the ticket and the provider's delivery record before relying on a reply.

**What we tried.** On local copies with six invented tickets and a stand-in Freshdesk, both versions listed all six when asked directly. Only 0.4.164 pointed to them from both first reads. We used the tools directly. We did not test a chat model, a hosted installation, a live desk, email delivery or this discovery path with Zendesk.

### Upgrading from 0.4.163

Keep rer 0.2.282, local changes, permissions and holds. There is no new migration. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.164/CHANGELOG.md) in order. Check the migration ledger. Apply `389_sent_files.sql` once after 388 if still pending. Keep its `media_sent_size` index.

1. Block outbound delivery independently, including managed mail. Pause agents, timers, consumers and writers. Record pending work and let activity settle. Preserve unsent tab edits privately. Stop local dev with `rer dev --stop` and confirm it stopped. Back up the complete latest state together, including SQLite sidecars, files, settings and bindings. For hosted installations, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.164 in isolation on the latest state. Reload old tabs. Under **Agents**, check that your saved answers, your keys, every stop and every waiting request are as you left them. Check that the same desk is connected. Leave every request waiting until its owner has reviewed it.
3. Look under **Agents** for replies your agent reported as failed. They may be waiting there, some of them twice under different words. Check the ticket and delivery record before deciding whether any copy should go. Decline duplicates.
4. Keep the [0.4.161 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.161/RELEASE.md) in force. When outgoing email is off, answer in the original mailbox with **Copy reply** and check that thread first. Earlier **Send** entries can stand for mail that never left. Ask Zendesk before you connect to it. The [0.4.160 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.160/RELEASE.md) about response rates, merged waits, imported tickets and repeated bills also stay.
5. Reconcile pending actions and deliveries with the responsible person. Never repeat an uncertain send or approve work to clear a queue. Resume only with their agreement.

### Returning to 0.4.163

Repeat the isolation, pause and backup steps and stop 0.4.164. For inspection only, open signed 0.4.163 on a stopped, isolated copy of the latest stores and bindings. Keep delivery blocked and agents, timers, consumers and writers stopped. Leave migration 389 in place. Never restore an older snapshot over later work.

**The reminder and corrected key instructions disappear.** Check Freshdesk or Zendesk separately with `happytohelp.outside_desk.list`. An empty HappyToHelp queue alone cannot tell you who waits. The older settings text understates what a **Look, work and ask** key can do.

**Keys, saved answers, stops and waiting approvals stay.** Approval links still work. A yes can still send the reply, and a saved policy can allow replies without asking. Stop unwanted keys under **Agents → Your own agent** and decline unwanted requests. Check the [0.4.163 precautions](https://github.com/just-every/run-happytohelp/blob/v0.4.163/RELEASE.md) before going back further. Return to 0.4.164 or a repair on the latest state and reconcile waiting work and deliveries before resuming.

# HappyToHelp 0.4.162

**Your own agent can now ask to answer your customers, with or without a Business.** Under **Agents → Your own agent**, choose **Look, work and ask** when you make a key. The agent can then write replies to customers in HappyToHelp and in a help desk you connected. **Look only** stays preselected. [How the three choices differ](https://github.com/just-every/run-happytohelp/blob/v0.4.162/docs/AGENT-DOOR.md#let-your-own-agent-in-with-a-key).

**Save your answers once.** On a new copy the answers under **Agents** are filled in, but they count only after you open the page, review them and choose **Save policy**. Until then a key lists no tools. The key page now says so and links there.

**Each customer reply waits for your yes** under the filled-in answers. The agent gives you a link to the request, where you read the exact words. **Approve** sends them once. **Decline** sends nothing. Only a rule you save yourself for sending outside the company can let ordinary replies go without asking. The limits of a linked Business still apply.

**Keys you already made keep the powers they had.** A **Look only** or **Look and work** key cannot send a reply, whatever your rules say. To give an agent more, make a new key and stop the old one. A key now lists only the tools it opens, so an older key can show a shorter list than before. Those extra tools always refused it.

**Your agent's own program may ask you as well.** Claude Code, Codex or another client can ask before it calls HappyToHelp, or refuse when nobody is there to answer. That is a setting of the client. It does not replace the key or your answers here.

**For an agent**
- A call outside the key's access still answers 403, and now names the key that opens it, or says where that work is done instead.
- `happytohelp.integrations.read` says whether replies wait, are blocked or go out, and that chat works on a local copy that receives no email.

**Known limits**
- This was tried with chat replies and invented customers on a local copy. No email was sent and no real help desk was contacted. After a yes, check the ticket and your provider's delivery record before you rely on a reply.
- An automatic check for erased customer data failed once before this release. In a local copy of that check, its four-digit sample number matched part of a timestamp, and no customer text was left. The cause of the original failure was not established. The check now uses longer sample numbers. The erasure code did not change.

### Upgrading from 0.4.161

Keep rer 0.2.282, local changes, permissions and holds. There is no new migration. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.162/CHANGELOG.md) in order. Check the migration ledger. Apply `389_sent_files.sql` once after 388 if still pending. Keep its `media_sent_size` index.

1. Block outbound delivery independently, including managed mail. Pause agents, timers, consumers and writers. Record pending work and let activity settle. Preserve unsent tab edits privately. Stop local dev with `rer dev --stop` and confirm it stopped. Back up the complete latest state together, including SQLite sidecars, files, settings and bindings. For hosted installations, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.162 in isolation on the latest state. Reload old tabs. Under **Agents**, check that your saved answers, your existing keys and every stop are as you left them. If no answers are saved, review them and choose **Save policy**. Have agents read `tools/list` again.
3. Make a **Look, work and ask** key only if you want an agent to write to customers. Read **What this opens** first. Try it with a test chat of your own before a customer's.
4. Keep the [0.4.161 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.161/RELEASE.md) in force. When outgoing email is off, answer in the original mailbox with **Copy reply** and check that thread first. Earlier **Send** entries can stand for mail that never left. Ask Zendesk before you connect to it. The [0.4.160 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.160/RELEASE.md) about response rates, merged waits, imported tickets and repeated bills also stay.
5. Reconcile pending actions and deliveries with the responsible person. Never repeat an uncertain send or approve work to clear a queue. Resume only with their agreement.

### Returning to 0.4.161

First stop every **Look, work and ask** key you do not want to work again, on **Agents → Your own agent**. Then repeat the isolation, pause and backup steps and stop 0.4.162. For inspection only, open signed 0.4.161 on a stopped, isolated copy of the latest stores and bindings. Keep delivery blocked and agents, timers, consumers and writers stopped. Leave migration 389 in place. Never restore an older snapshot over later work.

**Going back does not undo keys or answers.** Your saved answers stay in force, including a rule that lets messages go without asking. **Look only** and **Look and work** keys go on working. Check both on **Agents**.

**What 0.4.161 does with a Look, work and ask key.** It refuses the key and lists it under **Ended keys**. A reply that was waiting is refused even if you choose **Approve**, and is not sent. The key is not stopped by this: on 0.4.162 it works again until its end date. **Stop**, also under **Ended keys**, ends it for good. There is one exception. Where your Business [may ask, and not enter](https://github.com/just-every/run-happytohelp/blob/v0.4.162/docs/AGENT-DOOR.md#let-your-business-ask-and-not-enter), 0.4.161 accepts these keys, including one that 0.4.162 shows as ended because that choice changed. Stop such keys first.

The old faults return: a new key shows no tools until the answers are saved and the page does not say so clearly, and without a Business no new key can ask to reply. Go forward to 0.4.162 or a repair on the latest state and reconcile waiting replies before resuming.

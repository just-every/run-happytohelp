# HappyToHelp 0.4.163

**When a reply waits for your yes, your agent now gets the link.** Before, Claude Code was told only that the call had failed ("still required input after 10 rounds"). The reply was saved and nothing was sent, but the agent could not tell you where to answer, and it tried again. Now one call is enough. The agent reads that the reply waits, and where you approve or decline it. [What the agent is told](https://github.com/just-every/run-happytohelp/blob/v0.4.163/docs/AGENT-DOOR.md#first-requests-for-customer-messages).

**You still press.** Nothing goes to a customer before your yes. Open the link, read the exact words and choose **Approve** or **Decline**. **Approve** sends them once. After **Decline** nothing is sent, and the agent is told you said no. If the agent repeats the same call, before or after your answer, that makes no second request and sends nothing twice.

**Claude Code can still ask you to open the link itself.** In an open window it shows the address once. Before, the question came back until you had answered in HappyToHelp, and you could not talk to the agent. Now you can continue, decline the question or press Esc: the reply keeps waiting, the agent reads the link and goes on. **Decline** in that window only closes the question. To decline the reply, use **Decline** in HappyToHelp.

**For an agent or a client you wrote**
- On MCP `2026-07-28` the first answer to a call that waits is unchanged: `input_required`, with the link for a client that opens links.
- New: the same call repeated with its `requestState` while it still waits answers `approval_required` with the link. Before, it answered `input_required` every time.
- Older protocol versions answer as before.

**Also in this release:** `ws` 8.23.4, `js-yaml` 4.3.3 and `ua-parser-js` 1.0.42, which clear published security advisories.

**Known limits**
- This was tried with Claude Code 2.1.354, chat replies and invented customers on a local copy. Codex was not tried. No email was sent and no real help desk was contacted. After a yes, check the ticket and your provider's delivery record before you rely on a reply.
- Your agent's own program may also ask you before it calls HappyToHelp, or refuse when nobody is there to answer. That is a setting of the client.
- The answers under **Agents** count only after you choose **Save policy**. Until then a key lists no tools. Only a **Look, work and ask** key can ask to send a reply.

### Upgrading from 0.4.162

Keep rer 0.2.282, local changes, permissions and holds. There is no new migration. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.163/CHANGELOG.md) in order. Check the migration ledger. Apply `389_sent_files.sql` once after 388 if still pending. Keep its `media_sent_size` index.

1. Block outbound delivery independently, including managed mail. Pause agents, timers, consumers and writers. Record pending work and let activity settle. Preserve unsent tab edits privately. Stop local dev with `rer dev --stop` and confirm it stopped. Back up the complete latest state together, including SQLite sidecars, files, settings and bindings. For hosted installations, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.163 in isolation on the latest state. Reload old tabs. Under **Agents**, check that your saved answers, your keys, every stop and every waiting request are as you left them. Keys and requests that wait go on working.
3. Look under **Agents** for replies your agent reported as failed. They may be waiting there, some of them twice under different words. Approve one and decline the rest.
4. Keep the [0.4.161 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.161/RELEASE.md) in force. When outgoing email is off, answer in the original mailbox with **Copy reply** and check that thread first. Earlier **Send** entries can stand for mail that never left. Ask Zendesk before you connect to it. The [0.4.160 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.160/RELEASE.md) about response rates, merged waits, imported tickets and repeated bills also stay.
5. Reconcile pending actions and deliveries with the responsible person. Never repeat an uncertain send or approve work to clear a queue. Resume only with their agreement.

### Returning to 0.4.162

Repeat the isolation, pause and backup steps and stop 0.4.163. For inspection only, open signed 0.4.162 on a stopped, isolated copy of the latest stores and bindings. Keep delivery blocked and agents, timers, consumers and writers stopped. Leave migration 389 in place. Never restore an older snapshot over later work.

**The old error returns.** Claude Code again reports a failed call when a reply waits, without the link. The reply is still saved and still waits under **Agents**. Look there before you let an agent try again. The older `ws`, `js-yaml` and `ua-parser-js` return as well.

**Going back does not undo keys, answers or requests.** Your saved answers stay in force, including a rule that lets messages go without asking. Keys go on working, and a request that waits can still be approved and then sends. Stop keys you do not want on **Agents → Your own agent**, and decline requests you do not want.

Before you go back further, read [what 0.4.161 does with a Look, work and ask key](https://github.com/just-every/run-happytohelp/blob/v0.4.162/RELEASE.md#returning-to-04161) and stop such keys first. Go forward to 0.4.163 or a repair on the latest state and reconcile waiting replies before resuming.

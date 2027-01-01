# HappyToHelp 0.4.167

**Choose who answers about money.** Open [Replies about money](https://github.com/just-every/run-happytohelp/blob/v0.4.167/docs/AGENT-DOOR.md#replies-about-money) under **Agents → Agent policy**. It starts at **Ask first**, even if you already allow external sending. Upgrading sends nothing extra.

- **Allow** lets your agent quote a new price, promise a refund or refuse a discount in a direct reply to the customer who wrote. It can reach the customer before you read it, here or on a connected Freshdesk or Zendesk ticket. Anyone with ticket access can read it. Check the desk's notifications.
- Sending needs separate permission. A linked Business still controls sending. Key scope, stricter rules, limits, Pause, Stop and explicit requests for your answer still apply. This choice allows no payments, first contacts, extra recipients, files or scheduled replies.
- Save **Ask first** to turn it off. Check separate price and small-sum rules too. You cannot recall an admitted send. Check the ticket and delivery record before acting on a waiting or interrupted reply.

**Allow a price without allowing a promise.** Save a complete public price reply or select a trusted price rule from the connected desk. An administrator may have added it. The agent must quote it exactly and cite a selected rule. A matching number on another product gives no permission. New requests show the amount as written, such as $36. Old approval summaries and existing currency comparisons stay as they were.

Agents should declare decisions honestly and use `ask_owner` for anything your rules and records leave open. When offering eligible Freshdesk drafts, your own agent can explain how to [review them together](https://github.com/just-every/run-happytohelp/blob/v0.4.167/docs/keep-your-desk.md#review-freshdesk-replies-together). Tests used fictional tickets and stand-ins for mail and both desks.

### Upgrading from 0.4.166

Keep rer 0.2.282, local changes, permissions and holds. There is no new migration. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.167/CHANGELOG.md) in order. Check the migration ledger. Apply `389_sent_files.sql` once after 388 if still pending. Keep its `media_sent_size` index.

1. Block outbound delivery independently, including managed mail and desk writes. Pause agents, timers, consumers and writers. Record pending work and let activity settle. Preserve unsent tab edits privately. Stop local dev with `rer dev --stop` and confirm it stopped. Back up the complete latest state together, including SQLite sidecars, files, settings and bindings. For hosted installations, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.167 in isolation on the latest state. Reload old tabs. Confirm **Replies about money** is **Ask first** and no price has been selected. Check sending separately, including signed Business rules, limits and standing approvals. Under **Agents**, check that your saved answers, your keys, every stop and every waiting request are as you left them. Check that the same desk is connected. Open the review page for eligible Freshdesk replies. Compare old and revised requests with the latest ticket and leave each waiting until its owner has reviewed it. A change to the ticket, recipients, rules or permissions may require a fresh read.
3. Look under **Agents** for replies your agent reported as failed. They may be waiting there, some of them twice under different words. Check the ticket and delivery record before deciding whether any copy should go. Decline duplicates.
4. Keep the [0.4.161 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.161/RELEASE.md) in force. When outgoing email is off, answer in the original mailbox with **Copy reply** and check that thread first. Earlier **Send** entries can stand for mail that never left. Ask Zendesk before you connect to it. The [0.4.160 cautions](https://github.com/just-every/run-happytohelp/blob/v0.4.160/RELEASE.md) about response rates, merged waits, imported tickets and repeated bills also stay.
5. Reconcile pending actions and deliveries with the responsible person. Never repeat an uncertain send or approve work to clear a queue. Resume only with their agreement.

Keep the [0.4.166 review precautions](https://github.com/just-every/run-happytohelp/blob/v0.4.166/RELEASE.md). Nothing starts selected. Check recipients, text and count before sending. An interrupted edit can leave only a rejection. A correction needs its own tick. Check each outcome separately.

### Returning to 0.4.166

For inspection only, independently block all delivery, including managed mail and desk writes. Pause agents, timers, consumers and writers. Record pending work, preserve unsaved edits privately and stop 0.4.167. Back up the complete latest state. Open signed 0.4.166 only on a stopped, isolated copy of that state with files, sidecars, settings and bindings. Keep delivery blocked and migration 389 in place. Never overwrite newer work with an older snapshot.

0.4.166 has no reply choice or selected prices. It uses its older money rules for new calls and can interpret a saved exception as an older allowance without checking revocation. It may reject a newer ticket revision. Never approve, retry or send on this copy. Do not rely on Stop alone. See the [0.4.165 precautions](https://github.com/just-every/run-happytohelp/blob/v0.4.165/RELEASE.md) before going back further.

Return to 0.4.167 or a repair on the newest state. Check saved choices, policy, keys, holds and stops. Reconcile each decision and delivery with the responsible person before resuming. Never replay an uncertain send.

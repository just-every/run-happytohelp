# Changelog

What changed in each HappyToHelp release, newest first.

Versions follow [Semantic Versioning](https://semver.org/). Before 1.0.0, a
minor version (for example 0.2 to 0.3) may include breaking changes, so when you
upgrade, read the notes for every version between yours and the new one. For
updating and backing up an installation, see
[Updates and recovery](docs/INDEPENDENT-RELEASE.md).

## 0.4.169 — 2027-01-01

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

## 0.4.168 — 2027-01-01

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

## 0.4.167 — 2027-01-01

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

## 0.4.166 — 2027-01-01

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

## 0.4.165 — 2027-01-01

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

## 0.4.164 — 2027-01-01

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

## 0.4.163 — 2027-01-01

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

## 0.4.162 — 2027-01-01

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

## 0.4.161 — 2026-12-31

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

## 0.4.160 — 2026-12-30

**Your response figures can fall after this update.** Solving or closing a ticket used to count as meeting its response target even when nobody had answered the customer. Now only a public answer in time meets it. The team report, its CSV, the scheduled CSV and the ticket itself show such tickets as **Ended without an answer**: not met, not breached, and outside the rate. A target that was already late stays breached. A private note is not an answer. Closing still ends the wait, and a new customer message still opens a new one with the same deadlines as before. Resolution targets still end on Solved. [How targets are counted](https://github.com/just-every/run-happytohelp/blob/v0.4.160/docs/workflows.md#sla-policies-and-alerts).

**Tickets you closed before the update are corrected too**, each time a figure is read, from the saved history of their answers. No stored record is changed. CSV files that were already downloaded or mailed keep the old figures, so do not compare them with new ones.

**Merging no longer hides a customer who still waits.** A question on a merged ticket now waits on the ticket you keep. Its Inbox row says **Merged question waits**, **Merges and partner threads** in the Ticket panel says since when, the response target counts from the question, and the agent's waiting list keeps the ticket. Your next public reply there ends the wait, and undoing the merge gives the question back. If the merged ticket belongs to a different customer, a reply on the kept ticket does not reach them: the page says so. Merges made before this version are covered as well: the waiting mark at once, the response target when the ticket is next opened or changed. A merged ticket is still left out of the team report. [Merging](https://github.com/just-every/run-happytohelp/blob/v0.4.160/docs/macros-and-teamwork.md#merge-duplicates-and-work-with-partners).

**For an owner who moves from another desk**
- **Inbox check** says when the newest message in the uploaded Zendesk file was written, with the time zone. Later tickets and replies are not in the file. A review from before 0.4.160 says so only after **Review again**.
- A finished import is no longer headed **Complete** when some of its tickets are not in your Inbox. It says, for example, **0 of 9 tickets in your Inbox**. The short list **Your imports** still shows the state of the import alone.
- **Check in Inbox** now finds eight-digit Zendesk numbers. The search takes the original number with or without `#`.
- In **Reports → Before you switch on**, an outside answer dated before the customer's message is shown as an earlier answer and counts as unknown.
- The page of an approved request says what became of its email, also when nobody knows whether it left. While agents are paused the page has no Approve, and a yes given during a pause is not used up.

**For an agent**
- `happytohelp.files.add` names earlier emails that carried exactly the same file: to whom, when, on which ticket and what the email provider said. Mail on tickets the agent may not read is only mentioned. Nothing is refused. [Files](https://github.com/just-every/run-happytohelp/blob/v0.4.160/docs/AGENT-DOOR.md).
- `happytohelp.conversations.list` with `needs_reply` names up to 20 tickets in `older_waiting`, longest wait first, each with its `id` here and its number in the other desk. `more` counts the rest. Only tickets this agent may read are named or counted.
- `merged_waiting` on a row of `happytohelp.conversations.list` names the merged ticket, its first unanswered message and the time, and says whether a reply on this ticket reaches that customer. `needs_reply_message_id` can be null on such a row.
- When `happytohelp.conversations.draft` refuses an outdated draft, the answer now says how to keep both corrections: put your change into the latest draft text and save the combined text. Before, passing the new `draft_id` with the old text could remove a colleague's correction.
- `happytohelp.switch_on.read` marks an outside answer from before the message with `before_message`.

**Known limits**
- The response target of a merged question uses the policy of the ticket you keep. A question from a different customer gets no target there, only the waiting mark, and so does a question on a kept ticket that is Solved or Closed.
- Under a lasting yes, the same bill in other words, or a bill meant for another customer, is still sent. The agent is now told about the earlier email, but nothing stops it.
- The file comparison is by content. A bill saved again as a new PDF counts as another file.
- A displayed short reference such as `#MI_35D87` can return no search results. Use the original ticket number.

### Upgrading from 0.4.159

Keep rer 0.2.282, local edits, permissions and holds. Migration `389_sent_files.sql` is required. For an older installation, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.160/CHANGELOG.md) and apply their migrations once, in order.

1. Pause agents, timers, consumers and writers, and let active writes and mail settle. Record pending work. Stop local dev with `rer dev --stop`. Back up the complete latest state together, including SQLite sidecars, settings, bindings and files. For a hosted installation, record the serving Worker and back up D1, R2 and Durable Objects together.
2. Apply `389_sent_files.sql` once after 388 on the same stores. It adds one index, `media_sent_size`, and changes no record. If your installer applies migrations, check its ledger.
3. Start 0.4.160 on the same stores. Open **Reports → Team report** and one ticket that was solved without an answer: it reads **Ended without an answer**. Tell whoever follows your response figures that they can be lower from now on, also for past dates.
4. Check the Inbox for **Merged question waits**: earlier merges can bring back customers who were never answered.
5. If a script reads the team report, its CSV or a ticket's deadlines, it finds the new figure `ended_without_answer`, and `answered` and `outcome` on each deadline. The old fields keep their names.
6. Refresh `tools/list`. Check uncertain deliveries with the provider, and do not repeat them. Approve nothing just to clear a queue. Resume when the responsible person agrees.

### Returning to 0.4.159

Pause, settle and back up as above, then stop 0.4.160. For inspection only, open the signed 0.4.159 code on a stopped, isolated copy of the latest stores and bindings, with delivery blocked. Never put an old backup over later work. The index can stay, and 0.4.159 ignores it. It counts closed tickets as met again, hides merged questions that still wait, can use up a yes given during a pause and does not name earlier emails. Go forward again to 0.4.160 or a repair on the latest state before you resume work.

## 0.4.159 — 2026-12-29

**Review a corrected Zendesk file again.** In **Settings → Move in existing support history**, uploading identical bytes opens the saved review. A completed plan could look successful even after an earlier Undo removed the tickets. Nothing comes back automatically. The original reviewer with import permission can open the latest completed or undone upload and choose **Review again**. Read **Needs fixing** and **Ticket contents**. Only **Approve and import** on the new plan brings in the records it accepts. [Recover a corrected upload](https://github.com/just-every/run-happytohelp/blob/v0.4.159/docs/moving-in.md#recover-a-corrected-zendesk-upload).

**Do not undo live work to correct one ticket.** Undo can remove unrelated tickets in the same import and stop partway. An owner’s upload skips the whole conflicting ticket. An agent’s import can keep the old comment and accept later replies and notes. Reopen both the affected ticket and an unchanged one by their original Zendesk numbers. Check public replies and private notes separately, even when counts and IDs agree. A private note cannot correct a public reply.

**Known Inbox limitation.** A displayed short reference such as `#MI_35D87` can return no search results. Use the original ticket number.

**Return to a reply in the same Inbox tab.** Editing and sending wait for the conversation and saved draft checks. If a check stalls, switch chats and come back. Use **Retry** after an error. Copy any memory-only text before reloading or closing the tab. Use **Internal note** for a private handoff. [Check a draft](https://github.com/just-every/run-happytohelp/blob/v0.4.159/docs/keep-your-desk.md#return-to-a-reply-in-the-happytohelp-inbox).

**Compare first and revised proposals** in **Reports → Before you switch on**. Check money promises even on ungraded drafts. A revision made after seeing the answer cannot show how the first try went. Missing originals stay unknown. Totals count saved rows, so a copied conversation can count twice. A proposal proves neither delivery nor approval. [Read the comparison](https://github.com/just-every/run-happytohelp/blob/v0.4.159/docs/reports.md#before-you-switch-on).

### Upgrading from 0.4.158

Keep rer 0.2.282, local edits, permissions and holds. No migration is required. For an older installation, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.159/CHANGELOG.md) in order.

1. Isolate outbound delivery, including managed mail. Pause agents, timers, consumers and writers. Record pending work and let active writes settle. Preserve unsent tab text privately. Stop local dev with `rer dev --stop`. Back up the complete latest state together, including SQLite sidecars, settings, bindings, original files and decision history. For hosted installations, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.159 in isolation on that state. Check import histories, committed progress, local notes, later edits, restrictions and erasures. Leave incomplete reversals with the reviewer. Never delete later work or remove access to get past a conflict. Keep erased data out.
3. If records are missing after an earlier Undo, compare the complete corrected source and a fresh **Reports → Export workspace conversations (JSON)** download. Check its scope and time, then compare `messages` and `privateNotes` separately. Keep attachments separately. A ticket omitted from the file needs its own source and review. On the agent path inspect refusals and read each ticket and its notes by number. An export of the agent’s work can omit untouched imports.
4. Reconcile pending actions and deliveries. Do not replay an uncertain send, approve queued work to clear it or switch on sending as part of the upgrade. Keep holds until the responsible person authorizes resumption.

### Returning to 0.4.158

Repeat the isolation, pause and backup steps. Stop 0.4.159. For inspection only, open the signed 0.4.158 code on the same latest isolated stores and bindings. Never restore an old snapshot over later work or reset the installation. Keep delivery blocked independently, including managed mail. Leave timers, agents, writers and consumers stopped.

0.4.158 looks up the original file digest and can miss newer numbered reviews or report success for missing tickets. It cannot safely process a numbered review. Do not upload, approve, resume, discard or undo imports there. It also lacks the pending draft protection and can lose first-proposal evidence on revision. Return to 0.4.159 or a forward repair on the latest state and check each review, restriction, erasure and delivery before resuming work.

## 0.4.158 — 2026-12-29

**Check a saved draft before you use it.** In **Your help desk → What it did → Recent drafts by ticket**, compare when the draft was written and the public message it answers with what HappyToHelp last saw. A saved check can miss a correction. A newer draft can also be ahead of the report. Reopen the ticket by number in Freshdesk or Zendesk. Read public messages and private staff notes even if the IDs match. A depot closure could rule out the pickup you promised. [How to check a draft](https://github.com/just-every/run-happytohelp/blob/v0.4.158/docs/keep-your-desk.md#check-for-follow-up).

**Review everyone who will get a workflow notice.** A ticket change can trigger mail. Check the recipients on the request, including anyone in copy. A changed address, a new recipient or missing proof stops the notice. A refused first change cannot authorize later notices. Earlier permissions without a confirmed first change stay on hold under **Agents → Standing approvals**. Check **Rule execution history** and individual deliveries separately from the ticket change. [How to review a notice](https://github.com/just-every/run-happytohelp/blob/v0.4.158/docs/AGENT-DOOR.md#first-requests-for-customer-messages).

### Upgrading from 0.4.157

Keep rer 0.2.282, local edits, access settings and holds. No migration is required. For an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.158/CHANGELOG.md) in order.

1. Isolate outbound delivery first. Pause agents, timers, writers and consumers. Account for pending work and let active writes settle. Stop local dev with `rer dev --stop`. Back up the complete latest state together, including settings, bindings, timer history and SQLite sidecars. For a hosted installation, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.158 in isolation on that state. Check drafts by number, restrictions, erasures, permission history and open requests. An older request still waiting can be refused when answered. Leave it with its reviewer. Never approve or reject a queue to clear it.
3. Open **Agents → Standing approvals → Workflow notices to customers** with the giver. Follow **first request**. A yes already given on 0.4.157 could stand despite a refused change. Without evidence of a completed change, 0.4.158 keeps that decision on hold. A new approval then covers only its own change. Only the giver should use **Take back** if they want to withdraw it. A confirmed first change can still cover future changes even when its notice was cancelled. Leave other people's decisions alone.
4. After an interruption, even a refusal can leave a ticket changed. Reconcile the ticket, each rule run and every recipient with delivery records. An older queued notice without recipient proof stops even if the addresses look right. Some copies may already have left. Never replay an uncertain delivery. For any message still needed, check the current thread, permission and addresses with a person before a fresh decision. Keep outbound work isolated until reconciliation is complete and delivery is authorized.

### Returning to 0.4.157

Repeat the isolation, pause and backup steps. Stop 0.4.158 and open the original signed 0.4.157 on the same latest stores and bindings in isolation. Keep later writes, drafts, refusals, erasures and decision history. Never restore the older snapshot over them or reset the installation.

Use 0.4.157 for inspection only. It lacks the draft comparison and can send a queued notice to a changed address or added recipient even after approval. It ignores newer recipient proof and can use a permission that 0.4.158 holds, even after a refused first change. Check each first request with its giver. An older permission may appear under **Assign a support ticket**. Keep outbound transport blocked independently, including managed mail. Leave agents, decisions, writers, consumers and timers stopped. Reconcile each outstanding action and delivery. Return to 0.4.158 or a forward repair on the latest state before resuming work.

## 0.4.157 — 2026-12-29

**Publish an ordinary help page and take it down.** A Business agent with publication access can publish on the first call when the signed catalogue 1 policy allows both publication and takedown autonomously. Use `money: "none"` only for ordinary pages. This gives no lasting approval. Money decisions and unpublished sums still ask unless a separate public money rule already covers them. Personal keys, replies, first messages and notices are unchanged.

**Check who decides before publishing.** Applicable approval rules still ask. A general review rule keeps the first request. As before, a named `external` review happens after publication. The supported catalogue 2 plan still requires the owner's approval or a valid standing approval for customer sends.

**Keep earlier requests with their reviewers.** Read `publication_requests` in `happytohelp.articles.read` and compare the requested revision, text and current draft. Leave current or uncertain requests alone. The author can withdraw one obsolete, unanswered request by its exact ID. A separate tool returns the author's unchanged publication to a private draft. [How to compare requests, withdraw one and take down a page](https://github.com/just-every/run-happytohelp/blob/v0.4.157/docs/AGENT-DOOR.md#publish-check-and-take-down-a-help-page).

**Check what you saved.** In Reports, the owner's transcript JSON still covers all workspace conversations. A role with a ticket selection gets only permitted conversations. The JSON and audit now identify that scope as `permitted_conversations`. Earlier labels could overstate coverage. Save actual attachment files separately.

**Existing limits.** Keep mail paused if recipients change after approval. Delivery can follow a changed address or added CC. Saved reports can be stale after a restart, so open the ticket by number and check the latest messages and notes before reusing a draft.

### Upgrading from 0.4.156

Keep rer 0.2.282, local edits, settings and grants. There is no migration. For older versions read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.157/CHANGELOG.md) in order.

1. Reconcile uncertain actions and deliveries without repeating them. Settle scheduled mail, pause agents, drain active work and stop writers, consumers and delivery. Stop local dev with `rer dev --stop`. Back up the complete current installation, settings and stores together, including timer history and SQLite sidecars. If hosted, record the serving Worker and bindings and preserve D1, R2 and Durable Objects together.
2. Start 0.4.157 in isolation on the same stores. Check public pages, drafts, holds, erasures, stopped keys and approvals. Compare the original request at `/agents/approvals/{approval_id}` with the latest draft in **Knowledge**. Reading, upgrading or changing policy never publishes a waiting request. Do not approve, decline or reissue a queue to clear it.
3. Check effective rules and refresh tool discovery. A previous catalogue 2 adoption needs renewal to include the new controls. Check receiver grants too. A Knowledge editor must handle pages without ownership proof or with later edits or translations. Resume only after checking access and reconciling outstanding work. Before any independent publication, confirm that the agent can take it down.

### Returning to 0.4.156

Resolve any necessary takedowns first. Repeat the pause, drain and backup steps above. Stop 0.4.157 and open original signed 0.4.156 in isolation on the same latest stores, settings and bindings. Keep later pages, drafts, approvals, restrictions, erasures and all history. Never reset, rewind, restore an older journal or replay an uncertain action.

Check public reads, Knowledge, stopped access and the full decision history before reopening. 0.4.156 lacks the new comparison, withdrawal and takedown tools. A withdrawn request can appear expired. Its original request remains in history. Earlier first-request rules and transcript labels return. Keep agents and pending decisions paused on return. Use a Knowledge editor for urgent takedown and return to 0.4.157 or a forward repair before resuming editorial work.

## 0.4.156 — 2026-12-29

**Connect Claude Code without putting a key in shell history.** Reload `/agents/keys` and make a key. Run the whole Claude Code block in interactive Bash or zsh with `stty`. It turns off terminal echo before showing the prompt. Wait for **Paste key (hidden)**, paste **Key** there and press Enter. If the prompt never appears, stop. To cancel at the hidden prompt, press Ctrl+C. Never paste a key at the shell prompt or in chat. Use a Claude Code version that accepts JSON on standard input.

**If you ran the Claude Code setup command from 0.4.155 or earlier**, stop that key in HappyToHelp and replace it. The old command could leave the key in shell history and expose it to other programs on your computer. Stopping access cannot erase those copies. Keep the one-time page, clipboard, client settings and backups private. Claude Code saves the key in plain text. The Codex settings block also contains it.

**Name your timer connection.** Every `on` now requires `--server NAME`, even without job cards or notices. Replace `NAME` with the connection name in your client. An existing timer keeps its program and saved choice until you update it. New timers check for a changed address or key. [How to replace a key](https://github.com/just-every/run-happytohelp/blob/v0.4.156/docs/keep-your-desk.md#replace-a-key).

**Start with the customer who has waited longest.** When your agent asks for waiting tickets in HappyToHelp oldest first, a follow-up keeps the earlier unanswered wait. The agent opens the newest question. If history is incomplete, the wait stays unknown and the question's time sets its place. This applies to HappyToHelp's own queue. In a local test of 1,003 tickets with 32 messages each, a full walk read about 30% fewer database rows. The last three cost 17% more reads. Asking for just one ticket and opening it took about three times as many reads in a separate unfiltered test. Hosted costs and speed are unmeasured.

### Upgrading from 0.4.155

Keep rer 0.2.282, your local edits, settings, desk rules and timer choices. No migration or permission change is required. From older versions, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.156/CHANGELOG.md) in order.

1. Settle or cancel scheduled mail. Reconcile interrupted work and uncertain deliveries without repeating them. Choose **Pause agents**, let active work finish and stop writers, consumers and delivery.
2. Stop local dev with `rer dev --stop`. Back up the installation, settings and stores together, including `~/.config/happytohelp/desk-watch` on any timer computer. If hosted, record the Worker version and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.156 in isolation on the same stores. Check erasures, holds, approvals, drafts and stopped keys. Reload Keys. Each new key has its own connection name and a different agent ID even if you reuse a name. Review rules that name the old agent, including restrictions. They do not follow it. Check the new agent's effective rules while paused. Keep existing restrictions and spending limits.
4. For a replacement, **Stop** the old key here. Its client entry remains. Match the old name and address with `claude mcp list` (older setups used `happytohelp`). Remove only the old user entry with `claude mcp remove --scope user NAME`. Removing an entry alone leaves the key active. Remove old Codex settings separately. Stop an exposed key immediately. While paused, prepare any timer command with the new name and all your options. Wait to run it until after resuming.
5. When ready, resume agents and check the intended connection. **Only if you use a timer**, refresh its program from this folder with `node scripts/desk-watch/main.mjs on --server NAME`. Use the exact connection name in your client, including any suffix. Add every option you still want, including `--agent codex` for Codex. Omitted options return to defaults. Check `status`. The timer can start work immediately. Never use `off` to update or return. It erases timer history. Start the queue again without a cursor and reopen the latest question before using a draft. Keep replies on hold for human review.

### Returning to 0.4.155

Repeat the pause, drain and backup steps. Stop 0.4.156 and start original 0.4.155 in isolation with the same stores, settings and bindings. Preserve later writes, erasures, approvals, drafts, holds, stopped keys and timer history. Never reset, rewind or replay work. If recovery is necessary, use the latest intact, verified backup taken after erasures. [Do not use a journal restore](https://github.com/just-every/run-happytohelp/blob/v0.4.155/OPERATIONS.md#check-a-recovered-desk-before-opening-it).

**Do not run the old Claude Code setup command.** Keep working client settings private. Use 0.4.156 or later for new setup. Check access, rules and the desk before resuming. If you had a timer, prepare the working connection name and all options while paused. After resuming, repeat `node scripts/desk-watch/main.mjs on --server NAME` from 0.4.155 with that name and all your options. Check the entry and `status`. That version defaults to `happytohelp` if you omit the name and does not check the new fingerprint. List again without a cursor. A follow-up can push an older wait down the queue on 0.4.155, so check earlier messages yourself.

## 0.4.155 — 2026-12-29

**Come back to a renamed answer.** Open an old search result in the Help Center. If the article has moved and the old link redirects, the address bar now shows the current link to share. If you lose your connection while going Back, reconnect and choose **Try again**. Forward still takes you to the answer. Retrying Forward also keeps your place in the results.

While offline, the address bar can change before the page does. You can still read the last page that loaded. Wait for the new page before copying its link. A retired article still shows as missing. This fix applies to in-page navigation with JavaScript under `/help/…`. Request forms and direct visits still use normal browser navigation.

### Upgrading from 0.4.154

Keep rer 0.2.282, your local edits and all existing settings. There is no migration or change to permissions, recovery, desk rules or job cards. Leave the timer and its history in place, including any card choices. If it was off, leave it off. From an older version, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.155/CHANGELOG.md) in order.

1. Settle or cancel scheduled mail. Check interrupted work and uncertain deliveries without repeating them. Choose **Pause agents**, let active work finish and stop writers, consumers and delivery.
2. Stop local dev with `rer dev --stop`. Back up the installation, settings and stores together, including `~/.config/happytohelp/desk-watch` on any timer computer. For a hosted installation, record the Worker version and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.155 in isolation on the same stores. Check access, erasures, holds, rules, approvals and drafts. Reload open Help Center pages to pick up the new script. Check an old link to a renamed article, then Back and Forward. Resume only when the checks pass. Keep replies on hold for human review.

### Returning to 0.4.154

Repeat the pause, drain and backup steps. Stop 0.4.155 and start the original 0.4.154 with the same stores, settings and bindings. Keep all later writes, erasures, holds, approvals and timer history. Never rewind or replay work. Repeat the desk checks before resuming. If recovery is necessary, use the latest intact, verified backup taken after erasures. [Do not use a journal restore](https://github.com/just-every/run-happytohelp/blob/v0.4.154/OPERATIONS.md#check-a-recovered-desk-before-opening-it).

Reload open pages. On 0.4.154 a renamed answer can appear at its old address and retrying Back can lose Forward. Search again and open the current result before sharing.

## 0.4.154 — 2026-12-28

**Check a job card before asking the team.** If you use Claude Code with the Freshdesk or Zendesk timer, you can now choose a folder of numbered text files or a read-only tool on a service you trust. [Job cards](https://github.com/just-every/run-happytohelp/blob/v0.4.154/docs/keep-your-desk.md#let-your-agent-check-a-job-card) are off by default. Your model can see the card. Each service you choose can learn the waiting ticket number.

Permission to read alone is insufficient. Check for older rules against telling customers what their own cards record. The timer leaves your rules alone. It shows the current local time and, for files, the last save time. Use the time recorded on the card for the job. A person checks the private draft against the latest facts and sends the reply. A card change alone does not start the agent again.

In five out of five fictional starts with cards, the model opened the card before drafting. The dates were mixed and a rule forbade confirming a job, so we cannot tell whether cards reduced questions. In a separate short text replay with matching dates and permission to share the record, the model answered two of five tickets without asking the team. No time saving was measured.

### Upgrading from 0.4.153

No migration, new permission or Worker setting is required. Keep rer 0.2.282 and preserve local edits. From older versions, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.154/CHANGELOG.md) in order. Keep learning from changed drafts off until earlier rules and approvals have been checked.

1. Settle or cancel scheduled mail. Check interrupted work and uncertain deliveries without repeating them. Choose **Pause agents**, let active work finish and stop writers, consumers and delivery. Leave a timer you already use in place. While agents are paused it starts nobody.
2. Stop local dev with `rer dev --stop`. Back up the installation, configuration and stores together with `~/.config/happytohelp/desk-watch` from the computer that runs the timer. For a hosted installation, record the Worker version and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.154 on the same stores in isolation. Check access, erasures, holds, rules, approvals and drafts before reopening. Use only the latest intact, verified backup taken after erasures if recovery is needed. [Do not use a journal restore](https://github.com/just-every/run-happytohelp/blob/v0.4.154/OPERATIONS.md#check-a-recovered-desk-before-opening-it).
4. Resume agents. **If this computer already uses the timer,** immediately run `node scripts/desk-watch/main.mjs on` from the 0.4.154 folder with all your earlier options. If you forgot them, look in `~/.config/happytohelp/desk-watch/settings.json`. If you never chose `--words`, leave it out, although the file shows some. The command stops with an error while agents are paused. It replaces the program and keeps the history, so messages that already had a start get no second one. The update turns on no job cards. Never use `off` for an update. It deletes the history. If you had no timer, leave it off.

### Returning to 0.4.153

1. **To remove just the card tools, stay on 0.4.154.** Let current work finish. Run `node scripts/desk-watch/main.mjs on` again with your other options, leaving out `--also`, `--share-ticket-number` and `--cards-for-model`. Check `node scripts/desk-watch/main.mjs status`. This keeps the history of starts. It leaves the keys, connections and facts already in drafts or other records in place. Revoke keys separately with their issuers if needed.
2. For a full return, remove any card tools as above before pausing. Settle, pause, drain and back up as for the upgrade. Stop 0.4.154. Start 0.4.153 on the same stores with the recorded settings and bindings. Keep later writes, erasures, holds and timer history. Never replay work or rewind data.
3. Check the desk as above, then resume agents. For an existing timer, immediately run `on` from the 0.4.153 folder with the same remaining options and check `status`. The timer runs a copy until you replace it. The older command rejects card options and leaves the existing timer unchanged. Never use `off` to change versions.

Keep replies on hold for human review. Stay isolated if anything is uncertain.

## 0.4.153 — 2026-12-28

**Copy just the reply.** In a private note, everything meant for your team now stands above **Draft reply**. Check the latest messages, open questions and sources first. Then select from the first word below **Draft reply** to the end of the note, and check the pasted text before you send it. In older notes, lines for staff stand below the reply and are easily copied along. Those notes stay as they are. Copying a whole note still copies the staff lines. [See the note](https://github.com/just-every/run-happytohelp/blob/v0.4.153/docs/keep-your-desk.md#the-private-note).

We checked this with invented Freshdesk and Zendesk desks. We have not tried copying and pasting on their real pages.

### Upgrading from 0.4.152

No migration, new permission or Worker setting is required. Keep rer 0.2.282 and preserve local edits. From older versions, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.153/CHANGELOG.md) in order. Keep learning from changed drafts off until earlier rules and approvals have been checked.

1. Settle or cancel scheduled mail. Check interrupted work and uncertain deliveries without repeating them. Choose **Pause agents**, let active work finish and stop writers, consumers and delivery. Leave a timer you already use in place. While agents are paused it starts nobody.
2. Stop local dev with `rer dev --stop`. Back up the installation, configuration and stores together with `~/.config/happytohelp/desk-watch` from the computer that runs the timer. For a hosted installation, record the Worker version and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.153 on the same stores in isolation. Check access, erasures, holds, rules, approvals and drafts before reopening. Use only the latest intact, verified backup taken after erasures if recovery is needed. [Do not use a journal restore](https://github.com/just-every/run-happytohelp/blob/v0.4.153/OPERATIONS.md#check-a-recovered-desk-before-opening-it).
4. Resume agents. The timer program is the same as in 0.4.152, so leave a timer from that version alone. **Only if yours is older,** run `node scripts/desk-watch/main.mjs on` from the 0.4.153 folder with all your earlier options. If you forgot them, look in `~/.config/happytohelp/desk-watch/settings.json`. If you never chose `--words`, leave it out, although the file shows some. Never use `off` for an update. It deletes the history. If you had no timer, leave it off.

### Returning to 0.4.152

1. Settle, pause, drain and back up as above, and stop 0.4.153.
2. **Take one file from 0.4.153 along.** Version 0.4.152 does not know the new notes. After **Disconnect** and a new connection, or with a backup older than a note, it would show your agent its own drafts and questions as notes from your team. In a fresh checkout with both tags:

   ```sh
   git switch --detach v0.4.152
   git restore --source=v0.4.153 --staged --worktree -- src/modules/outside-desk/their-notes.ts
   pnpm install --frozen-lockfile
   pnpm run source:lock
   pnpm run source:check
   ```

   Carry over your local edits. Start or deploy from this folder with the recorded configuration and bindings, on the same stores. Do not switch back to a recorded 0.4.152 Worker, which lacks the file. Keep later writes, erasures and the timer history. Never rewind data or replay work.
3. Check the desk, then resume agents. The timer needs no change. Messages that already had a start get no second one.

**0.4.152 without the file is safe only if** your desk holds no note that starts with “Team only. HappyToHelp agent”, also not on finished tickets. If you are not sure, take the file along.

Notes already in your desk keep their layout. Stay isolated if anything is uncertain.

## 0.4.152 — 2026-12-28

**A teammate’s reply now stops a late start.** The timer on your computer used to start your agent, and could warn you, for a customer someone had just answered or moved to Pending. It now checks each new message in Freshdesk or Zendesk before a start, and again before a warning. A customer who still waits is still warned about. If a check is incomplete, `status` says so. Check the desk yourself then. A reply can still arrive just after a check. Update the app and the timer together.

**Compare the newest request with the reply.** **Settings → Your help desk → [Check for follow-up](https://github.com/just-every/run-happytohelp/blob/v0.4.152/docs/keep-your-desk.md#check-for-follow-up)** now shows both before you open a row, marked **Resolution unverified**. A receipt or an answer to an older question can end a wait while a promise is still due. Check Pending daily, even with no saved waits. Keep the ticket number of each promise and have a person check it until it is done. Leave a teammate’s reply alone. Finished tickets leave this view, so reopen those by number.

**One question to the owner, or none.** On a ticket, `if_it_cannot_wait` is now guidance and sends nothing. For a Yes you may ask for, complete [`if_it_cannot_wait.decision`](https://github.com/just-every/run-happytohelp/blob/v0.4.152/docs/AGENT-DOOR.md#when-something-cant-wait) alone. To keep it on Today without email, keep `no_mail` and leave out `runs_out_at`. A future `runs_out_at` can send mail even with `no_mail`. Do not add an alert to a decision. Silence is no consent, and a separate decision cannot release a held reply.

Start with a **Look only** key. A person checks and sends every reply. Before you turn on learning from changed drafts, have a person review earlier learned rules and standing approvals. They still apply.

### Upgrading from 0.4.151

No migration, new permission or Worker setting is required. Keep rer 0.2.282 and preserve local edits. From older versions, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.152/CHANGELOG.md) in order. Keep learning from changed drafts off until earlier rules and approvals have been checked.

1. Settle or cancel scheduled mail. Check interrupted work and uncertain deliveries without repeating them. Choose **Pause agents**, let active work finish and stop writers, consumers and delivery. Leave a timer you already use in place. While agents are paused it starts nobody.
2. Stop local dev with `rer dev --stop`. Back up the installation, configuration and stores together with `~/.config/happytohelp/desk-watch` from the computer that runs the timer. For a hosted installation, record the Worker version and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.152 on the same stores in isolation. Check access, erasures, holds, rules, approvals and drafts before reopening. Use only the latest intact, verified backup taken after erasures if recovery is needed. [Do not use a journal restore](https://github.com/just-every/run-happytohelp/blob/v0.4.152/OPERATIONS.md#check-a-recovered-desk-before-opening-it).
4. **Only if this computer already uses the timer,** resume agents and straight away run `node scripts/desk-watch/main.mjs on` from the 0.4.152 folder with all your earlier options. It stops with an error while agents are paused. It replaces the program and keeps the history, so messages that already had a start get no second one. Until then the old timer can still start late. Never use `off` for an update. It deletes the history. If you had no timer, leave it off.

Refresh tool discovery. `ticket.if_it_cannot_wait` has a new shape. Do not pass the whole object to `session.report`. Use its `decision` part alone, and only if you may ask. `request_resolution` stays `unverified` and names the customer message to compare. Stop automatic work unless a fresh numbered read says `waiting` and the work is authorized.

### Returning to 0.4.151

Settle, pause, drain and back up as above. Stop 0.4.152, then restore the previous code and configuration or the recorded Worker and bindings on the same stores. Keep later writes, erasures and the timer history. Never rewind data or replay work.

Return the timer with the app. On 0.4.151 the newer timer reports that it could not confirm the messages and starts nobody. After your checks, resume agents, choose **Look now** in **Settings → Your help desk** so that saved waits catch up, then run `on` from the 0.4.151 folder with the same options. The history stays.

The old timer can again start your agent or warn you for someone just answered. The old `if_it_cannot_wait` is a `cannot_wait` alert, which can send mail and takes no Yes. Check tickets and promises by number in the desk. A code change cannot recall mail or a note, undo a delivery or revoke a saved rule or approval. Stay isolated if anything is uncertain.

## 0.4.151 — 2026-12-28

**Check Pending daily. Check for a reply before sending.** A customer can still need help when the list of saved waits is empty. Moving a ticket to Pending can hide a silent request. A receipt can end a wait while a promise is still due.

In **Settings → Your help desk → [Check for follow-up](https://github.com/just-every/run-happytohelp/blob/v0.4.151/docs/keep-your-desk.md#check-for-follow-up)**, open a ticket to compare the public messages. Check each question, who will follow up and when. A reply may answer an earlier question. Check the sender’s records and the later thread before treating a promise as kept. Public messages alone cannot prove delivery or resolution.

For a first try, [read one ticket with Look only](https://github.com/just-every/run-happytohelp/blob/v0.4.151/docs/keep-your-desk.md#try-one-freshdesk-reply-in-chat). With permission, switch to **Look and work** for private drafts. Reopen by number before drafting. Leave answered tickets alone. A person checks and sends each reply. A note already on its way can still arrive after someone answers. Reading can put private notes and customer details in chat history. Freshdesk can notify teammates about a private note.

**[What it did](https://github.com/just-every/run-happytohelp/blob/v0.4.151/docs/keep-your-desk.md#what-the-numbers-mean)** now compares a draft only with the first public reply after the customer’s message, and only if the reply clearly followed the private note. Earlier replies, ties and unchecked comparisons cannot teach a rule. Matching words cannot tell you who used a draft. Have a person review earlier learned rules and standing approvals against the original tickets. They still apply.

### Upgrading from 0.4.150

No migration, new permission or Worker setting is required. Keep rer 0.2.282 and preserve local edits. From older versions, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.151/CHANGELOG.md) in order. Keep learning from changed drafts off until the updated code is in use and earlier rules and approvals have been checked.

1. Settle or cancel scheduled mail. Check interrupted work and uncertain deliveries without repeating them. Choose **Pause agents**, let active work finish and stop writers, consumers, timers and delivery. Keep timer history. The timer’s `off` command deletes it.
2. Stop local dev with `rer dev --stop`. Back up the installation, configuration, stores and timer history together. For a hosted installation, record the Worker version and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.151 on the same stores in isolation. Check access, erasures, holds, rules, approvals, drafts and the Freshdesk colleague choice. Keep existing holds in place. Use only the latest intact, verified backup taken after erasures if recovery is needed. [Do not use a journal restore](https://github.com/just-every/run-happytohelp/blob/v0.4.151/OPERATIONS.md#check-a-recovered-desk-before-opening-it).

Refresh tool discovery. A **Look only** key can call `happytohelp.outside_desk.list` with `{"follow_up":"recent"}`. This returns a separate public preview. Check coverage and continue with `next_offset`. Check Open, Pending and Zendesk On hold separately. Search can lag. In numbered reads, handle `paused` and `unknown`, an unknown sender and missing times. Stop automatic work unless the ticket is `waiting` and the work is authorized.

### Returning to 0.4.150

Settle, pause, drain and back up as above. Stop 0.4.151, then restore the previous code and configuration or recorded Worker and bindings on the same stores. Keep migration 388, later writes, erasures and timer history. Never rewind data or replay work.

Keep agents and timers paused. Check tickets and promises directly in the desk. The old version lacks the follow-up view, can count an earlier reply as a correction and can show unverified drafts as waiting. Do not rely on its draft counts or learn from them. A code change cannot recall a note, undo a delivery or revoke a saved rule or approval. Check the records and permissions by hand before reopening. Stay isolated if anything is uncertain.

## 0.4.150 — 2026-12-28

**Recover from the latest verified, intact backup alone.** On 0.4.149 a successful restore from an older input with a later journal could lose a contact’s request to stop writing, Pause or the AI stop. This update does not repair a previous restore. Keep the original stopped and intact, isolate the destination and [check the recovered desk](https://github.com/just-every/run-happytohelp/blob/v0.4.150/OPERATIONS.md#check-a-recovered-desk-before-opening-it) with a person before reopening.

The normal command uses this checkout’s rer 0.2.282 and now refuses journal restores. Even a global 0.2.283 launcher delegates to that pin. A dispatcher with the required support can carry the current restriction or correction and paired stops while retaining the earlier desk’s other settings. A message first received after the older backup cannot be linked there. The import stops before restoring data. Keep the desk closed if the latest backup is damaged or uncertain. Never go back to a pre-erasure copy or retry the older input alone.

A journal keeps the earlier audit history. The later contact and AI stops can apply without their audit entries. Preserve the later backup and its audit evidence. Wait for the import command to finish successfully, even if the restore job already says complete. Check the rebuilt inbox and the holds before reconnecting anything.

- In **Settings → Email**, the preview now follows a saved sender name while keeping unfinished edits to the lines above an AI reply. Sending behavior is unchanged.
- The guide shows how to [try one Freshdesk draft in chat](https://github.com/just-every/run-happytohelp/blob/v0.4.150/docs/keep-your-desk.md#try-one-freshdesk-reply-in-chat). A **Look only** key cannot post a note or answer a customer. Reading can still share customer details and private staff notes with a model and leave them in chat history. Check permission first. **Look and work** can post notes and Freshdesk may email a colleague the whole note.

After `reply_unconfirmed`, stop. Check delivery for each person with your mail provider. Do not retry, change recipients or ask for approval again. Even a changed message can reach someone twice.

### Upgrading from 0.4.149

No database migration, permission change or new Worker setting is needed. Keep local edits and reapply them after updating. From an earlier version follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.150/CHANGELOG.md) and apply their migrations once in order.

1. Check interrupted work, approvals, scheduled replies and deliveries. Settle or cancel scheduled mail before pausing. Keep uncertain effects marked and check with the provider without repeating a request.
2. Choose **Pause agents**. Let active work finish. Keep the timer stopped and preserve its history. Do not use `off`, which deletes that history. Stop writers, consumers, schedules and delivery. Locally run `rer dev --stop` and back up the installation, configuration, data and timer history together. On a hosted installation record the Worker and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.150 on the same stores in isolation. Check erasures, holds, AI choices, rules, grants, sender identity, drafts and any Freshdesk colleague choice. Refresh tool discovery. A person should check the desk before resuming any work. Keep existing holds in place.

### Returning to 0.4.149

Settle, pause, drain and back up as above. Stop 0.4.150 and restore the prior code and configuration on the same stores, or the recorded Worker and bindings. Keep migration 388, later writes, the colleague setting and timer history. Never replay work or rewind data. **Do not use a journal restore on 0.4.149.** Reopen Email settings after a sender change to see the saved preview. Repeat the checks above before reopening. If the data or delivery history is uncertain, stay isolated.

## 0.4.149 — 2026-12-28

You can [ask Freshdesk to notify one colleague](https://github.com/just-every/run-happytohelp/blob/v0.4.149/docs/keep-your-desk.md#ask-freshdesk-to-notify-a-colleague) when HappyToHelp adds a new private draft or question for a waiting customer. **It starts off. A person still checks and sends the reply.**

**Before you choose anyone**, check your firm’s rules. Freshdesk may email the whole private note and customer details, even when HappyToHelp mail is off. Check the mailbox, aliases, forwarding, device previews, Freshdesk templates, watchers and automations. Other people may see copies. [What leaves and what stays](https://github.com/just-every/run-happytohelp/blob/v0.4.149/docs/PRIVACY.md#a-help-desk-you-keep).

- In **Settings → Your help desk → Notify a colleague in Freshdesk**, an owner or admin with import permission can choose another verified, active, full-time support agent with all-ticket access. Check the desk, agent number, name and address. Confirm that only that colleague uses the mailbox and your firm allows the disclosure. If the existing connection cannot check the directory, leave this off. Never grant more access for notifications.
- This applies to eligible new notes from any **Look and work** key on that desk, including replacement drafts. The desk and staff checks use Freshdesk API calls. If the identity or access no longer matches, the choice turns off at the next check. An outage can stop a draft. Check recent tickets in Freshdesk. A request does not tell us whether Freshdesk tagged anyone, sent mail or reached a phone.
- **Turn off notifications** on the same page, even during a pause. Work already under way may finish. Turning it off cannot recall copies. The [desktop timer](https://github.com/just-every/run-happytohelp/blob/v0.4.149/docs/keep-your-desk.md#get-a-desktop-notice-for-freshdesk) and its optional `--notify` setting are independent. Neither is required for this choice.

If the result is uncertain, check the ticket and desk records. Never repeat a draft to chase an alert. While a requested note is missing, HappyToHelp holds further writes to that ticket. Handle it in Freshdesk. Finding the note proves only that it is there.

We checked fictional tickets and captured requests locally. These checks do not measure delivery, staff response or time saved.

After `reply_unconfirmed`, stop. Do not try again, change recipients or ask for approval again. Check delivery for each person with your mail provider. Even a changed message can reach someone twice.

### Upgrading from 0.4.148

Keep the same data and run one version at a time. There is one database change. No new agent permission or Worker setting is needed.

1. Check interrupted work and settle open approvals. Let queued mail finish. Let scheduled mail go out or cancel it first. A scheduled reply due during a pause is cancelled. Check uncertain deliveries with the provider for each recipient. Leave anything still unclear marked as such.
2. Choose **Pause agents** on `/agents`. If you use the timer, run `node scripts/desk-watch/main.mjs look` and check that it reports the pause. Let an active look finish and check again. **Keep the timer history. Do not run `off`.**
3. Stop writers and drain schedules, consumers and delivery. On your computer use `rer dev --stop` and back up the installation, settings, data and timer history together. For a hosted copy, record the Worker and its bindings and back up D1, R2 and Durable Objects together.
4. Apply `388_freshdesk_reviewer.sql` once after 387 and start 0.4.149 on the same stores. Check the migration ledger if your installer applies migrations. It adds one nullable text column, `outside_desks.reviewer_json`. Existing desks start with no colleague. Check **Off** on a connected Freshdesk. Upgrading and choosing someone leave old notes alone. Refresh `tools/list`, check your rules and grants, then resume.
5. If you use the timer, refresh its copied program after resuming. Run `node scripts/desk-watch/main.mjs on` from 0.4.149 with all your usual options. Keep `--notify` only if you want desktop notices. Keep `--app`, your interval and `--agent codex` if you use them. Omitted options return to their defaults. Check `status` and the ticket history.

Save any local changes and reapply them after updating. From an older version, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.149/CHANGELOG.md) and apply their migrations once, in order.

### Returning to 0.4.148

**Before switching versions**, settle work, pause and wait as above. In 0.4.149 choose **Turn off notifications** on each connected Freshdesk. Reopen the page and verify **Off**. The older code ignores a saved choice. Leaving it on could enable it again on a later upgrade. Check any requests already in progress. Resolve uncertain work before going back.

Stop, drain and back up as above. Restore the 0.4.148 code and settings on the same stores, or the recorded Worker and bindings. **Keep the column, migration ledger, existing notes, later writes and timer history.** Do not undo the SQL, rewind the data or replay jobs, approvals, sends or desk requests. Refresh tool discovery, check rules and grants, then resume. Run `on` from 0.4.148 with the same timer options and check `status`. Desktop notices and question references still work separately.

On a later upgrade, leave 388 recorded, check **Off** and choose again only after checking access and mailbox use. No earlier note needs a notification request. Before going back further, read each earlier release’s limits. Below 0.4.144 a partly accepted reply can go out twice. Where the Business may only ask, never go back past 0.4.131.

## 0.4.148 — 2026-12-28

The person who checks Freshdesk drafts can now [turn on desktop notices](https://github.com/just-every/run-happytohelp/blob/v0.4.148/docs/keep-your-desk.md#get-a-desktop-notice-for-freshdesk). A colleague can answer a question on the ticket to ask for one more draft. **A person still sends the reply.**

**On one private computer**

- With your own **Look and work** key, add `--notify` to the timer’s `on` command. Keep your usual options. For example, `node scripts/desk-watch/main.mjs on --notify --every 1` checks every minute while the computer is awake. Notices are off by default.
- The signed-in desktop can show that a private draft or question is ready. Check recently updated open tickets in Freshdesk. Several notes can share a notice. It contains no customer name, message, reference or link. Anyone looking at the screen or its history could see that work is waiting. The timer does not contact an assignee. Each installation keeps its own history.
- A new question from an eligible Freshdesk work key has a reference even with notices off. To answer just that question, start a **new private note on that ticket** with its reference and colon, then the fact. For example, `Q7AC931: We accept repairs on Wednesdays from 1.30 pm.` Use the actual reference. An edit or an ordinary note does not request a fresh draft.
- With notices on, the answer can use **one more start on your plan** even without a new customer message. Several answers may share a start. The timer records each attempt before calling the desktop or agent. An interruption can lose a notice or the extra attempt. The timer does not retry that private answer. Check `status` and the ticket. A command can succeed without anyone seeing a notice or a draft appearing.
- The timer checks up to 100 recent matching notes for eligible customer messages within seven days. It skips notes from before opt-in. Live checks use desk API capacity. A busy desk, sleep, display settings or a late change can delay or prevent action. A staff reply can overtake a draft. Check what is current before sending. A later draft can draw on a previous public reply. Check that any facts still apply.
- The agent can read private notes. Ticket details can reach its model provider, and its output may stay on the computer. Read [what stays and what leaves](https://github.com/just-every/run-happytohelp/blob/v0.4.148/docs/PRIVACY.md#on-your-own-computer). This path adds no permission to reply to customers.

**Help Center**

- While editing an article, you can finish typing a longer category name when its first words also name a category. Press Enter or choose **Add** to keep the shorter one. Check the selected categories before saving.

We used fictional tickets and local stand-ins for Freshdesk, the timer service, the desktop and the agent. These checks do not measure staff attention, response times or a live model’s decisions.

After `reply_unconfirmed`, stop. Do not try again, change recipients or ask for approval again. Check delivery for each person with your mail provider. Even a changed message can reach someone twice.

### Upgrading from 0.4.147

There is no migration, new agent permission or Worker setting. Keep the same data and use one version at a time. If you have a timer, it keeps a copy of its program. **Run `on` again after updating. Do not run `off` first.** That would erase its record of messages.

1. Check interrupted requests and settle open approvals. Let queued mail finish and let scheduled mail go out or cancel it before pausing. A scheduled reply due during a pause is cancelled. For each uncertain delivery, compare HappyToHelp with the provider for each recipient. Leave anything still unclear marked as such.
2. Choose **Pause agents** on `/agents`. If you use the timer, run `node scripts/desk-watch/main.mjs look` and wait until it reports the pause. If another look is running, let it finish and check again.
3. Stop writers and drain schedules, consumers and delivery. On your computer, stop the app with `rer dev --stop` and keep the installation, local data, settings and timer history together. For a hosted copy, record the Worker and its bindings and back up D1, R2 and Durable Objects together.
4. Start 0.4.148 on the same stores. Keep the migrations and their ledger. Refresh `tools/list` and check your rules and grants. Resume when ready.
5. If you use the timer, run `node scripts/desk-watch/main.mjs on` from 0.4.148 with all your usual options, including `--agent codex` if you use Codex. Keep `--app` if you want automatic return. Add `--notify` only on the private Freshdesk reviewer’s desktop. Run `on` again after changing the key, desk or app address. A missing option goes back to its default. `on` needs the app running and agents resumed. Check `status` after the first run.

If you changed your copy, save those changes and reapply them after updating. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.148/CHANGELOG.md) and apply their steps and migrations once, in order.

### Returning to 0.4.147

**To stop notices and the extra attempt,** run `on` again with your other options and omit `--notify`. The timer keeps its history. Work already under way may finish. `off` removes the timer and its history. It leaves the key, agent records, desktop history and desk notes in place. To stop the local app, use `rer dev --stop`.

**To go back to 0.4.147,** settle, check, pause, wait and back up as above. Resolve any interrupted work first. Restore the 0.4.147 code and settings on the same stores, or the recorded Worker and bindings. Keep the migration ledger and all later writes. Refresh tool discovery, check rules and grants, then resume. Run `on` from 0.4.147 with your previous timer options **without** `--notify`. This refreshes the copied program and preserves its start history. Keep `--app` if you used it.

Existing private notes and references remain. Check open questions by hand. The earlier version treats a teammate’s note as an answer under its old rules and cannot start another draft from a reference. To use notices after upgrading again, opt in again. Recheck category selections on the older version.

Never replay jobs, approvals, sends or provider requests to find out what happened. Before going back further, read each earlier release's limits. Below 0.4.144 a partly accepted reply can go out twice. Where the Business may only ask, never go back past 0.4.131.

## 0.4.147 — 2026-12-27

A customer can write while your computer’s copy of HappyToHelp is down. When the [timer brings it back](https://github.com/just-every/run-happytohelp/blob/v0.4.147/docs/keep-your-desk.md#bring-happytohelp-back-after-a-restart), the app can respond before it has read your desk. If the first check finds no work to start, the timer now waits briefly and checks the local queue once more. That gives your agent another chance to draft. A slow desk can still miss that check.

**If you use a timer**, run `node scripts/desk-watch/main.mjs on` again from the updated folder with all your usual options. This refreshes its copy and keeps its history. Keep `--app` only if you want automatic return. A manual Stop still holds. **Pause agents** allows app return and prevents agent starts. Updating the app alone turns nothing on.

**How to tell what happened**

- `status` records when the timer brought the app back. **Settings → Your help desk → Last look** shows when HappyToHelp looked at your desk.
- A [start attempt](https://github.com/just-every/run-happytohelp/blob/v0.4.147/docs/keep-your-desk.md#what-the-message-counts-mean) shows how many messages prompted the attempt. Check the ticket for a private note. A note can take a message out of the count while the customer still needs an answer.
- Each start uses your Claude or Codex plan. The extra check can use that plan sooner, even if a teammate would have answered before the next interval. Tickets, names, email addresses and private notes your agent reads can go to its model provider. Notes go to your desk. A **Look and work** key cannot answer customers. The Freshdesk key has its creator’s rights. Read about [privacy on your computer](https://github.com/just-every/run-happytohelp/blob/v0.4.147/docs/PRIVACY.md#on-your-own-computer).
- When revising a draft, include both decisions in one line if the team still needs to answer both. A new question replaces the one above the previous draft. The tool explains this and leaves the wording to your agent.

**Reports and articles**

- The Backlog age card shows the oldest unresolved ticket’s age without rounding up to a new day. It describes tickets still unresolved when the report ran. It cannot reconstruct an earlier closing count. In Workload, the metric follows the selection when you go Back, and first responses under a second show milliseconds.
- Multilingual Help Center links show the language that opens. In the editor, check the saved time in a version preview and look for repeated headings in the plain-text article preview.
- Article analytics shows the filters applied to the current report and flags search counts that cover only the top 100 groups.

We tried fictional tickets with a local app and stand-ins for the timer, desk and agent. No live desk, real model, reboot or sign-in was tested. The extra check depends on a successful return and makes no promise about when a draft will appear.

After `reply_unconfirmed`, stop. Do not try again, change recipients or ask for approval again. Check delivery for each person with your mail provider. Even a changed message can reach someone twice.

### Upgrading from 0.4.146

There is no migration, new agent permission or Worker setting. Keep the same data and use one version at a time. If you have a timer, it keeps a copy of its program. **Run `on` again after updating. Do not run `off` first.** That would erase its record of messages.

1. Check interrupted requests and settle open approvals. Let queued mail finish and let scheduled mail go out or cancel it before pausing. A scheduled reply due during a pause is cancelled. For each uncertain delivery, compare HappyToHelp with the provider for each recipient. Leave anything still unclear marked as such.
2. Choose **Pause agents** on `/agents`. If you use the timer, run `node scripts/desk-watch/main.mjs look` and wait until it reports the pause. If another look is running, let it finish and check again.
3. Stop writers and drain schedules, consumers and delivery. On your computer, stop the app with `rer dev --stop` and keep the installation, local data, settings and timer history together. For a hosted copy, record the Worker and its bindings and back up D1, R2 and Durable Objects together.
4. Start 0.4.147 on the same stores. Keep the migrations and their ledger. Refresh `tools/list` and check your rules and grants. Resume when ready.
5. If you use the timer, run `node scripts/desk-watch/main.mjs on` from 0.4.147 with all your usual options, including `--agent codex` if you use Codex. Add `--app` only if you want it. A missing option goes back to its default. `on` needs the app running and agents resumed. Check `status` after the first run.

If you changed your copy, save those changes and reapply them after updating. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.147/CHANGELOG.md) and apply their steps and migrations once, in order.

### Returning to 0.4.146

**To undo just the automatic start,** run `on` again with your other options and leave out `--app`. This keeps the timer and its history. `off` removes both and leaves the agent's key in place. An app already running or starting may stay up. Use `rer dev --stop` to stop it.

**To go back to 0.4.146,** settle, check, pause, wait and back up as above. Resolve any interrupted work first. Restore the 0.4.146 code and settings on the same stores, or the recorded Worker and bindings. Keep the migration ledger. Refresh tool discovery, check rules and grants, then resume. If you used the timer, run `on` from 0.4.146 with all your usual options, including `--app` if you had it. This replaces the timer's program and keeps its history. After the app comes back, a message it learns of too late for the first check can wait until a later interval.

Never replay jobs, approvals, sends or provider requests to find out what happened. Before going back further, read each earlier release's limits. Below 0.4.144 a partly accepted reply can go out twice. Where the Business may only ask, never go back past 0.4.131.

## 0.4.146 — 2026-12-27

If a customer writes while your agent is working, the timer now checks again after the work finishes. You can also ask the timer to bring HappyToHelp back after a restart on [your own computer](https://github.com/just-every/run-happytohelp/blob/v0.4.146/docs/keep-your-desk.md#on-your-own-computer-without-a-cloudflare-plan).

**Choose what starts on your computer**

- **By hand, as before.** The update turns nothing on. Start HappyToHelp with `rer dev --detach`. You can ask your agent to look whenever you like.
- **Just the timer.** Run `node scripts/desk-watch/main.mjs on` to check for waiting messages every five minutes by default. You still start the app yourself.
- **The timer and the app.** With HappyToHelp running, follow [Bring HappyToHelp back after a restart](https://github.com/just-every/run-happytohelp/blob/v0.4.146/docs/keep-your-desk.md#bring-happytohelp-back-after-a-restart). Add `--app` to `on` in the same folder. The timer can restart that copy if `rer` reports an unexpected end. On a Mac you need to sign in first. On Linux the next scheduled check can start it.
- **Your stop holds.** After `rer dev --stop` or Ctrl+C, start the app yourself. **Pause agents** lets the app come back but keeps the agent paused. Run `node scripts/desk-watch/main.mjs status` to see what happened.

**What the timer checks**

After each successful run, the [timer](https://github.com/just-every/run-happytohelp/blob/v0.4.146/docs/keep-your-desk.md#start-your-agent-only-when-a-customer-waits) checks for new messages. If it sees one waiting, it can start your agent again immediately. Otherwise it waits 20 to 80 seconds and checks once more. A message your desk reports late, or one that arrives after a quiet check, can still wait until a later interval. A manual `look` checks once.

An interrupted start counts as a failure. The first retry for that message alone is due 30 minutes after the start if the customer still waits. A new message can start your agent sooner. Check the ticket and the last run before acting on an uncertain result.

**What stays the same**

- A **Look and work** key lets the agent leave private notes. A person sends answers. **Look only** cannot leave notes. The Freshdesk key itself has its owner's rights in Freshdesk.
- No Cloudflare plan is needed for a local copy. Freshdesk needs API access. Each start uses your Claude or Codex plan. Your agent sends what it reads, including tickets, names, email addresses and private notes, to its model provider. Notes go to your desk. See [local privacy](https://github.com/just-every/run-happytohelp/blob/v0.4.146/docs/PRIVACY.md#on-your-own-computer) and [mail through Run Edit Run](https://github.com/just-every/run-happytohelp/blob/v0.4.146/docs/PRIVACY.md#mail-through-run-edit-run).
- After `reply_unconfirmed`, stop. Do not try again, change recipients or ask for approval again. Check delivery for each person with your mail provider. Even a changed message can reach someone twice.

We used fictional tickets and stand-ins for the desk, agent and scheduler. We tested ending and starting the local app. We did not restart a computer, test a real sign-in or use a live help desk or agent.

### Upgrading from 0.4.145

There is no migration, new agent permission or Worker setting. Keep the same data and use one version at a time. If you have a timer, it keeps a copy of its program. **Run `on` again after updating. Do not run `off` first.** That would erase its record of messages.

1. Check interrupted requests and settle open approvals. Let queued mail finish and let scheduled mail go out or cancel it before pausing. A scheduled reply due during a pause is cancelled. For each uncertain delivery, compare HappyToHelp with the provider for each recipient. Leave anything still unclear marked as such.
2. Choose **Pause agents** on `/agents`. If you use the timer, run `node scripts/desk-watch/main.mjs look` and wait until it reports the pause. If another look is running, let it finish and check again.
3. Stop writers and drain schedules, consumers and delivery. On your computer, stop the app with `rer dev --stop` and keep the installation, local data, settings and timer history together. For a hosted copy, record the Worker and its bindings and back up D1, R2 and Durable Objects together.
4. Start 0.4.146 on the same stores. Keep the migrations and their ledger. Refresh `tools/list` and check your rules and grants. Resume when ready.
5. If you use the timer, run `node scripts/desk-watch/main.mjs on` from 0.4.146 with all your usual options, including `--agent codex` if you use Codex. Add `--app` only if you want it. A missing option goes back to its default. `on` needs the app running and agents resumed. Check `status` after the first run.

If you changed your copy, save those changes and reapply them after updating. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.146/CHANGELOG.md) and apply their steps and migrations once, in order.

### Returning to 0.4.145

**To undo just the automatic start,** run `on` again with your other options and leave out `--app`. This keeps the timer and its history. `off` removes both and leaves the agent's key in place. An app already running or starting may stay up. Use `rer dev --stop` to stop it.

**To go back to 0.4.145,** settle, check, pause, wait and back up as above. Resolve any interrupted work first. Restore the 0.4.145 code and settings on the same stores, or the recorded Worker and bindings. Keep the migration ledger. Refresh tool discovery, check rules and grants, then resume. If you used the timer, run `on` from 0.4.145 with your usual options, without `--app`. This replaces the timer's program and keeps its history. Start the app yourself after a restart. New messages during work can wait until the next interval.

Never replay jobs, approvals, sends or provider requests to find out what happened. Before going back further, read each earlier release's limits. Below 0.4.144 a partly accepted reply can go out twice. Where the Business may only ask, never go back past 0.4.131.

## 0.4.145 — 2026-12-27

The guide now shows how to keep Freshdesk with your own agent on one computer, without a Cloudflare plan. The page that connects a desk says more exactly what your agent may do, and the privacy page says where your data goes. **Only words changed.** HappyToHelp works as in 0.4.144.

**What is new**

- **A guide for your own computer.** [Keep your help desk](https://github.com/just-every/run-happytohelp/blob/v0.4.145/docs/keep-your-desk.md#on-your-own-computer-without-a-cloudflare-plan) has the steps, what stops when the computer sleeps or restarts, what leaves the computer, what stays on it and who could do what.
- **A clearer page to connect your desk.** It said that your agent writes "answers on tickets" and that none goes out before your first yes. Now it keeps two things apart. With a **Look only** or **Look and work** key, your agent cannot send an answer to a customer. The Freshdesk key itself can do all that its person may do there.
- **A more exact privacy page.** It says what is stored [on your own computer](https://github.com/just-every/run-happytohelp/blob/v0.4.145/docs/PRIVACY.md#on-your-own-computer) and which [mail goes through Run Edit Run](https://github.com/just-every/run-happytohelp/blob/v0.4.145/docs/PRIVACY.md#mail-through-run-edit-run). Until now it said that no central service receives your customers' data. With a conversation mailbox from Run Edit Run, their mail does go through it.

**Before you rely on it**

- **Customer data leaves your computer.** Your agent sends what it reads to whoever runs its model, such as Anthropic or OpenAI: tickets, customers' names and your team's private notes. Its notes go to Freshdesk.
- **Nothing starts HappyToHelp again** after the computer restarts or HappyToHelp crashes. Run `rer dev --detach` yourself.
- **It costs no Cloudflare plan, but it is not free of all cost.** Your Freshdesk plan must have API access, and your agent uses your own Claude or Codex plan.
- **Tried with invented people only:** an invented Freshdesk and a stand-in for the agent, never a real Freshdesk account. We did not let a Mac really sleep or restart, and did not try Zendesk on a local copy.
- **Disconnect a help desk before you delete its workspace.** Otherwise the encrypted key to it stays stored. A Freshdesk key also has to be ended in Freshdesk.

**What stays**

- No new tool, permission, setting or migration.
- **The rule from 0.4.144 on mail that is unclear still holds.** After `reply_unconfirmed`, your agent stops: no second try, no change of who is on the ticket and no new request for your yes. Compare, for each person, the delivery record in HappyToHelp with your mail provider. A changed text, address or file can still reach somebody twice.

**Coming from an older version**

You can go straight to 0.4.145. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.145/CHANGELOG.md).

### Upgrading from 0.4.144

**From 0.4.144 there is no migration.** There is no new setting on the Worker, no new tool and no changed permission.

1. **Settle what is open first.** Open each interrupted request under **Agents** and note whether it was done. Answer the requests that wait for a yes, or let your agent take them back. Let scheduled and queued mail leave, or cancel what is scheduled. Do this before you pause: a scheduled reply is cancelled when its time comes during a pause.
2. **Check every copy that is unclear.** For each person, compare the delivery record in HappyToHelp with the mail provider. Never send, approve or replay anything again to find out. What nobody can clear up stays noted as unclear.
3. **If you use the timer,** choose **Pause agents** on `/agents`. Then run `node scripts/desk-watch/main.mjs look` until it says that agents are paused. While it says "Another look is still running", your agent is still at work. Do not run `off`: the timer would forget which messages it already started your agent for.
4. **Pause and drain** writers, agents, schedules, consumers and delivery. Record the serving Worker and its bindings, and back up D1, R2 and Durable Objects together.
5. **Start 0.4.145 on the same stores.** Never let both versions serve at the same time. Keep every migration and its ledger entry.
6. **Refresh tool discovery** with `tools/list`, and look under **Agents & rules** whether your rules and grants are as before. Then resume.
7. **Run `on` again from the new folder,** right after you resume and with the same options as before. It ends with an error while agents are paused. It keeps what the timer remembers.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.145/CHANGELOG.md) name them, and the other steps there hold too.

**If you changed your own copy:** copy those changes first, take our files of 0.4.145, and put your changes back afterwards.

### Returning to 0.4.144

**You can undo**, to 0.4.144 on the same stores. No statement is needed, and no migration is undone. The update and the way back send nothing to a customer by themselves. The refusal of a second copy is in both versions.

Take the same steps in the same order: settle, check every unclear copy, pause agents and wait for the timer, pause and drain, and back up D1, R2 and Durable Objects together. Restore the recorded 0.4.144 Worker and its bindings, keep the migration ledger as it is, refresh tool discovery, check your rules and resume. Run `on` from the folder of 0.4.144 with the same options, not `off`.

**The older words come back.** The page that connects a desk again says less about what the connection could do, and the privacy page again leaves out the mail through Run Edit Run. What this version says about both is still true on 0.4.144.

**Back to a version older than 0.4.144, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.145/CHANGELOG.md) too, with the Worker you recorded. Below 0.4.144 a partly accepted reply can go out a second time. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

## 0.4.144 — 2026-12-27

When only some copies of your agent's reply were accepted, HappyToHelp now refuses to send the same words to the same people again. Until now somebody who already had the reply could get it a second time.

**What is new**

- **No second copy after a partly accepted reply.** A reply goes to the customer and to everybody in copy, each with a mail of their own. When the mail provider took one and refused another, or one bounced later, your agent could send the same words again under a new key. Then the person who had the first one got it twice. Now that is refused, whichever of the two was accepted.
- **It holds for later and for waiting replies too.** The same words are refused with `send_at`. When a second request with them already waited for you, your yes to it sends nothing.
- **Your agent reads what to do.** It gets `reply_unconfirmed`: nothing was sent again, and it should ask you to check each copy with the mail provider. The mail status on the ticket says the same, and how many copies were accepted. Until now it said only that the send failed.

**What stays**

- No new tool, permission, setting or migration.
- When every copy failed or bounced, the reply can be sent again as before.
- When the customer or somebody in copy writes again, the same words are a new answer and are sent.
- The same call with the same key still returns its first result and sends nothing.

**Before you rely on it**

- **Do not try to get around the refusal.** Your agent should not try again, change who is on the ticket or ask you for another yes. HappyToHelp looks only for the same words to the same people. With a changed text, a changed address, somebody added or removed, or a file added, left out or changed, it can count as a new reply and reach somebody twice. In our test we took the person in copy off the ticket and sent the same words again: the customer got them twice.
- **Check person by person.** Compare the delivery record in HappyToHelp with your mail provider for each person. "Accepted" means that the provider took the copy, not that it arrived or that anybody read it.
- **There is no way yet to send only the copy that is missing,** and no button to say that you have checked.
- **The refusal stays** until the customer or somebody in copy writes, or you decide on another answer yourself.
- **A request that waited can now read `no_answer`** on the ticket when its words went out in a partly accepted reply. Do not ask for it again.
- **If you wrote your own agent or script:** a call with a new key and an old revision got `revision_conflict` after a partly accepted reply, and now gets `reply_unconfirmed`. After `revision_conflict` one reads the ticket and tries again. After `reply_unconfirmed` one stops.
- All of this was tried with invented people and an invented mail provider, never with a real one.

This replaces the line in the notes of 0.4.143 which said that HappyToHelp may not refuse the same words when only some copies failed.

**Coming from an older version**

You can go straight to 0.4.144. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.144/CHANGELOG.md). The guide says more about [a held call and a refusal](https://github.com/just-every/run-happytohelp/blob/v0.4.144/docs/AGENT-DOOR.md#what-a-held-call-and-a-refusal-say).

### Upgrading from 0.4.143

**From 0.4.143 there is no migration.** There is no new setting on the Worker, no new tool and no changed permission.

1. **Settle what is open first, while 0.4.143 still runs.** Open each interrupted request under **Agents** and note whether it was done. Answer the requests that wait for a yes, or let your agent take them back. **Before each yes, look at the ticket:** if the same words are there already and only some copies were accepted, decline the request. On 0.4.143 a yes sends them to everybody again. Let scheduled and queued mail leave, or cancel what is scheduled. Do this before you pause: a scheduled reply is cancelled when its time comes during a pause.
2. **Check every copy.** For each person on a ticket whose mail failed in part or is unclear, compare the delivery record in HappyToHelp with the mail provider. Never send, approve or replay anything again to find out. What nobody can clear up stays noted as unclear.
3. **If you use the timer,** choose **Pause agents** on `/agents`. Then run `node scripts/desk-watch/main.mjs look` until it says that agents are paused. While it says "Another look is still running", your agent is still at work. Do not run `off`: the timer would forget which messages it already started your agent for.
4. **Pause and drain** writers, agents, schedules, consumers and delivery. Record the serving Worker and its bindings, and back up D1, R2 and Durable Objects together.
5. **Start 0.4.144 on the same stores.** Never let both versions serve at the same time. Keep every migration and its ledger entry.
6. **Refresh tool discovery** with `tools/list`, and look under **Agents & rules** whether your rules and grants are as before. Then resume.
7. **Run `on` again from the new folder,** right after you resume and with the same options as before. It ends with an error while agents are paused. It keeps what the timer remembers.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. From 0.4.134 to 0.4.141 that is `387_agent_files.sql` alone. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.144/CHANGELOG.md) name them, and the other steps there hold too.

**If you changed your own copy,** for example in `src/edition/agent-door`: copy those changes first, take our files of 0.4.144, and put your changes back afterwards.

### Returning to 0.4.143

**You can undo**, to 0.4.143 on the same stores. No statement is needed, and no migration is undone. The update and the way back send nothing to a customer by themselves.

**The risk of a second copy comes back.** Before you go back, while 0.4.144 still runs:

- **Take back or decline each waiting request whose words are in the ticket already.** On 0.4.144 it reads `no_answer`, and a yes sends nothing. On 0.4.143 it waits again, and a yes sends the words to everybody again. What you took back or declined stays closed on both.
- **Tell your agent and your team** not to send a partly accepted reply again. 0.4.143 does not refuse it, and its mail status says only that the send failed.

Then take the same steps in the same order: settle, check every copy, pause agents and wait for the timer, pause and drain, and back up D1, R2 and Durable Objects together. Restore the recorded 0.4.143 Worker and its bindings, keep the migration ledger as it is, refresh tool discovery, check your rules and resume. Run `on` from the folder of 0.4.143 with the same options, not `off`.

- **A copy that still waits for the mail provider** is kept and leaves by itself on 0.4.143, once. Do not send it again.
- **A request that 0.4.144 refused after your yes** stays refused.

**Back to a version older than 0.4.143, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.144/CHANGELOG.md) too, with the Worker you recorded. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

## 0.4.143 — 2026-12-27

Your agent now sees who has really waited longest in the Zendesk or Freshdesk you keep, and how much of it was checked. You can read what the timer did, why your manager would hold a message, and what became of each mailed copy of a reply you approved.

**What is new**

- **The longest waits come first.** In a Zendesk or Freshdesk that you keep, your agent sees up to 100 known waits, counted from the first message without an answer. Until now the search began with the tickets that changed last, so somebody forgotten for weeks could be missing.
- **It says how much was checked.** A new field, `coverage`, names what the last search did not reach: tickets the connected person cannot see, threads not read yet, or a look that failed. Your agent reads it before it calls a wait the longest.
- **A message is found when your desk notes no change.** With the webhook HappyToHelp reads the ticket that your desk names. Without it, HappyToHelp reads a few answered tickets again with each search. That can take hours.
- **`status` says what the timer did.** It keeps apart whether the timer is set, when it last looked, how your agent's program ended and whether the customer still waits. An old count is marked as old, and an unknown one as unknown.
- **After five failed starts there is a way on.** The timer does not try those messages again. The guide says [how to look yourself](https://github.com/just-every/run-happytohelp/blob/v0.4.143/docs/keep-your-desk.md#when-five-starts-have-failed) without writing or sending anything twice.
- **Each copy of an approved reply has its own outcome.** After your yes, your agent reads which copies the mail provider accepted, which failed, and which are pending or unknown, for the customer and for everybody else on the ticket. The waiting queue shows the same under `mail` in `owner_answers`. When only some copies left, or nobody knows, it is told not to send the reply again and to ask you to check with the provider.
- **Why a message is held.** Before you switch on, the report shows apart how many held messages need something from you, how many have another reason, and how many come with a proposed reply.
- **The sender follows your workspace name.** If your workspace began as "My workspace" and you gave it a name or brand later, customers now see that name in From. A sender name that you chose yourself stays.

**What stays**

- No new tool, permission, setting or migration. Nothing you allowed before grows.
- A **Look and work** key leaves private notes only.
- The timer stays off until you turn it on.

**What it costs**

- HappyToHelp asks your desk more often. In our tests a quiet hour with 30 answered tickets open took 96 requests, where 0.4.142 took 64. With 300 open in Freshdesk it took 132. A webhook for a ticket that noted no change takes three, where it took one. All your apps share your desk's allowance: [how much that is](https://github.com/just-every/run-happytohelp/blob/v0.4.143/docs/keep-your-desk.md#how-soon-it-sees-a-new-message).

**Before you rely on it**

- All of this was tried with invented people, desks and mail providers, never with a real one. We do not know whether a real desk ever leaves a ticket's time unchanged when a customer writes.
- A longer wait can still be missing. Zendesk is searched up to 1,000 tickets, and Freshdesk up to 300 in no promised order. Check the oldest open tickets there yourself now and then.
- Without the webhook, a message that your desk did not note was found within half an hour with 5 answered tickets open, 2.5 hours with 40 and 6.25 hours with 100. A second such message on a ticket that already waits is found only with the webhook.
- "Accepted" means that the mail provider took a copy, not that anybody read it. When only some copies failed, HappyToHelp may not refuse the same words again: your agent has to leave them.
- With an address that Run Edit Run manages, we could not check which name customers see in From.
- A sender that you deliberately called "My workspace", in a workspace that got this name at the start, changes too.
- Turning the timer `on` again can still say that your agent starts with the first look, when it was already started for those messages.

**Coming from an older version**

You can go straight to 0.4.143. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.143/CHANGELOG.md).

### Upgrading from 0.4.142

**From 0.4.142 there is no migration.** There is no new setting on the Worker, no new tool and no changed permission.

1. **Settle what is open first, while 0.4.142 still runs.** Open each interrupted request under **Agents** and note whether it was done. Answer the requests that wait for a yes, or let your agent take them back. Let scheduled and queued mail leave, or cancel what is scheduled. Do this before you pause: a scheduled reply is cancelled when its time comes during a pause.
2. **Check every copy.** For each person on a ticket whose mail is unclear, compare the ticket with the mail provider. Never send, approve or replay anything again to find out. What nobody can clear up stays noted as unclear.
3. **If you use the timer,** choose **Pause agents** on `/agents`. Then run `node scripts/desk-watch/main.mjs look` until it says that agents are paused. While it says "Another look is still running", your agent is still at work. Do not run `off`: the timer would forget which messages it already started your agent for.
4. **Pause and drain** writers, agents, schedules, consumers and delivery. Record the serving Worker and its bindings, and back up D1, R2 and Durable Objects together.
5. **Start 0.4.143 on the same stores.** Never let both versions serve at the same time. Keep every migration and its ledger entry.
6. **Refresh tool discovery** with `tools/list`, and look under **Agents & rules** whether your rules and grants are as before. Then resume.
7. **Run `on` again from the new folder,** right after you resume and with the same options as before. It ends with an error while agents are paused. It keeps what the timer remembers.

- **Mail approved under "My workspace"** that has not left when you update stops and is not sent, if the workspace has another name now. So let it leave first. `ticket.asked_owner` says what became of each copy.
- **`looks_at` and `beyond` can be empty** until the first search after the update. `coverage` says so.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. From 0.4.134 to 0.4.141 that is `387_agent_files.sql` alone. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.143/CHANGELOG.md) name them, and the other steps there hold too.

**If you changed your own copy,** for example in `src/modules/outside-desk`: copy those changes first, take our files of 0.4.143, and put your changes back afterwards.

### Returning to 0.4.142

**You can undo**, to 0.4.142 on the same stores. No statement is needed, and no migration is undone. The update itself sends nothing to a customer.

Take the same steps in the same order, first on 0.4.143: settle, check every copy, pause agents and wait for the timer, pause and drain, and back up D1, R2 and Durable Objects together. Then restore the recorded 0.4.142 Worker and its bindings, keep the migration ledger as it is, refresh tool discovery, check your rules and resume. Run `on` from the folder of 0.4.142 with the same options, not `off`. 0.4.142 reads what the timer remembers and does not start your agent again for the same messages.

- **The sender says "My workspace" again** where you never chose a sender name. Mail approved under the new name that has not left then stops and is not sent.
- **Messages are missed again** when your desk notes no change on the ticket. Those that 0.4.143 already found stay in the list.
- **The longest waits can be missing again** on a desk with more than 100 open tickets, and `coverage` is gone.
- **Your agent no longer reads what became of each copy.** It can read that a reply was sent when only some copies were accepted. Look at the mail provider, and do not send it again.

**Back to a version older than 0.4.142, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.143/CHANGELOG.md) too, with the Worker you recorded. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

## 0.4.142 — 2026-12-26

Your agent can now send a file with a mail, such as a bill as a PDF. Many mails that wait stand on one page and go with one press. You can let mails to one address, such as a supplier, go by themselves. And when nobody knows whether a mail was sent, your agent says so and does not send it twice.

**What is new**

- **A file goes with a mail.** Your agent hands over a PDF, PNG, JPEG, TXT or CSV of up to 8 MB from your computer, for one person. What leaves is the same, byte for byte. When the mail waits for you, you open that very file on the page of the request, on your phone too. A changed file is a new one.
- **You decide whether files wait for you.** **If you already have rules, or have ever given a lasting yes, every mail with a file waits for your yes,** also after you edit a rule. Under **Agents → Agent policy → Files in agent emails** you can choose **Include files in my mail rules**. Then a file goes wherever your rules let the mail go, and counts as sensitive information there. **If you set up your first rules on this version, files are included from the start.** **Ask me about every file** takes it back with one press. HappyToHelp cannot read what is in a file.
- **Thirty bills, one press.** When several mails wait, **Agents** has a link to one page with all of them, up to 40: who gets each, its whole text with the lines that name a sum in bold, and its file. You tick those that may go and press once. Only what you ticked leaves. If something about a mail changed meanwhile, it stays and says so.
- **Mails to one address, without asking.** You may say yes to one address alone, for 30 or 90 days or a year. From then on replies and new mails that only this address gets go out by themselves. Everybody else still asks you. So does a mail that somebody else gets too, one about giving or changing money, and one with a sum you have not published. Files follow your choice above. The page **Agents** lists each address with how many mails went out, and takes it back. Your Business can neither give such a yes nor widen it.
- **Your agent starts only when a customer waits,** in a Zendesk or Freshdesk that you keep. `node scripts/desk-watch/main.mjs on` sets your computer's own timer, on a Mac or Linux, for Claude Code or Codex. It asks HappyToHelp every five minutes and starts your agent once for each new message. A look that finds nobody does not start your agent; each start uses some of your plan. `status` says what it did, `off` takes it all away.
- **A private note says who wrote it.** Its first line names the agent, because your desk shows the note under the name of whoever connected.
- **No second mail when the first is unclear.** Sometimes the mail provider takes a mail and its answer is lost. Your agent then reads that the mail may have been sent, and that it should tell you. The same words, a reply to several people, a reply with a file and a first message are not sent again, also when the agent calls anew. The same first message goes to one person once in 20 hours.
- **After your yes, your agent reads what became of the mail.** When the provider refused every copy, it used to read that the reply was sent. Now it reads that it was not. When nobody knows, it reads that too. Nothing is sent again by itself.
- **Invitations and sign-in links.** An invitation whose mail may have been sent now says so, where the page showed "Request failed". A sign-in link for the customer portal, the help centre or a new sign-in address keeps working when only the provider's answer was lost.
- **Stop and Pause in your Business leave its rules as they are.** When they came without the rules, HappyToHelp forgot the rules, and the built-in AI could go on answering. Now both rest, and the rules still hold when you start them again.
- **Your help desk** speaks of private notes only, while no agent of yours may answer a customer there.

**What stays**

- A yes to all ordinary replies, or to one kind of answer, works as before. Nothing you allowed before grows.
- A mail with a file cannot be scheduled for later, and an answer in a Zendesk or Freshdesk that you keep takes no file.
- A mail with a file that waits is answered on HappyToHelp's own page, where the file opens. Your Business shows that it waits.
- After your yes, the page of the request can still say "Approved and done" when the mail was refused or its end is unknown. Go by the ticket, which says how the mail stands, or ask your agent.

The guide says more: [Send a file with a mail](https://github.com/just-every/run-happytohelp/blob/v0.4.142/docs/AGENT-DOOR.md#send-a-file-with-a-mail), [Answer several mails on one page](https://github.com/just-every/run-happytohelp/blob/v0.4.142/docs/AGENT-DOOR.md#answer-several-mails-on-one-page), [A yes to one address](https://github.com/just-every/run-happytohelp/blob/v0.4.142/docs/AGENT-DOOR.md#a-yes-to-one-address).

**Before you rely on it**

- All of this was tried with invented people and a mail provider that only keeps what it gets, never with a real one. Send yourself a first mail with a file.
- HappyToHelp checks that a file is what its name says. It does not look for viruses and does not compare the bill with the mail: open it. When files follow your rules, a file can leave that nobody opened.
- First messages leave at 10 a minute, so thirty bills take about three minutes after your press.
- The timer was fired on a Mac, and tried on Linux only with a stand-in. It has not yet started Claude Code with HappyToHelp's tools. No service account and no real Freshdesk was tried.

**Coming from an older version**

You can go straight to 0.4.142. There is one migration. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.142/CHANGELOG.md).

### Upgrading from 0.4.141

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Apply `387_agent_files.sql` once, after 386, then start 0.4.142 on the same stores. It makes one empty table with its index and two triggers, changes no row and needs no backfill. There is no new setting on the Worker, and automatic messages stay as they are. Never let both versions serve at the same time.

**From 0.4.141, 0.4.140, 0.4.139, 0.4.138, 0.4.137, 0.4.136, 0.4.135 or 0.4.134** that is the only migration. **Straight from an older version:** the migrations of the versions between are needed too, once and in their order, before it. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.142/CHANGELOG.md) name them, and the other steps there hold too.

Refresh tool discovery with `tools/list`. There is one new tool, `happytohelp.files.add`, and it needs no new permission: who may reply may hand over a file. `happytohelp.conversations.reply` and `happytohelp.conversations.start` take `file_ids` and `ask_for_address`. `happytohelp.integrations.read` lists the addresses the owner allowed under `replies.addresses`. Ask for an address only when the owner says that mails there may go without them. `replies.files` says whether every mail with a file waits (`ask_owner`) or follows the rules (`policy`). `happytohelp.conversations.start` takes `ask_owner` too. The descriptions of the tools for the kept desk changed as well.

- **Private notes that are already in the desk** stay as they are, and HappyToHelp still knows them as its own. If you put a first line with the agent's name into your own copy, drop that change: this is now the default.
- **Files keep waiting for the owner** where rules or a lasting yes were in place before the update, also after a renewal or an edit. The update opens nothing. To change it, the owner opens **Agents → Agent policy → Files in agent emails**.
- **`reply_unconfirmed` and `may_have_it`** mean that a mail may have been sent. Do not send it again under a new key. Tell the owner, who can look for it at the mail provider. In `asked_owner`, `yes_not_sent` now also stands for a reply whose every mail was refused, and `yes_unknown` for one that nobody can vouch for.
- **If you use the timer,** run `node scripts/desk-watch/main.mjs on` again after each update, so that it uses the new program.

**If you changed your own copy in other places,** for example in `src/modules/outside-desk`: copy those changes first, take our files of 0.4.142, and put your changes back afterwards.

### Returning to 0.4.141

**You can undo**, to 0.4.141 on the same stores. The update itself sends nothing to a customer.
First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Answer the mails with a file that wait, and those that ask for a yes to one address, or let your agent take them back. If you use the timer, run `node scripts/desk-watch/main.mjs off`. Never let both versions serve at the same time.

Pause and drain again, and back up D1 and R2. Then restore the recorded 0.4.141 Worker and bindings over the same stores and refresh tool discovery. No statement is needed. Keep migration 387 and its ledger entry, and never apply it again: when you return to 0.4.142, only the Worker changes.

- **A mail with a file that still waits** sends nothing on 0.4.141, also after a yes, and no file can be sent there. Your choice about files is kept and counts again on 0.4.142. Files that were sent stay with their tickets, and erasing a person still deletes that person's files.
- **Files that never left** are not cleaned up on 0.4.141. To delete them there, run `DELETE FROM agent_files;` on D1 once. HappyToHelp then deletes their bytes itself within a few minutes. Otherwise they go when you return to 0.4.142.
- **A yes to one address** does not count on 0.4.141: such mails ask again. Under **Agents** it stands with its technical name. It counts again on 0.4.142 until its last day, so take it back first if you do not want that.
- **An unclear mail can go twice** on 0.4.141, when the agent calls again with a new key. Look at the mail provider first.
- **Stop or Pause in your Business** can make HappyToHelp forget the rules of your Business again. After you go on there, look under **Agents & rules** whether they are in force.

**Back to a version older than 0.4.141, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.142/CHANGELOG.md) too, with the Worker you recorded. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

## 0.4.141 — 2026-12-25

A yes that you press in your Business now sends an answer in the Zendesk or Freshdesk you keep.

**What is mended**

- **Your yes in the Business sends the answer, once.** Since 0.4.129 it sent nothing in a Zendesk or Freshdesk that you keep, and the answer went on waiting. This also held for a lasting yes given there. The yes on the page in HappyToHelp always worked. The notes of 0.4.140 named this fault, and asked you to say yes in HappyToHelp instead. You no longer have to.
- **An answer that still waits can be answered in your Business after the update.** Nobody has to write it again, if your agent wrote it on 0.4.129 or later. An answer from an older version is not sent any more, as the notes of 0.4.129 say: your agent takes it back and writes it anew.
- **A second press sends nothing more,** and a no sends nothing, as before.

**What stays**

- Where your Business may only ask, it carries your yes here as before. That way was not affected.
- If a customer or a teammate wrote in between, or the time that your agent gave has passed, your yes is treated as [Keep the desk you have](https://github.com/just-every/run-happytohelp/blob/v0.4.141/docs/keep-your-desk.md) says.

**Before you rely on it**

- This was tried with an invented Zendesk and an invented Freshdesk, never with a real one, and on a local database, not yet on a hosted one.
- If Freshdesk does not say whether it took an answer, HappyToHelp does not send it again by itself. Look at the ticket there first.

**Coming from an older version**

You can go straight to 0.4.141. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.141/CHANGELOG.md).

### Upgrading from 0.4.140

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.141 on the same stores. **From 0.4.140 there is no migration.** There is no new setting on the Worker, no new tool and no changed permission, and automatic messages stay as they are. Never let both versions serve at the same time.

**From 0.4.129 or later, leave the answers that wait for the owner in the desk you keep as they are.** Nothing is sent by the update. A yes that was pressed in the Business before the update and sent nothing is not made up for by itself: the owner presses once more, and that sends the answer.

**From 0.4.128 or older,** an answer for the desk you keep that waits is not sent after the update, whichever way the owner says yes. Call `happytohelp.outside_desk.list`, take back each answer that `owner_answers` calls `overtaken`, read its ticket again, and write anew if the customer still waits.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.141/CHANGELOG.md) name them, and the other steps there hold too. From 0.4.128 they are `385_session_renewal.sql` and `386_business_asks.sql`.

**If you changed your own copy:** take our files of 0.4.141 as they are, and put any other change of your own back afterwards.

### Returning to 0.4.140

**You can undo**, to 0.4.140 on the same stores. The update itself sends nothing to a customer.
First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.140 Worker and bindings over the same stores. No statement is needed and no migration is undone.

- **On 0.4.140 the fault is back:** a yes pressed in the Business on an answer in the desk you keep sends nothing, and the answer goes on waiting. Say yes on the page in HappyToHelp there.
- An answer that waits stays as it is, and one that was sent is not sent again.

**Back to a version older than 0.4.140, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.141/CHANGELOG.md) too, with the Worker you recorded. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

## 0.4.140 — 2026-12-25

An answer that waits for your yes can now say until when it helps the customer. Once that hour has passed, you read it before your yes sends anything. And your agent's list now says truly whether a yes would still send.

**What is new**

- **Your agent can say until when.** If the customer's term ends tonight, it gives the hour with its question, and you read that hour with the words. Your agent uses the new field `runs_out_at` for it. It never has to.
- **After that hour the page tells you first.** It says that the time has passed and that the words may be out of date. If you had the page open since before, your yes is not used until you have read that. A yes after that still sends exactly the words you see. Nothing is refused or taken back by the clock alone.
- **Your agent is asked to write it again** as things stand now, in the place of the old answer.
- **A short note no longer hides a waiting answer.** In a Zendesk or Freshdesk that you keep, your agent may tell the customer that it is asking you. Until now its list then said that your yes would send nothing, and asked it to take the answer back. That was untrue: your yes sent it. Now the list says that it waits.
- **And the other way round.** If a teammate finishes the ticket or leaves a private note, or the ticket can no longer be seen, your yes sends nothing. The list now says so, where it still said that the answer waits. The same holds for a closed ticket in HappyToHelp's own desk.

**What stays**

- HappyToHelp sends you no email about that hour. Your Business does not show the hour in a field of its own yet; that comes with one of its next versions.
- Without `runs_out_at` a question waits as before, up to 30 days.
- The notes of 0.4.137 say that **Pause agents** in your Business does not reach HappyToHelp. Since 25 December 2026 it does, and HappyToHelp's own AI rests with it from 0.4.135 on.

[An answer that is due today](https://github.com/just-every/run-happytohelp/blob/v0.4.140/docs/keep-your-desk.md#an-answer-that-is-due-today) says what you see and when.

**Before you rely on it**

- This was tried with an invented Zendesk and an invented Freshdesk, never with a real one.
- For the newest five waiting answers whose ticket changed, the list asks your desk. If the desk does not answer, or there are more, a teammate's private note shows only after your yes. Nothing is sent then either.
- **Say yes to an answer in a Zendesk or Freshdesk on the page in HappyToHelp.** If you press yes in your Business instead, it can fail: then nothing is sent and the answer goes on waiting. This was so in 0.4.139 too. A yes that your Business carries here because it may only ask does work.

**Coming from an older version**

You can go straight to 0.4.140. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.140/CHANGELOG.md).

### Upgrading from 0.4.139

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.140 on the same stores. **From 0.4.139 there is no migration.** There is no new setting on the Worker, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.140/CHANGELOG.md) name them, and the other steps there hold too.

Refresh tool discovery with `tools/list`. There is no new tool and no permission changed. `happytohelp.conversations.reply` and `happytohelp.outside_desk.answer` take `runs_out_at` beside `ask_owner`: the date and time, with its UTC offset, after which the owner's yes comes too late for the customer. Leave it out when there is no such hour. An answer that already waits stays as it is, without an hour.

**Look at the waiting answers in the desk you keep once more.** 0.4.139 can have told your agent to take one back that a yes would still send. If your agent took it back and the customer still needs it, write it again as things stand now.

**If you changed your own copy:** take our files of 0.4.140 as they are, and put any other change of your own back afterwards. This also holds for the step in 0.4.139 about a plain agent's key, whose note left this sentence out: the first line of the private note, for example, is in the same files.

### Returning to 0.4.139

**You can undo**, to 0.4.139 on the same stores. The update itself sends nothing to a customer.
First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.139 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **Settle each answer that waits with an hour before you go back:** say yes, decline it, or let your agent take it back and write it again without `runs_out_at`. On 0.4.139 a yes to it sends nothing, and your agent is told to look at the ticket again. An answer without an hour is not affected.
- **0.4.139 does not know the hour.** It takes an answer with `runs_out_at` and leaves the hour out without a word, so nobody reads it there.
- **After a short note of its own** your agent reads on 0.4.139 again that a yes sends nothing. The yes does send.

**Back to a version older than 0.4.139, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.140/CHANGELOG.md) too, with the Worker you recorded. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

## 0.4.139 — 2026-12-25

A plain agent's API key now connects your Freshdesk. No administrator is needed. And if your Business may only ask, an answer that waits for your own yes now goes out when you say it.

**What is new**

- **Take the key of a plain agent.** Until now connecting asked Freshdesk for the list of your agents, and Freshdesk gives that only to an administrator. So every other key was refused. Now HappyToHelp asks only whose key it is. It then sees the tickets that this person sees, and no others.
- **Answers go out in the name of whoever connected.** **Change the name** offers other people only with an administrator's key, and says why when it cannot.
- **One ticket stops nothing.** If a ticket goes to a group that the connected person is not in, it leaves the list and all others are still looked at. Before, HappyToHelp stopped looking altogether.
- **A refusal says what it means.** If the person's role may not reply in Freshdesk, nothing is sent, also after your yes, and your agent hears why.
- **Your own yes counts when your Business may only ask.** With that choice on, an answer that waits for your own yes, because it gives something or names a sum that you have not published, could not go out: HappyToHelp went on waiting after your yes, or refused it. Now one yes sends it once. Without that choice nothing was wrong and nothing changes. An answer that an older version already holds this way still cannot go out: ask your agent to write it again in slightly different words, and say yes to that.
- **Two smaller things.** The page now says whose name an answer has if one goes out, and that private notes come from whoever connected. The deploy steps say to give the Cloudflare token an end date and that you can delete it afterwards.

**What stays**

- The key can do everything that person can do in Freshdesk, also write to a customer. HappyToHelp does that only after the yes that the guide describes.
- An administrator's key does all it did. A desk that is connected stays connected, with the name you chose.
- **Moving** out of Freshdesk with all its history still needs an administrator's key. The script on the Move in page now stops and says so. Before, it went on without your agents' names.

[Which key to take in Freshdesk](https://github.com/just-every/run-happytohelp/blob/v0.4.139/docs/keep-your-desk.md#which-key-to-take-in-freshdesk) says what a plain agent's key can and cannot do.

**Before you rely on it**

- This was tried with an invented Freshdesk that refuses what Freshdesk's own reference says it refuses, never with a real one.
- The reference does not say which roles may delete a note. If yours may not, an older draft stays on the ticket, and the new one says that it takes its place.

**Coming from an older version**

You can go straight to 0.4.139. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.139/CHANGELOG.md).

### Upgrading from 0.4.138

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.139 on the same stores. **From 0.4.138 there is no migration.** There is no new setting on the Worker, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.139/CHANGELOG.md) name them, and the other steps there hold too.

Refresh tool discovery with `tools/list`. There is no new tool and no permission changed. `desk_refused` now says that the person who connected the desk may not see that ticket or may not do this. Do not try again: a person answers there, or the owner connects with another key.

**If you changed your own copy so that a plain agent's key connects,** for example `src/modules/outside-desk/freshdesk.ts`: keep a copy of your change, then take our files of 0.4.139 under `src/modules/outside-desk` as they are. They do the same, and more. Your connection stays, with its key, its name and the notes already left. Connect again only if the page asks for it.

**If your Business may only ask:** a reply that 0.4.138 held for the owner's own yes stays held and cannot be sent. The same words are refused with `already_asked` while it waits. Tell the owner, then write the reply again in slightly different words and ask once more. The old request ends by itself on its last day.

**To change from an administrator's key to a plain agent's:** choose **Disconnect** under **Settings → Your help desk**, then connect with the new key. Disconnecting deletes your rules, the counts and the drafts that HappyToHelp kept, so copy your rules first. In Freshdesk, reset the old key yourself.

### Returning to 0.4.138

**You can undo**, to 0.4.138 on the same stores. The update itself sends nothing to a customer.
First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.138 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **A Freshdesk that you connected with a plain agent's key** stays connected, and 0.4.138 reads and writes there. **Change the name** and connecting again are refused there with such a key.
- **If a ticket went to a group that person is not in,** 0.4.138 can stop looking at your desk and say that Freshdesk refused the last look. Go forward to 0.4.139 again, or connect 0.4.138 with an administrator's key.
- **If your Business may only ask,** a yes to a reply that is held for the owner's own yes sends nothing on 0.4.138. Answer those before you go back.

**Back to a version older than 0.4.138, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.139/CHANGELOG.md) too, with the Worker you recorded. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

## 0.4.138 — 2026-12-25

HappyToHelp can now follow your Business to a new owner. And your agent can learn from the mail you have already answered, if you want that.

**What is new**

- **Your Business has a new owner.** Until now HappyToHelp knew only the first owner of your Business. After a handover the new owner's Business could not link it. Now the present owner of HappyToHelp accepts the new one under **Agents → The Business has a new owner**, with a password or code. Nothing your Business signs can do that, also when it may only ask. Every key, access and lasting yes of the earlier owner ends with it, and the Business can no longer let them in.
- **Answered mail as knowledge.** If you go on answering in Gmail, Microsoft 365 or another mailbox, HappyToHelp read only who still waits. So your agent did not know that you answered the same question last week. Under **Settings → Email** you can now choose **Bring in answered mail too** for each mailbox: that of the last 30 days, and every answer from then on. A waiting ticket then points your agent to up to three tickets where you answered something like it.
- **A replaced draft looks replaced.** When your agent leaves drafts as private notes, it can now put a new one in the place of its old one. The old one is folded away as **Replaced by a newer note**.
- **Who answered.** An answer your team wrote in its own mailbox now has the name from the mail, no longer **Unknown source author**. What came in before stays as it was.
- **When you last opened a request.** Your Business can ask when you last opened a request that waits for your yes, and show it. Nobody else's look counts. Your Business needs an update for this too.

**What stays**

- **Answered mail stays out until you choose it,** also after this update. HappyToHelp then stores more of your customers' words, so it asks for your password or code.
- Nothing is sent to a customer, and nothing changes in your mailbox.
- The earlier owner stays an owner in **Team** until somebody takes them out there.

[When your Business has a new owner](https://github.com/just-every/run-happytohelp/blob/v0.4.138/docs/AGENT-DOOR.md#when-your-business-has-a-new-owner) and [Bring in what you have answered too](https://github.com/just-every/run-happytohelp/blob/v0.4.138/docs/moving-in.md#bring-in-what-you-have-answered-too) have every step.

**Before you rely on it**

- This was tried with an invented Business, invented owners and played mailboxes, never with a real handover or a real mailbox, and without a real agent reading the result.
- **Hand HappyToHelp over before the earlier owner leaves.** If they are gone and cannot recover their account, nobody else can do it.
- HappyToHelp compares words and not what they mean, so it can point your agent to the wrong earlier answer, or to none.
- Nobody is told yet that a draft waits. You see it when you open the ticket.

**Coming from an older version**

You can go straight to 0.4.138. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.138/CHANGELOG.md).

**You can undo**, to 0.4.137 on the same stores. The update itself sends nothing to a customer and reads no more of your mail than before.

### Upgrading from 0.4.137

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.138 on the same stores. **From 0.4.137 there is no migration.** There is no new setting on the Worker, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.138/CHANGELOG.md) name them, and the other steps there hold too.

Refresh tool discovery with `tools/list`. There is no new tool and no permission changed. These hold more than before:

- **`happytohelp.conversations.list`:** each of `followed_mailboxes` has `answered_mail`. While it is false, mail that people there have answered is not here. Suggest to the owner to turn it on. Do not count on it.
- **`happytohelp.conversations.read`:** `ticket.answered_before` names up to three tickets with an answer to something like it. Read them before you draft, and tell no customer about another.
- **`happytohelp.conversations.note`** takes `replaces`, the id of an earlier note of yours on that ticket. `happytohelp.notes.read` marks the old one `replaced`.

**The Business has a new owner?** The present owner of HappyToHelp accepts them first, at `/agents/business-owner`, and then the new owner's agent pairs HappyToHelp again: [When your Business has a new owner](https://github.com/just-every/run-happytohelp/blob/v0.4.138/docs/AGENT-DOOR.md#when-your-business-has-a-new-owner). The owner check answers 403 `business_owner_changed` until then.

### Returning to 0.4.137

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.137 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **A Business that changed hands here** stays with its new owner, and the earlier one still gets nothing. But the Business's owner check fails on 0.4.137 until you set `H2H_SETUP_OWNER_EMAIL` to the new owner's address. If you accepted a new owner and their agent has not paired HappyToHelp yet, 0.4.137 takes no settings from any Business. Pair it after you are back on 0.4.138.
- **Answered mail that came in** stays, as solved tickets. 0.4.137 brings in no more of it. When you start 0.4.138 again, your choice for each mailbox still stands.
- **A replaced note** stands beside the newer one again, without a mark. The mark is back with 0.4.138.

**Back to a version older than 0.4.137, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.138/CHANGELOG.md) too, with the Worker you recorded. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

## 0.4.137 — 2026-12-25

If you keep Zendesk or Freshdesk, what somebody of your team said once now reaches the next customer who needs it, in whatever way they said it. Until now several kinds of correction never reached your agent.

**What is new**

- **Your reason for a no.** When you say no to an answer and write why, your agent finds the reason beside your no in its list, also when it works for another customer. Until now it read only that you said no.
- **What your team notes among themselves.** A private note such as “Never put raw meat in the freezer” was seen by nobody but the readers of that ticket. When your agent searches earlier tickets, it now gets such notes too, also from tickets that nobody has answered yet. They come marked as private, and your agent is told never to quote or mention one to a customer.
- **An answer somebody writes by hand.** When a teammate answers in words of their own instead of using the draft, your agent now sees both side by side and can keep a rule from it. Until now that worked only for a draft with small changes.
- **The best match first.** A search shows up to eight tickets instead of three, so what you told one customer is found behind newer tickets on the same subject.
- **Your reason in HappyToHelp's own inbox.** If you answer customers here, the reason also stands on the ticket and in the list of tickets you answered.
- **A pause holds again.** If your Business stopped this HappyToHelp for good and you then started the built-in AI again by hand, a later pause from your Business did not stop it. Now it does.
- **What else ends is said before you decide.** When you let your Business only ask and not enter, the next version of the `rer` command can print what else ends then, such as the secret of your chat widget. Until now that stood only on the page **Agents**.

**What stays**

- A private note starts no agent. Each start costs you money, and most notes are not meant for it.
- What should always count belongs under **Rules for the answers** on the page **Your help desk**. Your agent gets those rules with every ticket.

[The guide](https://github.com/just-every/run-happytohelp/blob/v0.4.137/docs/keep-your-desk.md#limits) says what is searched and what is not.

**Before you rely on it**

- This was tried with invented tickets on stand-ins for Zendesk and Freshdesk, never with a real one, and without a real agent reading the result.
- That a private note is not quoted is an instruction to your agent and not a lock. If your team writes things there that no customer may ever learn, read your agent's answers before they go out.
- HappyToHelp compares words and not what they mean. In Freshdesk it finds a note by the subject and first message of its ticket, not by the note's own words.
- Reasons and answers written by hand are kept as long as their ticket is: until 7 days after nobody waits there any more.

**Coming from an older version**

You can go straight to 0.4.137. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.137/CHANGELOG.md).

**You can undo**, to 0.4.136 on the same stores. The update itself sends nothing to a customer and writes nothing in your help desk.

### Upgrading from 0.4.136

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.137 on the same stores. **From 0.4.136 there is no migration.** There is no new setting, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.137/CHANGELOG.md) name them, and the other steps there hold too.

Refresh tool discovery with `tools/list`. There is no new tool and no permission changed. These answers hold more than before:

- **`happytohelp.outside_desk.list`:** `owner_note` on a `no` under `owner_answers` is the owner's reason. `corrections` also holds answers that a person wrote in words of their own, and `how` says which kind each is: `changed` or `own_words`. `happytohelp.outside_desk.learn` takes both.
- **`happytohelp.outside_desk.earlier`:** up to eight tickets by words, the best match first, and `private_notes` with what teammates wrote to each other there. Never quote or mention a note to a customer. Its ticket's number counts in `rests_on`.
- **`happytohelp.conversations.read` and `happytohelp.conversations.list`:** `owner_note` under `ticket.asked_owner` and `owner_answers`.

If your own instructions tell an agent to look at the first ticket only, or that private notes are never shown, change them. [Answer in the desk the company keeps](https://github.com/just-every/run-happytohelp/blob/v0.4.137/docs/AGENT-DOOR.md#answer-in-the-desk-the-company-keeps) has the rest.

**The built-in AI.** Where a Stop detached this HappyToHelp for good and somebody chose a mode since, a pause that the Business signs after that choice now holds the AI. If somebody went on with AI after such a Stop on 0.4.135 or 0.4.136 while an older signed pause still stands, AI is off once after the update. The AI page says why, and choosing a mode starts it again.

### Returning to 0.4.136

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.136 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **The reasons, the private notes and the answers written by hand** are no longer shown to your agent. Nothing of them is lost: when you start 0.4.137 again, they are there for as long as their tickets are kept.
- **A draft that names a ticket for its private note** stays as it is. 0.4.136 takes the number for an earlier answer.
- **The built-in AI goes on through a later pause** again, if somebody restarted it after a Stop for good. Set it to Off on the AI page when you want it off.

**Back to a version older than 0.4.136, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.137/CHANGELOG.md) too, with the Worker you recorded. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

## 0.4.136 — 2026-12-25

If you keep Zendesk or Freshdesk, your team now finds one short private note on a ticket and can use it at a glance: the open question in one line, the reply to send, and one line that says what it rests on. Until now an open point left two notes, and the longer one repeated the question.

**What is new**

- **One note.** It reads like this:

  > Open question: Ask Grace: does order 8471 go with today’s pickup?
  >
  > Draft from HappyToHelp:
  > Hello Clara, I am checking whether your parcel leaves today and write to you this afternoon.
  >
  > Rests on ticket #2172. The customer does not see this note.

  On the tickets we tried, a ticket with an open question had about half as much to read. Nothing in them is cut off.
- **The question says whom to ask.** Whoever watches the desk is often not the one who knows. Your agent is told to begin with a name that it found in your rules or earlier answers, or else with whose work it is.
- **No name under a draft.** Whoever sends it signs it.
- **Your own rule goes first.** If you want a signature or another habit, write it under **Rules for the answers**, for example “Sign every draft with: The counter team”.
- **Your agent looks into the mailbox once more.** If people answer from Gmail, Microsoft 365 or another mailbox that HappyToHelp only reads, that one conversation is looked at again just before a draft or a private note is saved. If a colleague answered a moment ago, nothing is saved, and your agent reads the ticket again.

**What stays**

- With no earlier answer to rely on, the note says so: “No earlier answer behind this: check it.”
- If your agent asks first and writes the reply later, the question keeps its own note, and the draft only says that it is still open.
- Notes that already stand on your tickets stay as they are.

[The guide](https://github.com/just-every/run-happytohelp/blob/v0.4.136/docs/keep-your-desk.md#the-private-note) shows the note and explains each line.

**Before you rely on it**

- This was tried with invented tickets on stand-ins for Zendesk, Freshdesk, Gmail and Microsoft 365, never with a real one.
- The words of a question and a reply come from your agent. HappyToHelp asks it to be short and to name whom to ask, and cannot force it. If a note is too long for you, say so in a rule.
- If the mailbox does not answer at that moment, the draft is saved and your agent is told that nobody could check.

**Coming from an older version**

You can go straight to 0.4.136. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.136/CHANGELOG.md).

**You can undo**, to 0.4.135 on the same stores. The update itself sends nothing to a customer and writes nothing in your help desk.

### Upgrading from 0.4.135

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.136 on the same stores. **From 0.4.135 there is no migration.** There is no new setting, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.136/CHANGELOG.md) name them, and the other steps there hold too.

Refresh tool discovery with `tools/list`. There is no new tool and no permission changed.

**`happytohelp.outside_desk.draft` leaves one note.** Give `question` beside `content` in one call when something is missing. Until now that was refused, and an agent made two calls. If your own instructions say to ask first and by itself, change them, or a ticket gets two notes again. `question` without `content` still leaves a note that only asks. `rests_on` is needed with `content` as before. Begin the question with whom to ask, and write no name under the reply, unless a rule of the owner says otherwise. A newer reply carries the open question on; `takes_back` ends it. [Answer in the desk the company keeps](https://github.com/just-every/run-happytohelp/blob/v0.4.136/docs/AGENT-DOOR.md#answer-in-the-desk-the-company-keeps) has the rest.

**`happytohelp.conversations.draft` and `happytohelp.conversations.note`,** on a ticket whose `other_desk.source` is `mailbox`, can now answer `revision_conflict` because somebody wrote or answered in the mailbox since it was last read. Nothing was saved. Read the ticket again after about two minutes and decide afresh. `mailbox_note` in the result says that the mailbox did not answer, so nobody could check.

### Returning to 0.4.135

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.135 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **Notes stay on the tickets** as they are. 0.4.135 takes a note with a question above its reply for an ordinary draft: it does not list that question under `questions`, and the next draft does not repeat it. The question still stands in the note, so look at the open ones first. When you start 0.4.136 again, it knows them again.
- **An agent asks and drafts in two calls again.** 0.4.135 refuses `question` beside `content`.
- **A mailbox is not looked at again** before a draft is saved.

**Back to a version older than 0.4.135, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.136/CHANGELOG.md) too, with the Worker you recorded. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

## 0.4.135 — 2026-12-25

**Stop and Pause now also stop HappyToHelp's own AI.** Until now they stopped the agents that connect to it, but not the assistant that is built in. It went on answering customers. That was a fault, and it is in every version from before 0.4.135.

**What is new**

- **One press stops both.** Stop in your Business, a pause it signs, and **Pause agents** in HappyToHelp now hold the built-in AI too. It answers no customer, offers no help, mails nobody, reads no new ticket for triage and writes no draft. An answer that is being written at that moment is thrown away.
- **Drafts wait too,** also the ones a teammate asks for. The ticket says so in one sentence.
- **No message is lost.** What customers write meanwhile waits with your team, as with AI replies off.
- **It says why AI stands still.** The AI page and Setup name the reason and what starts AI again.
- **Resume brings back the mode you had chosen, and takes up who still waits.** A customer who wrote last, whom nobody has answered and whose ticket is not solved, gets one answer. That holds for chats and for email tickets the assistant is on. If AI only drafts for your team, there is one draft instead. If AI is off, nothing happens. Your daily limits count.

**Know this before you press Resume:** with **Send automatically** on, AI then writes to everybody who still waits. If you would rather answer them yourself, choose **Draft for my team** or **Off** on the AI page first. You can do that during the stop.

**What stays**

- Turning AI replies off and on yourself works as before: what came meanwhile is not answered later.
- A signed rule that has run out is no stop, and without a Business nothing changes until you press Pause.
- Receipts, solved notices, surveys, the away message and workflow emails are not AI. They have [their own switches](https://github.com/just-every/run-happytohelp/blob/v0.4.135/docs/AGENT-DOOR.md#control-automatic-customer-notices).
- Your Business's rule on messages to customers holds the built-in AI also where your Business may only ask. When that rule ends, choose **Send automatically** yourself.

[The guide](https://github.com/just-every/run-happytohelp/blob/v0.4.135/docs/AGENT-DOOR.md#pause-and-stop-hold-the-built-in-ai-too) has the details.

**Until you have updated:** if you stop or pause your agents on an older version, also set **AI replies** to **Off** on the AI page.

**Before you rely on it**

- This was tried with invented customers and a stand-in for the AI provider, never with a real company or a real mailbox.
- An evaluation run finishes the case it is at before it waits. The search index of your articles and the key check in Setup go on, because neither writes to anybody.

**Coming from an older version**

You can go straight to 0.4.135. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.135/CHANGELOG.md).

**You can undo**, to 0.4.134 on the same stores. If your agents are stopped at that moment, read first what that does to AI replies.

### Upgrading from 0.4.134

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.135 on the same stores. **From 0.4.134 there is no migration** and no new setting. Never let both versions serve at the same time.

**If agents are stopped or paused when you update,** the built-in AI goes off within a minute and says why. When agents go on, the mode from before comes back and AI takes up customers who wrote since the update. **If a Stop of the Business has detached this HappyToHelp for good,** no Resume can come: AI goes off and stays off until somebody chooses a mode on the AI page. Tell the owner.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.135/CHANGELOG.md) name them, and the other steps there hold too.

Refresh tool discovery with `tools/list`. There is no new tool and no permission changed. After a Resume, do not turn AI replies on again: the mode from before comes back by itself, and AI takes up who still waits. A customer it has answered then no longer needs a reply from you, so read the ticket again before you write.

### Returning to 0.4.134

**First, if agents are stopped or paused right now:** 0.4.134 does not hold the built-in AI. On the way back it finds AI replies **Off** and leaves them off, also after Resume. Choose the mode on the AI page there when AI may write again. If you stop or pause agents on 0.4.134 later, set AI replies to **Off** yourself.

Settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.134 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **Customers who waited are not taken up by 0.4.134.** If you go back during a stop or in the first minutes after Resume, look through **Unassigned** and **With AI** for who still waits.
- **When you start 0.4.135 again,** it goes on from what it finds. If agents are still stopped, AI stays off. If they run and nobody chose a mode in between, the mode from before the stop comes back and AI takes up who still waits from that time.

**Where a Business may only ask, never go back further than 0.4.131.** The steps under **Returning to 0.4.133** say why.

**Back to a version older than 0.4.134, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.135/CHANGELOG.md) too, with the Worker you recorded. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

## 0.4.134 — 2026-12-25

Your Run Edit Run Business may now ask in HappyToHelp, and not enter, if you choose so. Then nothing it signs can open HappyToHelp, or the Zendesk or Freshdesk you keep, or loosen your rules, whoever holds its signing key. As installed, nothing changes: your Business enters as before until you choose.

**This is about what your Business signs.** While it can still use your Cloudflare account, Run Edit Run can read what HappyToHelp stores there, and undo this choice. To end that, take its permission back in Cloudflare. You also still run software that we write, and take its updates from us.

**What is new**

- **One command turns it on, and one turns it off.** `pnpm run business-access ask`, in the folder you deployed from, with the Cloudflare credentials that deployed it. It works with the rer that HappyToHelp brings. Before it changes anything it checks that you can still sign in without your Business. Later deploys keep it. `pnpm run business-access enter` ends it.
- **What your Business still gets:** how many requests wait, a list of what agents did, without names or text, and Stop. Its rules can only make yours stricter.
- **Your own agent can answer customers.** With the choice on, `/agents/keys` offers **Look, work and ask**. Such a key writes answers here and in the desk you keep. Each one waits for your yes under **Agents**.
- **Or your own rule lets answers go.** Choose **Allow** for **Sending outside the company**, and nobody reads an answer before the customer does. An answer that decides about money, or names a sum that is in no published help article, still waits. Only a rule that you save in HappyToHelp after you turned this on counts. Nothing your Business signs can let an answer go.
- **The page Agents says it all** under **What your Business can do here**: what it cannot do, what it can, and what the choice does not cover.

**When you turn it on**, everybody signs in once more, and every agent key, pass, connected app, paired computer, open request, lasting yes and saved rule from before ends. Your team, passwords, passkeys, API tokens, webhooks, connections, workflows and AI instructions stay: look through them yourself. Replies that were scheduled are taken back: schedule them again. **The chat widget gets a new secret.** If your website signs your customers in to the chat, copy the new one from Settings, Chat widget, to your website: until then those customers cannot chat. Do it before you connect a mailbox or a help desk, if you can. The guide goes through it step by step: [Let your Business ask, and not enter](https://github.com/just-every/run-happytohelp/blob/v0.4.134/docs/AGENT-DOOR.md#let-your-business-ask-and-not-enter).

**What does not work yet**

- **Answering on Today, with the words of a request,** under this choice. That is `ask-with-words`, and it needs the helper of rer 0.2.284 and a Business that knows it. Until you have both, the words go nowhere and you answer in HappyToHelp, under **Agents**.
- **Mail through Run Edit Run.** The command refuses while your customers' mail runs through it, because that would stop.

**Before you rely on it**

- **A version older than 0.4.134 does not know the choice and lets your Business in again**, with its next signed rules. The same holds for a rollback in Cloudflare to a deployment from before you chose it. **Never go back further than 0.4.131 with the choice on:** on 0.4.130 or older your Business can read again and may go on showing that it may only ask. Run `pnpm run business-access enter` first, or stop at 0.4.131.
- It was tried with invented data, a played Cloudflare account and a stand-in Business, never with a real company.
- You can use **Apply** on Today with HappyToHelp 0.4.128 or newer. A request to which you said yes on an older version, or just before an update, and nothing happened, you decide alone, under **Agents** in HappyToHelp. If you go back to a version older than 0.4.128, the old warning about **Apply** holds again.

**Coming from 0.4.132 or older**

You can go straight to 0.4.134. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.134/CHANGELOG.md).

**You can undo**, to 0.4.133 on the same stores. If your Business may only ask, read first what that does to it: it can enter again.

### Upgrading from 0.4.133

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Apply `386_business_asks.sql` once, after 385, then start 0.4.134 on the same stores. It makes one empty table and one view, changes no row and needs no backfill. Never let both versions serve at the same time.

**From 0.4.133, 0.4.132, 0.4.131, 0.4.130 or 0.4.129** that is the only migration. From 0.4.132 or older, the steps under **Upgrading from 0.4.132** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.134/CHANGELOG.md) hold too: a request to write to a customer that waits is asked again. **Straight from 0.4.128, 0.4.127 or 0.4.126:** apply `385_session_renewal.sql` first, once, after 384. The steps under **Upgrading from 0.4.129** there hold too.

**There is one new secret, and it is optional:** `RER_BUSINESS_ACCESS`. Do not make it by hand. `pnpm run business-access ask` sets it after its checks, `enter` removes it, and later deploys keep it. While it is not there, a Business enters as before and nothing else changes.

Refresh tool discovery with `tools/list`. There is no new tool, and an agent of a Business needs no new permission.

**Where the owner turns it on:** every pass and key from before answers `401`, or `403 business_may_only_ask` for a pass of the Business. Ask the owner for a new key at `/agents/keys`. **Look, work and ask** also holds `happytohelp.conversations.reply` and `happytohelp.outside_desk.answer`. A call that waits for the owner is repeated with the same idempotency key, as before. Do not ask your Business for a permission.

### Returning to 0.4.133

**First, where a Business may only ask:** 0.4.133 does not know that choice. Your Business can enter again there, with its next signed rules, also when `RER_BUSINESS_ACCESS` stays on the Worker. Tell the owner first: the choice is then off. If that is not right for them, stay on 0.4.134.

**From there, never go back further than 0.4.131.** On 0.4.130 or older, what the Business signs opens your customers' words again, and the Business may not notice: it can go on showing that it may only ask. If you came from 0.4.130 or older, go back to 0.4.131 or newer, or run `pnpm run business-access enter` first.

Settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.133 Worker and bindings over the same stores and refresh tool discovery. No statement is needed. Keep migration 386 and its ledger entry, and never apply it again: when you return to 0.4.134, only the Worker changes.

- **A Look, work and ask key goes on in 0.4.133 until the next signed rules of your Business arrive.** It reads and works there, and answers no customer.
- **Scheduled answers that the owner's own rule let go** may not be sent in 0.4.133. Look at each one that waits before you go back.
- **When you start 0.4.134 again with the secret still there**, your Business may only ask again. If its signed rules arrived in between, everybody signs in once more, and every key, pass, paired computer and rule ends as on the first day, and the chat widget gets a new secret again. If you are not sure that they did, run `pnpm run business-access enter` and then `ask`.

**Back to 0.4.132 or older, if you came straight from there** (where a Business may only ask, no further than 0.4.131, see above): follow **Returning to 0.4.132** under 0.4.133, and what stands under each older version, in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.134/CHANGELOG.md), with the Worker you recorded. Keep migrations 385 and 386 and their ledger entries.

Never replay jobs, approvals or provider requests.

## 0.4.133 — 2026-12-25

The email you approve is now the email your customer gets. Until now, two lines and a signature stood on an email from your AI agent that the request did not show you. Now you see all of it before you say yes, and you decide what those lines say.

**What is new**

- **You approve the whole email.** The request shows the sender, the subject, the lines above your agent's words, the words, the signature and every link, and also the formatted email as your customer sees it. The same code makes the request and the email. Your Business is given the same text for Today.
- **If the email changes, you are asked again.** Change a name, a line, a signature or a sender while a request waits, and your yes to it sends nothing. An email that you approved and that has not left yet stops too. Your agent then shows you the new one.
- **You decide about the two lines.** Above each of these emails stand a name and “This reply was written by an AI assistant.” Under **Settings → Email → Email your AI agent writes** you can change each of them or leave it out. If you choose nothing, the line about AI stays. Some countries require that customers are told about AI: check what holds for you.
- **Nobody is said to have read what they did not.** You can write, for example, “Written with an AI assistant, read and approved by Tamsin”. That stands only on emails that the person who saved it approved. Every other one keeps the plain line.
- **Email that you turn on later really turns on.** If HappyToHelp was set up with email off and you then added a mail provider, nothing was sent and nothing said why. Now the command that adds the provider stops and names the one line to change, and Settings says it too. If you turned email off on purpose, it stays off.
- **Read a Gmail mailbox without sending.** [One page](https://github.com/just-every/run-happytohelp/blob/v0.4.133/docs/gmail-read-only.md) has every step, at Google and in HappyToHelp.

**What changes for you with this update**

- **The name on top is now your company's.** Until now it was the name that your agent signed in with, which could be the name of a computer.
- **Requests to answer or write to a customer that wait during the update must be asked again.** They showed only your agent's words. A yes to one sends nothing and says why.
- A reply that you already approved for a later time leaves then, as before, with your company's name on top.

**Before you rely on it**

- This was tried with invented mail and a played mail provider and Google, never with a real one. The steps at Google follow Google's own help pages of 25 December 2026.
- If you keep Zendesk or Freshdesk, that desk adds its own frame to an answer, such as its signature. HappyToHelp cannot show you that part.
- HappyToHelp's own assistant, which answers without your agent, goes on saying that it is AI.
- With HappyToHelp 0.4.128 or newer, you can use **Apply** on Today again. A request to which you said yes on an older version, or just before an update, and nothing happened, you decide alone under **Agents** in HappyToHelp. Below 0.4.128 the old warning holds again.

**Coming from 0.4.131 or older**

You can go straight to 0.4.133. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.133/CHANGELOG.md).

**You can undo**, to 0.4.132 on the same stores. The update itself sends nothing to a customer.

### Upgrading from 0.4.132

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.133 on the same stores. **From 0.4.132, 0.4.131, 0.4.130 or 0.4.129 there is no migration.** There is no new setting that you must make, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from 0.4.128, 0.4.127 or 0.4.126:** do the same, and apply `385_session_renewal.sql` once, after 384, before you start 0.4.133. It is the only migration from each of them. The steps under **Upgrading from 0.4.129** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.133/CHANGELOG.md) hold too.

Refresh tool discovery with `tools/list`. There is no new tool and no permission changed.

**Tell the owner**, once: above your emails now stands the company's name and not yours, with “This reply was written by an AI assistant.” as before. Under **Settings → Email → Email your AI agent writes** they can change either or leave it out.

**Requests that wait.** A yes to a `happytohelp.conversations.reply` or `happytohelp.conversations.start` that was asked on an older version ends as `approval_evidence_changed` and sends nothing. Ask again with the same words and a new `idempotency_key`. The same happens from now on whenever the sender, a line, the signature or the subject changes before the yes. After the yes, an email that would leave otherwise stops: `email_status` says `mail_changed`, and a scheduled reply is `cancelled` with the reason. [The email the owner approves](https://github.com/just-every/run-happytohelp/blob/v0.4.133/docs/AGENT-DOOR.md#the-email-the-owner-approves) has the rest.

**Read** `email.above_your_words` in `happytohelp.integrations.read` before you write. It has the lines that HappyToHelp puts above your words, `null` for one that the owner left out. Do not write them yourself.

**If you deploy it, and email was off from set-up:** a `--set-secret` list that names `MAIL_PROVIDER` without `MAIL_MODE` is now refused before anything changes, and the refusal names the command or the line that turns sending on. Where the Worker already holds the provider, ask the owner whether customers may get email from it. If yes, run `rer deploy --environment production --set-secret MAIL_MODE=own`, or `=rer` for the sender of a Business. The update itself turns nothing on. [Turn email on after setup](https://github.com/just-every/run-happytohelp/blob/v0.4.133/docs/email.md#turn-email-on-after-setup) goes through it.

### Returning to 0.4.132

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.132 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **The lines go back too.** On 0.4.132 every email from an agent again has the name that the agent signed in with and “This reply was written by an AI assistant.”, whatever the owner chose, and the request does not show them. Tell the owner before you go back.
- **Requests that wait** for a yes to an answer or a first message are refused once and must be asked again.
- **The owner's choice of lines** stays in the database, but saving other workspace settings on 0.4.132 can remove it. Look at it when you start 0.4.133 again.

**Back to 0.4.131 or older, if you came straight from there:** follow **Returning to 0.4.131** under 0.4.132 in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.133/CHANGELOG.md), with the Worker you recorded. It says what each older version needs. Keep migration 385 and its ledger entry.

Never replay jobs, approvals or provider requests.

## 0.4.132 — 2026-12-25

You keep Zendesk or Freshdesk, and you have no Run Edit Run Business? Your own agent can now work there too, with a key that you make yourself. It lists who waits, reads a ticket, finds how you answered before and leaves a private note. A person in your team sends it.

**What is new**

- **A key of your own opens the desk you keep.** Make it on the page `/agents/keys`. **Look only** lists who waits, reads tickets and finds earlier answers. **Look and work** also leaves private notes. No key answers a customer in this version, whatever your rules say.
- **You can begin without any email.** If HappyToHelp sends no mail and no Business deployed it, the one-time link from `rer signin` now lets the owner set the first password. Until now such an owner could open the inbox and got no further: a password, rules for agents and a key each asked for an email that never came. With the password you sign in, set your rules and make the key.
- **A new message can start your agent.** A program that you run asks HappyToHelp with the same key who waits, in your desk too. HappyToHelp starts nothing by itself and brings no such program. Without one, ask your agent to look, or let it look on a timer.
- **The guide starts with this way.** [Keep your help desk](https://github.com/just-every/run-happytohelp/blob/v0.4.132/docs/keep-your-desk.md#with-your-own-key-without-a-business) goes through all of it, from installing to stopping, and says who can read your customers' mail.

**If you already made a key**

It goes on as before and does not open the desk you keep. The page says so beside it. Make a new key, give it to your agent and stop the old one.

**Who can read your customers' mail**

Without a Business, nothing that Run Edit Run signs opens your HappyToHelp. You still run software that we write, in your own Cloudflare account, and you take its updates from us. HappyToHelp holds the key to your desk and can do there what the person who connected can do. What your agent reads goes to the provider of its model.

**With a Run Edit Run Business**

Nothing changes. Your agent gets in through your Business as before, and it can still send an answer after your yes. You can use **Apply** on Today again: the Business has had its half of the repair since 25 December 2026, and it goes with HappyToHelp 0.4.128 or newer. One kind of request you still decide alone, under **Agents** in HappyToHelp: one to which you said yes on an older version, or just before an update, and nothing happened. Look first at what became of it. If you go back to a version older than 0.4.128, the old warning about **Apply** holds again.

**Before you rely on it**

- HappyToHelp was tried with invented mail and played desks, never with a real Zendesk or Freshdesk account.
- Whoever holds your Cloudflare account can set the first password of an owner who has none. If you install HappyToHelp for somebody else, let that person open the first link. Once there is a password, no such link changes it.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan and needs R2 for its files. It is untried on the free one.

**Coming from 0.4.130 or older**

You can go straight to 0.4.132. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.132/CHANGELOG.md).

**You can undo**, to 0.4.131 on the same stores. Nothing is sent to a customer by the update, and tickets, settings, lasting yeses and scheduled replies stay as they are.

### Upgrading from 0.4.131

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.132 on the same stores. **From 0.4.131, 0.4.130 or 0.4.129 there is no migration.** There is no new setting to make, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from 0.4.128, 0.4.127 or 0.4.126:** do the same, and apply `385_session_renewal.sql` once, after 384, before you start 0.4.132. It is the only migration from each of them. The steps under **Upgrading from 0.4.129** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.132/CHANGELOG.md) hold too.

Refresh tool discovery with `tools/list`. There is no new tool. For an agent of a Business no permission changed.

**For an agent with a key of the owner:** a key made from now on holds `happytohelp.outside_desk.list`, `.read`, `.earlier` and `.report`, and with **Look and work** also `.draft` and `.learn`. A key from before keeps what it had: those calls answer `403 insufficient_scope`, and `happytohelp.outside.list` names no ticket of the kept desk. Ask the owner for a new key at `/agents/keys`. No key holds `happytohelp.outside_desk.answer`.

**For the program that starts the agent:** with a new key, `happytohelp.outside.list` also names who waits in the kept desk, and `happytohelp.conversations.list` with `{"needs_reply":true}` and nothing else has `kept_waiting`.

**For an installation without mail and without a Business:** the one-time link of `rer signin` or `node scripts/hosted-signin.mjs` opens **Profile → Security** while the owner has never proven who they are. There it sets the first password within 15 minutes. Let the owner open that link.

### Returning to 0.4.131

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.131 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **An owner's own key no longer opens the kept desk.** Its other tools go on. The desk stays connected and is looked at as before, and notes that are there stay. When you start 0.4.132 again, a key made with it opens the desk again.
- **A first password that was set stays** and works in 0.4.131. An owner without mail who has none yet cannot set one there.

**Back to 0.4.130 or older, if you came straight from there:** follow **Returning to 0.4.130** under 0.4.131 in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.132/CHANGELOG.md), with the Worker you recorded. It says what each older version needs. To 0.4.128, 0.4.127 and 0.4.126 that is one statement that ends long sign-ins. Keep migration 385 and its ledger entry.

Never replay jobs, approvals or provider requests.

## 0.4.131 — 2026-12-25

A private note no longer deletes the reply that you saved. Your agent can look for waiting customers every 30 seconds without using up your database's daily allowance. And it is asked far less often to read its own harmless sentences again.

**What is better**

- **A private note leaves your draft alone.** If you had saved a reply and your agent then wrote a private note on the same ticket, your reply was gone. Now a note by an agent never touches a saved draft. A note that you write yourself uses up only what you had saved in the note box, not your reply.
- **Looking costs nothing when nobody waits.** Each time your agent asked whether somebody waits, HappyToHelp wrote 13 rows to its database, or 22 when your Business sent the agent. Every few minutes, day and night, that was a good part of what Cloudflare's free plan allows. Now a look that finds nobody writes nothing. It is therefore not in **Activity** either, and does not count toward a daily limit you set for your agent. A look that finds somebody is recorded as before.
- **Fewer needless second looks at money.** Before a reply that may give, promise, refuse or change money, HappyToHelp stops your agent once and asks it to read the reply again. It also did that for ordinary sentences such as “This changes that invoice only”. In a trial, 30 of 44 ordinary replies were stopped that way. Of the 42 sentences that caused it, one is still stopped. The rules that you set for money, and what needs your yes, have not changed.
- **Add mailbox asks: Live mail or Read only?** Neither is chosen for you any more. **Live mail** lets HappyToHelp send and receive. With **Read only** you keep answering in that mailbox.
- **It says before you begin that you must confirm it is you.** Connecting a mailbox ends with your password or an emailed sign-in link. If you can give neither yet, the form says so first, and not after your work at Google or Microsoft.
- **An invitation shows the real role.** A Collaborator was told that they were invited as Owner. They never had an owner's rights, only the word was wrong.

**Prepared, and without effect yet**

HappyToHelp can now prove to your Business that an answer about its owner comes from this very installation, and it says whether the owner can sign in without an agent. This does nothing until your Business and `rer` 0.2.284 have their part of it. There is nothing for you to do, and it changes nothing about who can reach your Cloudflare account. [Who can read customer mail](https://runeditrun.com/business/details#who-can-read) says who can.

**Before you answer several requests at once from your Business**

The warning of 0.4.128 still holds. If a request comes back to which you already said yes, do not use **Apply** on Today while it is there. [What to do when a request comes back](https://runeditrun.com/business/details#returned).

**Before you rely on it**

- The money check compares words, in English. It still asks about some harmless sentences, more often when they use wordings that we did not try. Some sentences about money it never caught, and still does not, such as “Your balance is now zero.” It is a second look for your agent and no lock: what your agent may promise is what your rules say.
- HappyToHelp was tried with invented mail and played providers, never with a real Gmail, Microsoft 365, Zendesk or Freshdesk account.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan and needs R2 for its files. It is untried on the free one.

**More to read:** [check which version you have](https://runeditrun.com/business/details#version), [disconnect a desk or a mailbox](https://runeditrun.com/business/details#take-back), and [delete the copy of your mail](https://runeditrun.com/business/details#leave-mailbox).

**Coming from 0.4.129 or older**

You can go straight to 0.4.131. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.131/CHANGELOG.md).

**You can undo**, to 0.4.130 on the same stores. Nothing is sent to a customer by the update, and tickets, settings, lasting yeses and scheduled replies stay as they are.

### Upgrading from 0.4.130

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.131 on the same stores. **From 0.4.130 or 0.4.129 there is no migration.** There is no new setting to make, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from 0.4.128, 0.4.127 or 0.4.126:** do the same, and apply `385_session_renewal.sql` once, after 384, before you start 0.4.131. It is the only migration from each of them. The steps under **Upgrading from 0.4.129** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.131/CHANGELOG.md) hold too, also from 0.4.129: an agent that answers in a kept Zendesk or Freshdesk gives each rule as `{id, part}`, and takes back answers that `owner_answers` calls `overtaken`.

Refresh tool discovery with `tools/list`. There is no new tool, no new permission, and no field of `happytohelp.conversations.reply` changed.

**For the program that starts the agent:** you can call `happytohelp.outside.list` every 30 seconds. An answer that names nobody writes nothing to the database. The limit of calls a minute holds as before.

**For the agent:** you no longer need to write a private note before the draft. A note leaves a saved reply where it is, in either order. `money_look_again` comes less often, and means the same when it comes: read the quoted sentence, then send the call again as the answer says.

**`RER_OWNER_PROOF_SECRET`** is an optional secret that `rer` 0.2.284 or newer will set with the other values of the pairing. Do not make one yourself. Without it HappyToHelp works as before. With a value that is not in the right form, it answers the Business's question about the owner with an error.

### Returning to 0.4.130

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.130 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **A private note deletes a saved reply again**, also when an agent writes it. Let the agent write its note before the draft.
- Every look for waiting customers is written to the database again. Let the program ask less often.
- `money_look_again` comes as often as before.
- 0.4.130 sends no proof about its owner. A `RER_OWNER_PROOF_SECRET` that was set stays there unused.

**Back to 0.4.129 or older, if you came straight from there:** follow **Returning to 0.4.129** under 0.4.130 in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.131/CHANGELOG.md), with the Worker you recorded. It says what each older version needs. To 0.4.128, 0.4.127 and 0.4.126 that is one statement that ends long sign-ins. Keep migration 385 and its ledger entry.

Never replay jobs, approvals or provider requests.

## 0.4.130 — 2026-12-25

In the Zendesk or Freshdesk you keep, HappyToHelp now sees a new message within about a minute, or within seconds with the webhook. So your agent's draft can be on the ticket before a teammate opens it. And your agent finds what your team told another customer this morning, also when that ticket is still open.

There is no hurry to take this version. Take it at your next regular update.

> **Before you answer several requests at once from your Business:** the warning of 0.4.128 still holds. Until Run Edit Run confirms a matching Business, do not use **Apply** on Today while a request is there to which you already said yes and nothing happened. Decide that one alone, as **Which Business goes with it** below says. Everyone else can use **Apply** as usual.

**What is better in the desk you keep**

- **A much shorter wait.** HappyToHelp looked at your desk every five minutes, and its search learns of a new message some minutes late. Now it looks every minute, and asks for the list of what changed last instead of the search. Three messages of our trial were seen after 133, 357 and 176 seconds. Played again with this version, they were seen after 13, 57 and 56.
- **With the webhook, seconds.** Your desk's own message now starts the look at that ticket, about ten seconds later. If the webhook falls silent, you wait a minute, and no longer up to an hour. If you made the address before, there is nothing to change.
- **Your other apps keep their share.** A quiet hour takes about 65 requests of your desk's allowance. HappyToHelp reads how much of it is left, slows down by itself, and waits when your desk asks it to. [What it uses on each plan](docs/keep-your-desk.md#how-soon-it-sees-a-new-message).
- **Answers from this morning.** A public answer of your team on a ticket that is still open or pending now counts as an earlier answer. The note on the new ticket then says “which was still open or pending”, so you check whether it still holds. Private notes and customers' words are never taken for an answer.
- **The customer's own earlier tickets**, whatever they were about, are now found in Zendesk too. In Freshdesk, the customer's first message is compared as well as the subject.
- **One current draft.** In Freshdesk, HappyToHelp deletes its own older drafts that nobody used or changed. Zendesk does not allow that, so there the new draft says that it takes their place.
- **A question looks like a question.** When your agent needs something only your team knows, it leaves a question in a note of its own, which cannot be mistaken for a reply. A draft written while the question is open says so first.
- **A draft names the words of your rule that it uses**, not the start of the rule.

**What you see in HappyToHelp**

- The **Agents** page shows what your agent did, and counts how often it only looked. Every call is one click away.
- A line on the **Agents** page says “with exceptions” only where another of your rules really gives something else. If you chose **Block** and nothing departs from it, it now says plain **Block**.
- **Your help desk** counts questions to your team on their own. While your agents are paused, it says from when on nothing is counted.

**What an agent can now do**

- `happytohelp.outside_desk.earlier` gives `status` and `customer_wrote_since` with each answer, and in `coverage.answered_lately` up to twelve other tickets that were answered lately. Words are compared, not what they mean: “sticky” does not find “tacky”. That list is there so that your agent finds it all the same.
- `happytohelp.outside_desk.draft` takes `question` or `content`, and `takes_back` for a question that is no longer needed.
- `rests_on.rules` takes `{id, part}` instead of an id, in `draft` and `answer`. `part` is copied from the rule. [How to answer in the kept desk](docs/AGENT-DOOR.md#answer-in-the-desk-the-company-keeps).

**Coming from 0.4.128, 0.4.127 or 0.4.126**

You can go straight to 0.4.130, and skip what lies between. There is one migration on the way, 385 of 0.4.129. What you also get, such as staying signed in, is in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.130/CHANGELOG.md). **The way back is to the version you came from**, and takes one more step than the way back to 0.4.129: **Returning to 0.4.129** below says which. From 0.4.129 there is no migration at all.

**Which Business goes with it**

HappyToHelp marks a request that came back after a yes that did nothing. Only a Business that knows the mark leaves the choice on Today to you. To see which version serves you, open <https://app.runeditrun.com/api/version>, without signing in, and compare both `sha` and `version` with what Run Edit Run names as confirmed. Until then, for a request to which you said yes and nothing happened:

1. Do not use **Apply** on Today while it is in the list.
2. Look first at what became of it: the ticket, the article, or the request under **Agents** in HappyToHelp. Never press again to find out.
3. Open it alone: choose **Agents** in HappyToHelp, then the request under **Waiting for approval**, and press **Approve** or **Decline** there.

A yes that 0.4.126 or 0.4.127 refused before it began left no mark, and no update can add one. If you remember such a yes, decide that request alone too.

**Before you rely on it**

- **The draft is not there in the same minute.** First HappyToHelp sees the message, then the program beside your agent has to ask HappyToHelp, and then your agent has to write.
- **Keeping your help desk was never tried on a real Zendesk or Freshdesk**, only on played ones. Both say that their search is some minutes late, and say no such thing of the list we now use. If that list is late too, the message is still found, but later. Whether a real desk behaves like this, only a real desk can show.
- When much is written at once, or your other apps use most of your desk's allowance, it takes longer.
- Freshdesk cannot refuse an answer or a deletion because the ticket changed. A private note that arrives in the very moment of sending can be missed there, and so can a change to an old draft in the moment it is deleted. The login you connected must be allowed to delete notes. Otherwise the older draft stays, and the new one says that it takes its place.
- A private note that answers your agent's question does not start your agent. It reads it when it next works on that ticket.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan and needs R2 for its files. It is untried on the free one. A quiet day of a kept desk takes about 4,300 operations of Cloudflare's queue, out of the million a month that the paid plan includes.

**What the update changes for what is already there**

- Nothing is sent to a customer by the update. Tickets, settings, lasting yeses and scheduled replies stay as they are.
- From 0.4.129, an answer that waits for your yes still goes out when you give it. **From an older version, an answer for the desk you keep that waits for your yes is not sent any more.** Your agent takes it back and writes it anew. Other waiting requests stay as they are.
- Older unused drafts on a Freshdesk ticket are deleted when your agent leaves the next one there.

**You can undo**, to 0.4.129 or to the version you came from, on the same stores. It was tried on synthetic data from 0.4.126, 0.4.127, 0.4.128 and 0.4.129, back and forward again.

### Upgrading from 0.4.129

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.130 on the same stores. **From 0.4.129 there is no migration.** There is no new setting and no new secret, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from 0.4.128, 0.4.127 or 0.4.126:** do the same, and apply `385_session_renewal.sql` once, after 384, before you start 0.4.130. It replaces two triggers, changes no row and needs no backfill. It is the only migration from each of them. The owner signs in once more within a day, and then stays signed in while they use HappyToHelp.

Refresh tool discovery with `tools/list`: there is no new tool, and an agent needs no new permission. **An agent that answers in a kept Zendesk or Freshdesk must now give each rule in `rests_on.rules` as `{id, part}`**, with `part` copied from the rule. An id alone is refused and nothing is written. In `coverage` of `happytohelp.outside_desk.earlier`, `customer_finished` is now `customer_tickets`, and `words_in` says `first_messages` instead of `subjects`. From a version before 0.4.129, `draft` and `answer` also need the `revision` that `happytohelp.outside_desk.read` gives.

**First step after the update, for the agent, where a company keeps its desk:** call `happytohelp.outside_desk.list`. Take back each answer that `owner_answers` calls `overtaken` with `happytohelp.outside_desk.withdraw`, read its ticket again, and write anew if the customer still waits. Do not ask the owner to decide those.

**For the program that starts the agent:** a message in the kept desk now shows in `happytohelp.outside.list` within about a minute. Ask as often as you want the draft to be early.

**Tell the owner** that the warning about **Apply** on Today still holds until Run Edit Run names a Business as confirmed: compare both `sha` and `version` at <https://app.runeditrun.com/api/version>. It is only about a request to which they already said yes and nothing happened. They decide that one alone, under **Agents** in HappyToHelp, after a look at the actual result. Do not ask them to go through their other waiting requests one by one.

### Returning to 0.4.129

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Take back the agent's answers that wait for the kept desk and name a rule. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.129 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- HappyToHelp looks at the kept desk every five minutes again, or once an hour while a webhook is in use.
- `happytohelp.outside_desk.earlier` reads finished tickets only, and in Zendesk no longer looks for the customer's own.
- `rests_on.rules` takes ids alone again. An answer that waits and names a rule by its words is refused there, and nothing is sent. The agent writes it anew.
- A question to your team counts as an ordinary draft there. Forward again, it is a question once more.
- Drafts that 0.4.130 deleted in Freshdesk do not come back.

**Back to 0.4.128, 0.4.127 or 0.4.126, if you came straight from there:** take back all of the agent's answers that wait for the kept desk, because none of them is sent there, also after a yes. After the backup, and before you restore the Worker you recorded, end the sign-ins that would last longer than a day:

```sql
UPDATE sessions SET revoked_at=CAST(unixepoch('subsec')*1000 AS INTEGER) WHERE role<>'contact' AND revoked_at IS NULL AND expires_at>CAST(unixepoch('subsec')*1000 AS INTEGER)+86400000;
```

This one statement is needed and is enough on each of the three. Those people sign in again, and phones they paired are paired again. Keep migration 385 and its ledger entry, and never apply it again. What else is missing there stands under **Returning to 0.4.128** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.130/CHANGELOG.md), and for older ones under their own heading.

A request that came back after a yes that did nothing waits on, and can still be answered. 0.4.127 and 0.4.126 no longer say so on Today. **On 0.4.126, close every page of a request that you opened before:** a yes pressed on such an old page counts there. Write down which requests these are before you go back, and let the owner decide each alone on a freshly opened page.

Never replay jobs, approvals or provider requests.

## 0.4.129 — 2026-12-24

You stay signed in while you use HappyToHelp, and an approval link brings you to the request that waits. In the help desk you keep, your agent opens a ticket you name at once, finds what the same customer was told before, and writes nothing on an old reading.

> **Before you answer several requests at once from your Business:** the warning of 0.4.128 still holds. Until Run Edit Run confirms a matching Business, do not use **Apply** on Today while a request is there to which you already said yes and nothing happened. Decide that one alone, as **Which Business goes with it** below says. Everyone else can use **Apply** as usual.

**What you can do now**

- **Stay signed in.** Until now, HappyToHelp signed you out a day after you signed in, however often you used it. Now a browser that you use stays signed in. It ends after 7 days without use, and 30 days after you signed in at the latest. Signing out, changing your password or losing your access still ends it at once.
- **Come back to the request.** When you do have to sign in, by password, by a mailed link or from your Business, you arrive at the request you opened, not in an empty Inbox.
- **Name a ticket by its number.** Tell your agent “look at ticket 2199”, and it reads that ticket in your Zendesk or Freshdesk at once. Before, it could wait five minutes or more until HappyToHelp had seen the ticket by itself. It has to be open or pending there.
- **Stop an answer with a private note.** Write “wait, I call them” on the ticket in your desk, and what your agent wrote before that is not sent, also after your yes. The same goes for a rule you add or remove.

**What an agent can now do**

- `happytohelp.outside_desk.read` takes `number` instead of `id`, and gives the owner's `rules` and a `revision`. `draft` and `answer` need that `revision`. When a message, a private note or a rule is new since, they answer `revision_conflict`, and nothing is written.
- `happytohelp.outside_desk.earlier` also finds the last finished tickets of the same customer in Freshdesk, whatever their subject. `coverage` says what was looked at, so that “nothing found” is not taken for “never answered”. [How to answer in the kept desk](docs/AGENT-DOOR.md#answer-in-the-desk-the-company-keeps).

**Mended**

- **A code from your authenticator app works again after you paired a phone.** Until now, HappyToHelp refused every later code of somebody who had paired one.
- **A draft no longer says that it rests on no earlier answer when your agent only did not name one.** The note now says that none was linked, and whether HappyToHelp had shown your agent any for this ticket.

**Which Business goes with it**

HappyToHelp marks a request that came back after a yes that did nothing. Only a Business that knows the mark leaves the choice on Today to you. To see which version serves you, open <https://app.runeditrun.com/api/version>, without signing in, and compare both `sha` and `version` with what Run Edit Run names as confirmed. Until then, for a request to which you said yes and nothing happened:

1. Do not use **Apply** on Today while it is in the list.
2. Look first at what became of it: the ticket, the article, or the request under **Agents** in HappyToHelp. Never press again to find out.
3. Open it alone: choose **Agents** in HappyToHelp, then the request under **Waiting for approval**, and press **Approve** or **Decline** there.

**Before you rely on it**

- **With two-factor sign-in, your code or passkey is asked again after a day.** You stay signed in and come back to the same page.
- **If you sign in only by opening HappyToHelp from your Business**, you can read on for as long as you stay signed in. To answer a request, open HappyToHelp from your Business once more when a day has passed. In the same browser, and within 15 minutes, you arrive at the request you left.
- Freshdesk cannot refuse an answer because the ticket changed. A private note that arrives in the very moment of sending can be missed there.
- Earlier answers come from finished tickets only. An answer on a ticket that is still open or pending is not found.
- Keeping your help desk was never tried on a real Zendesk or Freshdesk, only on played ones.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan and needs R2 for its files. It is untried on the free one.

**What the update changes for what is already there**

- Nothing is sent to a customer by the update. Tickets, settings, lasting yeses and scheduled replies stay as they are.
- You sign in once more, within a day of your last sign-in. From then on you stay signed in.
- **An answer for the desk you keep that your agent wrote before the update no longer goes out**, also when you say yes: nobody can tell which notes and rules your agent had read. It takes the answer back and writes it anew. You need not do anything. Other waiting requests stay as they are.
- There is one small migration. It changes no ticket and no setting.

**You can undo** to 0.4.128 on the same stores. It was tried on synthetic data, back and forward again.

### Upgrading from 0.4.128

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Apply `385_session_renewal.sql` once, after 384, then start 0.4.129 on the same stores. It replaces two triggers, so that a sign-in that goes on does not end a paired phone. It changes no row and needs no backfill. There is no new setting and no new secret, and automatic messages stay as they are. Never let both versions serve at the same time.

Refresh tool discovery with `tools/list`: there is no new tool, and an agent needs no new permission. **An agent that answers in a kept Zendesk or Freshdesk must pass on `revision`** from `happytohelp.outside_desk.read` with every `draft` and `answer`. Without it, they are refused and nothing is written.

**First step after the update, for the agent, where a company keeps its desk:** call `happytohelp.outside_desk.list`. Take back each answer that `owner_answers` calls `overtaken` with `happytohelp.outside_desk.withdraw`, read its ticket again, and write anew if the customer still waits. Do not ask the owner to decide those.

**Tell the owner** that he signs in once more within a day, and then stays signed in while he uses HappyToHelp. The warning about **Apply** on Today still holds until Run Edit Run names a Business as confirmed: compare both `sha` and `version` at <https://app.runeditrun.com/api/version>. It is only about a request to which he already said yes and nothing happened. He decides that one alone, under **Agents** in HappyToHelp, after a look at the actual result. Do not ask him to go through his other waiting requests one by one.

### Returning to 0.4.128

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Take back the agent's answers that wait for the kept desk. Never let both versions serve at the same time.

Pause and drain again, and back up D1. End the sign-ins that would last longer than a day, because 0.4.128 would not ask their owners for a second factor again:

```sql
UPDATE sessions SET revoked_at=CAST(unixepoch('subsec')*1000 AS INTEGER) WHERE role<>'contact' AND revoked_at IS NULL AND expires_at>CAST(unixepoch('subsec')*1000 AS INTEGER)+86400000;
```

Those people sign in again, and phones they paired are paired again. Then restore the recorded 0.4.128 Worker and bindings over the same stores and refresh tool discovery. Keep migration 385 and its ledger entry, and never apply it again: when you return to 0.4.129, only the Worker changes.

- Everyone is signed out a day after signing in again.
- A code from an authenticator app is refused again for somebody who paired a phone. A passkey or a recovery code works.
- `happytohelp.outside_desk.read` takes no `number`, and `draft` and `answer` take no `revision`. A private note or a new rule no longer stops an answer there.
- An answer for the kept desk that was written on 0.4.129 and still waits is not sent on 0.4.128, also after a yes. The same holds the other way round. The agent writes it anew.
- `earlier` compares subjects only in Freshdesk, and says nothing about what it looked at.

Never replay jobs, approvals or provider requests.

## 0.4.128 — 2026-12-24

A yes of yours that did nothing is no longer taken for your answer when you decide something else. And when your agent asks you to connect the Zendesk you keep, its button can open the right page.

> **Read this before you answer several requests at once from your Business.** HappyToHelp 0.4.128 mends only its own half. The other half is Today in your Business. Until both halves are confirmed, as **Which Business goes with it** below says, do not use **Apply** on Today while a request is there to which you already said yes. Such a request can look like any other. 0.4.127 alone did not mend this.

**What you can do now**

- **Choose afresh for a request that came back.** Sometimes a yes does nothing and the same request waits for you again: HappyToHelp was interrupted, or it refused the yes because the company policy had changed or run out, something new was on the ticket, or too many decisions were being made. HappyToHelp now marks each of these for your Business. A Business that knows the mark selects nothing for you, also after you reload Today, and waits for your new choice. Changing only the request beside it sends only that one. Each time a request comes back it counts as new, also where it reads the same, and an answer to an earlier page or form does nothing.
- **Arrive at the desk you keep.** When your agent asks you on Today to connect Zendesk or Freshdesk, your Business can open **Your help desk** directly, signed in as you. Before, you arrived in an empty Inbox. You still allow the access in Zendesk yourself. Your Business must know this too. With an older one, go to **Settings → Your help desk**.
- **See first how many customers wait there.** The count now stands at the top of that page.

**What an agent can now do**

- Send the owner straight to the page of the kept desk: `"destination":"outside-desk"` in the `need`, where `session.report` of the Business lists that field. `happytohelp.outside_desk.list` says so when no desk is connected. [How to ask](docs/AGENT-DOOR.md#answer-in-the-desk-the-company-keeps).

**Mended**

- **A refused yes leaves a trace.** Until now, only an interrupted yes did. After any other, Today could select **Publish** or **Send** again without a word. Changing only the request beside it and pressing **Apply** then sent it, and could allow the later ones too. The page of such a request now says why it waits again. Over the API, a new yes then names `again_from` from `approval.returned`, also after `policy_unavailable` and `decision_busy`.
- **`kept_waiting` goes to the linked Business's owner only.** In 0.4.127 a teammate from that Business who is an owner of the workspace could get the time too. It never held a ticket, a name or a word. `0`, or no such field, does not prove that nobody waits.

**Which Business goes with it**

When 0.4.128 was prepared, no Business version was confirmed yet, and the change-over was still being tried. The mark was tried with a matching version offline, on synthetic data. To see which version serves you, open <https://app.runeditrun.com/api/version>. You need not sign in. `sha` is its source and `version` is the program that answered you. Compare **both** with the versions that Run Edit Run names as confirmed with HappyToHelp 0.4.128. If none is named, or either differs, the warning holds.

One matching answer does not show that all older work has ended: a page, a form or a program from before can still act. So wait until Run Edit Run also says that the change-over is complete.

Until then, and with 0.4.127 or any other mix of versions, also after you reload:

1. Do not use **Apply** on Today while a request that came back is in the list. If HappyToHelp says that your answer was not used, or Today says that you cannot answer right now, that request counts as one, even if nothing on Today says so.
2. Discard every page and form you opened before.
3. Where a yes was interrupted, look first at what became of it: the ticket, the article, or the request under **Agents** in HappyToHelp. Never press again to find out.
4. Open each such request on its own: choose **Agents** in HappyToHelp, then the request under **Waiting for approval**. Read its page and press **Approve** or **Decline** there.
5. If you already pressed **Apply**, look under **Agents** for a lasting yes you did not mean to give, and take it back.

**Before you rely on it**

- A Business that does not know the mark may show no answer on Today for such a request. It still waits under **Agents** in HappyToHelp.
- A yes that never reached HappyToHelp, or that it could not write down because its database did not answer, leaves no mark there. A yes that an older version refused before it began leaves none either, so **the first step after the update** below is to decide what waits, one by one.
- An interrupted yes is looked at when somebody asks. There is no check on a timer.
- Keeping your help desk was never tried on a real Zendesk or Freshdesk, only on played ones.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan and needs R2 for its files. It is untried on the free one.

**What the update changes for what is already there**

Nothing is sent to a customer by the update. Tickets, settings, lasting yeses, waiting requests and scheduled replies stay as they are. A request that an older version had begun to carry out and gave back has the mark at once. One that it refused before that cannot be told from a request nobody answered. There is no migration and no new setting.

**You can undo** to 0.4.127 on the same stores. It was tried on synthetic data, back and forward again.

### Upgrading from 0.4.127

**First tell the owner:** 0.4.127 did not mend the choice that Today makes by itself for a request to which the owner already said yes, and 0.4.128 mends it only together with a matching Business. Check which one serves at <https://app.runeditrun.com/api/version>, without signing in: compare both `sha` and `version` with the versions Run Edit Run names as confirmed with 0.4.128. One matching answer does not show that older work has ended. Until both sides and the change-over are confirmed, also after a reload: no **Apply** on Today while a request that came back is in the list, discard old pages and forms, look at the actual result of an interrupted action without repeating it, look under **Agents** for a lasting yes nobody meant to give, and decide each such request alone under **Agents** in HappyToHelp.

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them, choose **Pause agents** under **Agents**, and **write down every request that waits there**. Then start 0.4.128 on the same stores. Never let both versions serve at the same time. There is no migration, no new setting and no new secret, and automatic messages stay as they are.

**The first step after the update:** let agents go on again, because a yes while they are paused closes a request unsent. Then ask the owner to decide each request on your list alone: **Agents** in HappyToHelp, the request under **Waiting for approval**, **Approve** or **Decline** on its page. An older version may have refused a yes to one of them and left no trace. No **Apply** on Today until none of them waits any more, whatever Today selects and whichever Business serves.

An agent or program that answers requests over `/agents/api/approvals/{id}/approve` reads the request again after a refused yes, and names `again_from` from `approval.returned` in the next one.

Refresh tool discovery with `tools/list`: there is no new tool, and an agent needs no new permission. Report to the owner what the update changed and that the warning above still holds. Do not report the choice on Today as mended because HappyToHelp was updated.

### Returning to 0.4.127

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Press nothing in a page or form you opened before. Never let both versions serve at the same time.

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.127 Worker and bindings over the same stores and refresh tool discovery. No migration was added, so there is none to keep or repeat.

- **The mark is gone there.** 0.4.127 also leaves no trace of a yes it refuses. Today can select an earlier yes again for a request that came back, also after a reload, whichever Business you have. Decide each such request alone under **Agents** in HappyToHelp, and do not use **Apply** on Today while one is in the list.
- Do not go back in order to undo a change of your Business: that takes the mark away from it.
- An offer read on 0.4.128 for a request that came back no longer counts on 0.4.127, and the other way round. Read it afresh. Other requests keep their offers.
- Opening HappyToHelp from the Business arrives in the Inbox again. An owner who came in at **Your help desk** stays signed in, but may have to open HappyToHelp from the Business once more before he can answer an agent's request.
- A teammate from the Business who is an owner of the workspace can get `kept_waiting` again.

Never replay jobs, approvals or provider requests.

## 0.4.127 — 2026-12-24

Your Business can answer several requests in one go. You can take a lasting yes back until the moment something goes out. And a yes that was interrupted says what became of it, instead of running for good.

**What you can do now**

- **Answer a group once.** When several articles or replies wait and you answer them together on Today in your Business, each of your answers counts. In 0.4.126 the first yes was carried out and the others waited for a second press.
- **Come back to an interrupted yes.** If HappyToHelp was stopped between your yes and its result, the request used to say "running" for good. Now, a minute later, it looks at its own records as soon as you or your agent ask. Either it is done, with its receipt, or the same question waits again and says why, or it says **Not confirmed**. Looking sends and publishes nothing, and nothing is repeated by itself. [When a yes is interrupted](docs/AGENT-DOOR.md#when-a-yes-is-interrupted).
- **Take a lasting yes back in time.** One that you take back while another answer of its kind is being carried out stops that answer, up to the moment it is written.

**What an agent can now do**

- Read `yes_unknown` where the owner said yes and HappyToHelp cannot tell whether the reply went out. Read the ticket first, and do not send it again.
- Read a request that waits again after an interruption: `approval.returned` says why, and a new yes over the API carries its `again_from`.
- Learn in the read you already make that somebody waits in the kept Zendesk or Freshdesk. `happytohelp.conversations.list` with `needs_reply` alone has `kept_waiting`: the latest time a message was heard there that still waits, or 0. Only a helper of the linked Business's owner gets it, and it holds no ticket, name or word. Read the desk itself with `happytohelp.outside_desk.list`.

**Mended**

- **A kept Zendesk or Freshdesk and its history agree.** The connection, or the end of it, and its entry in the security log are now written together. In 0.4.126 an interruption between the two left no entry.
- **Another desk in its place is left alone.** When you disconnect one desk and connect another while HappyToHelp still asks the first, that late answer no longer changes, disconnects or names the new one, and its waiting times and count of open tickets are not mixed up.
- Disconnecting takes back the key the desk held at the end, also when it was renewed a moment before.
- **A reply whose address changes at that very moment is not put on the ticket.** In 0.4.126 it was stored there as sent by your yes, while its mail was refused. Now nothing is stored or sent, the request says **Not done**, and your agent writes afresh for the new address.
- **The guide says what starts your agent for a kept desk.** The helper program beside your agent must read `happytohelp.outside.list`, or the new `kept_waiting`. One that takes only tickets and mail from the older lists hears nothing from your Zendesk or Freshdesk, and updating HappyToHelp alone does not change that: the helper needs updating too. The [guide](docs/keep-your-desk.md#how-soon-it-sees-a-new-message) no longer promises a start by itself.
- The guides name the limits Cloudflare gives today.

**Before you rely on it**

- **A changed request waits.** If the draft, the ticket, the recipient or the policy changed since you read it, or you took the lasting yes back, that one answer is not used and you are asked again. If it changes in the very moment of writing, nothing goes out and the request ends as **Not done**.
- **A request for one kind of answer** gets a fresh choice each time, because each answer adds to the record it shows. So does a request that your Business keeps in its older form.
- When the first answer of a group cannot be confirmed, your Business passes on nothing that depended on it, and does not try again by itself.
- An interrupted yes is looked at when somebody asks. There is no check on a timer.
- An interrupted publication never brings a lasting yes, even where the article is out. The next article asks you again, also when the interrupted run comes back late.
- **Not confirmed** means: look at the ticket or the article before anybody does it again.
- A yes that broke off under 0.4.126 after it had begun stays not confirmed where nothing is stored.
- Keeping your help desk was never tried on a real Zendesk or Freshdesk, only on played ones.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan and needs R2 for its files. It is untried on the free one.

**What the update changes for what is already there**

Nothing is sent to a customer by the update. Tickets, settings, lasting yeses, waiting requests and scheduled replies stay as they are, and a request you have already read on Today can still be answered. There is no migration and no new setting.

**You can undo** to 0.4.126 on the same stores. It was tried on synthetic data, back and forward again.

### Upgrading from 0.4.126

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Then start 0.4.127 on the same stores. There is no migration, no new setting and no new secret, and automatic messages stay as they are.

Refresh tool discovery with `tools/list`: there is no new tool, but `owner_answers` can say `yes_unknown` and the waiting queue can have `kept_waiting`. An agent needs no new permission. A Business needs no change: one that sends `Rer-Native-Approval-Batch: v1` with its private read can pass on several answers from one form.

A request that says "running" since an interruption is settled when somebody opens it or the agent repeats its call. Do not repeat the action yourself first.

### Returning to 0.4.126

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Reload Today afterwards and choose afresh, and press nothing in a page or form you opened before. Never let both versions serve at the same time.

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.126 Worker and bindings over the same stores and refresh tool discovery. No migration was added, so there is none to keep or repeat.

- A question that waits again after an interruption can be answered on 0.4.126. One that ended as done or not confirmed stays so.
- A yes that is interrupted there says "running" until 0.4.127 returns.
- **If your Business shows Today, or your agent calls `read_handover`, while 0.4.126 is back and such a yes is still running, the Business can close that request for good.** It then does not return to Today with 0.4.127 either. Open the request under **Agents** in HappyToHelp: once 0.4.127 is back, that page shows whether it was done or waits for you. Look there first and never repeat the action yourself.
- Returning your Business to an older version has the same limit: settle interrupted requests here first, and never press an old form to find out how a request ended.
- `kept_waiting` is gone there. A helper that relied on it hears nothing from your Zendesk or Freshdesk until 0.4.127 returns, so watch the desk yourself.
- Several answers from one form need a fresh press again after the first.
- The entries that 0.4.127 wrote in the security log stay.

Never replay jobs, approvals or provider requests.

## 0.4.126 — 2026-12-24

A new desk of a Business is quiet from its first minute. Your agent starts by itself when a customer writes in the Zendesk or Freshdesk you keep. You can say yes to one kind of answer instead of to all of them. And the homepage says only what HappyToHelp does.

**What you can do now**

- **Say yes to one kind of answer.** Your agent names the kind in its own words, such as "how to reset a password". When you sent several of a kind as it wrote them, it can ask once whether it may send that kind itself. You choose **Yes, this kind from now on**, **Send only this one** or **Decline**. Beside it stands what HappyToHelp counted: how many went out as written, how many you changed, how many you did not use. [A yes to one kind](docs/keep-your-desk.md#say-yes-to-an-answer).
- **Keep your help desk without looking for your agent.** When a customer writes in the Zendesk or Freshdesk you connected, the program that starts your company's agent hears of it within some minutes and starts it once for that message.
- **Press Review once.** Opening a waiting request from your Business signs you in and lands on that request, not on the start page. A Business that supports it can also show you the whole request on its Today page and take your yes or no there.
- **Read before you connect.** The page **Settings → Your help desk** and [its guide](docs/keep-your-desk.md) say who makes what, which address to paste where, what it costs, what the key could do and how to go on by hand.

**What an agent can now do**

- Name a kind with `kind`, ask for a yes to it with `ask_for_kind`, and read its record under `kinds`.
- Get each customer who waits in the kept desk from `happytohelp.outside.list`, once for each message.
- Read every public answer of an earlier ticket, with who wrote each and when, not only the last one.
- Leave one note with both answers ready when a teammate left the decision to the owner.
- Read `if_it_cannot_wait` on a ticket: a begun `need` for a Business that takes `cannot_wait`. The agent judges and adds the reason. HappyToHelp itself mails and rings nobody about it.

**Mended**

- **A new desk of a Business writes to no customer by itself, from its first deploy.** In 0.4.125 a customer who wrote between the first deploy and the pairing still got the automatic messages, and the desk kept them on. A desk without a Business starts as before.
- **Disconnecting a kept desk ends your yes to answers there,** also one to a single kind, and closes answers that wait for a yes. In 0.4.125 the yes stayed and counted for the next desk you connected.
- When an answer did not leave, whoever wrote it and the ticket's assignee are told, not only the owner and the admins.
- With more than 100 open tickets in the kept desk, its page and your agent's list say how many a look leaves out.
- When you connect the kept desk again, your Business hears of it and stops asking.
- A report to the Business about a customer's message is no longer refused because the ticket's number is long.
- The homepage and the page for running a copy on your computer no longer promise what is not there: the offer of help needs your AI key, suggested replies are written from your own articles, a real account is needed to move from another desk, and a team needs an installation in your own Cloudflare account.

**Before you rely on it**

- **What one yes to a kind does.** Later answers of that kind go out without asking, until the end date you choose or until you take it back. **Your agent decides which answers belong to the kind. HappyToHelp does not check that.** Every other kind still asks, and so does each answer about money and each one your agent marks for you. Nothing goes out when the customer wrote again.
- **Take it back** under **Agents**, with one press. Your Business does not list it.
- A yes to a kind needs a Business. It does not work where the company's policy blocks, limits or reviews messages to customers or asks somebody besides the owner.
- Whoever already waited when you connected the desk, or when you update, starts nobody. Your agent finds them when you ask it to look.
- HappyToHelp looks at a kept desk every five minutes, at up to 100 open tickets. A customer can wait on an older one without being counted.
- **Keeping your help desk was never tried on a real Zendesk or Freshdesk,** only on played ones. Attachments are neither read nor sent.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan, from US$5 a month for the whole account. It is untried on the free one.
- A first deploy that somebody runs by hand, without the Business's grant, looks like a desk without a Business until it is paired. Give it `"AUTOMATIC_MESSAGES": "off"` in the [setup answers](docs/SETUP-WORKFLOW.md#messages-that-go-out-by-themselves).
- A Business from before this release shows less of a waiting article on its card than with 0.4.125: only that one waits. The words are on the page that Review opens.

**What the update changes for what is already there**

Nothing is sent to a customer by the update. Tickets, settings, waiting requests and scheduled replies stay as they are. A yes to answers in a desk that you have disconnected since ends.

**Four migrations.** They add tables, columns, indexes and triggers. Two of them change rows: 381 marks who already waits as known, and 384 ends the yes and the requests of a desk that is gone.

**You can undo** to 0.4.125 on the same stores. It was tried on synthetic data, back and forward again. Answers of a kind you said yes to ask you again there.

### Upgrading from 0.4.125

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Apply `381_outside_heard.sql`, `382_answer_kinds.sql`, `383_desk_untold.sql` and `384_desk_yes_ends.sql` once, in this order, after 380, then start 0.4.126 on the same stores. They need no backfill. 381 marks the messages that already wait in a kept desk as known, so that nobody is started for them. 384 ends a yes to answers, and requests that wait for one, where the desk they were for is disconnected.

Refresh tool discovery with `tools/list`: there is no new tool, but `happytohelp.conversations.reply`, `happytohelp.outside_desk.answer` and `happytohelp.outside_desk.draft` take `kind`, the first two also `ask_for_kind`, and the reads give more. An agent needs no new permission. An existing installation needs no new setting or secret, and its automatic messages stay as they are.

### Returning to 0.4.125

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.125 Worker and bindings over the same stores and refresh tool discovery. Keep migrations 381, 382, 383 and 384 and their ledger entries, and never apply them again: when you return to 0.4.126, only the Worker changes.

- A yes to one kind of answer does not count on 0.4.125: those answers ask you again. Its **Agents** page shows such a yes under an internal name. It counts again after a new update unless you take it back or it ends.
- A request there that asked for a yes to a kind is refused when you approve it, and nothing is sent. Take it back before you go.
- A message in the desk you keep starts nobody on 0.4.125. Let your agent look on a timer.
- Opening a request from your Business signs you in on the start page of 0.4.125. Then press **Review**.
- Disconnecting the kept desk ends the yes to answers there on 0.4.125 too, because the store does it.
- A desk that started quiet stays quiet.

Never replay jobs, approvals or provider requests.

## 0.4.125 — 2026-12-23

You let your own agent in with a key you make yourself, and you give your first yes by opening HappyToHelp from your Business, without waiting for a mail. A company that keeps Zendesk or Freshdesk can let its agent answer the open tickets there. And a new desk now really starts quiet.

**What you can do now**

- **Let your own agent in.** Open **Agents → Your own agent**, give the key a name, choose **Look only** or **Look and work**, and say for how long, up to 90 days. The key is shown once. "Look only" reads. "Look and work" also writes drafts and notes and sorts tickets. No key answers a customer, publishes an article or changes a setting. Your rule under **Agents** decides each call, and what needs your yes still asks you. **Stop** ends a key at once. No Business is needed. [How a key works](docs/AGENT-DOOR.md#let-your-own-agent-in-with-a-key).
- **Say your first yes from your Business.** Press **Open HappyToHelp** in your Business. That shows that it is you, so you can answer your agent straight away, also when this installation sends no mail and you have no password here.
- **Keep your help desk.** Under **Settings → Your help desk**, connect Zendesk or Freshdesk. Your agent reads the open tickets there, looks up how you answered before, and leaves its answer as a private note. Your team sends it, changes it or throws it away where it works today. With your yes your agent sends the answer itself. Closed tickets are not copied. [Keep your help desk](docs/keep-your-desk.md).
- **Be asked less about money that is none.** A reply or help article that only explains where the refund button is no longer waits for you. Your agent says of each text whether it decides anything about money. If it does, you are asked. A sum that you have published nowhere always goes by your company's policy, whatever your agent says.
- **Read articles as people will.** A draft written in HTML is shown to you as plain text when it waits for your yes.

**What an agent can now do**

- Work with a key from its owner, without a Business.
- Read who waits in the desk the company keeps, find earlier answers, leave a note, send an answer after a yes, and keep a short rule from a note that somebody changed: the eight `happytohelp.outside_desk` tools.
- Ask with `happytohelp.outside.list` whether somebody wrote, and get only ids and times.
- See when it was asked twice about money: a call refused with `money_look_again` sent nothing and quotes the sentence.

**Mended**

- **A new desk of a Business starts quiet.** In 0.4.124 it did not: the workspace is made before the pairing, so the away message, "Request received", "Request solved" and the rating request stayed on and the assistant answered by itself. They now go off when the pairing brings the company's rule, if no customer has written yet. What you turned on or off yourself stays. The page no longer names a rule of your company where there is none.
- A sign-in that shows only who holds the installation, such as the first claim, `rer signin` or the link from `scripts/hosted-signin.mjs`, can read what waits, pause agents and stop a key, and nothing else about them. So an agent on that computer cannot give its own yes.
- Restoring an older backup with `--journal` is refused when somebody was erased after it was made. Nothing is written then.
- The link of a computer you already approved says so instead of asking again.
- With email off, the guides and the page of a request name the owner's own sign-in email first. The guide to email says rightly when `--set-secret` turns email on.

**Before you rely on it**

- **Your agent's word about money counts.** If it says twice that a reply decides nothing about money, the reply goes out, also when it says "We will refund last month to your card today". The security log shows what it said. To read every mention of money first, add the [rule for it](docs/AGENT-DOOR.md#money-needs-the-owners-own-yes) to your company's policy.
- **Keeping your help desk was never tried on a real Zendesk or Freshdesk,** only on played ones. It is meant for Cloudflare's Workers Paid plan and is untried on the free one.
- A customer who writes in your other desk in the very second in which an answer goes out can be missed by that answer.
- Zendesk may mail a private note to the person the ticket is assigned to. Attachments are neither read nor sent.
- A customer who writes between the first deploy and the pairing still gets the automatic messages, and that desk keeps them on. Set `"AUTOMATIC_MESSAGES": "off"` in the [setup answers](docs/SETUP-WORKFLOW.md#messages-that-go-out-by-themselves) to leave no such gap.
- Without a Business, without a password and with email off, you cannot answer an agent. Turn on the [owner's sign-in email](docs/email.md#send-only-the-owners-sign-in-link).
- A key works only where your Business does not require agents that it signs in itself. The page says so.
- When you turn email on in an installation that had it off, pass the same private file to every later deploy. rer 0.2.282 refuses a deploy without it, and the running desk stays up.

**What the update changes for what is already there**

Nothing is sent to a customer by the update. Tickets, settings, waiting requests, a yes that lasts and scheduled replies stay as they are. Three things to know:

- An owner who signed in with a link from `scripts/hosted-signin.mjs` signs in once more, with a password, a mailed link or from the Business, before answering an agent.
- **A rule for money and the public that your company already has now also holds each article that only mentions money.** Take it out of the policy, or leave it if you want that.
- A desk that was started with 0.4.124 less than 30 days ago, belongs to a Business and has had no customer yet goes quiet too.

**Three migrations,** which add tables and change no existing row.

**You can undo** to 0.4.124 on the same stores. It was tried on synthetic data, back and forward again.

### Upgrading from 0.4.124

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Apply `378_business_open.sql`, `379_own_agent_keys.sql` and `380_outside_desk.sql` once, in this order, after 377, then start 0.4.125 on the same stores. They add tables and two indexes, change one trigger, change no existing row and need no backfill.

Refresh tool discovery with `tools/list`: there are eight new tools for a desk the company keeps, `happytohelp.outside_desk.*`, and `happytohelp.outside.list`. The owner grants them by their own names. **An agent that writes to customers must handle `money_look_again`**: nothing was sent; read the quoted sentence and make the same call with a new `idempotency_key` and its answer in `money`. An owner who signed in with a link from `scripts/hosted-signin.mjs` signs in again, with a password, a mailed link or from the Business, before answering an agent. If your policy has a rule for `money` and the public that asks or blocks, look at it: it now holds every article that mentions money.

### Returning to 0.4.124

**First disconnect a desk you keep, if you will stay on 0.4.124.** That deletes its key and everything kept from it. 0.4.124 does not know the other desk: it looks at nothing and writes nothing there, and cannot delete the key. Notes that are already on tickets stay in that desk.

Then pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.124 Worker and bindings over the same stores and refresh tool discovery. Keep migrations 378, 379 and 380 and their ledger entries; 0.4.124 does not use what they added.

- Keys that owners made are refused with 401 there. They work again after a new update unless they were stopped or have run out. To end one for good, stop it before you go.
- Opening HappyToHelp from the Business signs in there but does not count as proof. The owner answers agents after a mailed link or a password.
- An answer to the other desk that still waits for a yes cannot be sent there. Take it back before you go.
- 0.4.124 holds every reply and article about money by its own word list again. What waits goes on waiting, and your yes sends it once.
- There a link from `scripts/hosted-signin.mjs` counts as the owner's own sign-in, as before. Keep the credentials that deployed the desk from your agents.
- A desk that started quiet stays quiet.

Never replay jobs, approvals or provider requests.

## 0.4.124 — 2026-12-23

A company can come from Zendesk, Intercom or Freshdesk with its own agent, work beside the old service for as long as it needs, and go back if it changes its mind. An answer your mail provider refuses for now goes out by itself later, and you hear of every answer that did not leave. A company that wants to be asked first now sends nothing by itself.

**What you can do now**

- **Come from Intercom or Freshdesk too.** Your Business agent can bring in their files as it already could with Zendesk and Help Scout. Later files add only what is new on each ticket, mail nobody, and leave alone what your team changed here. [How to move](docs/moving-in.md#move-while-your-old-service-still-runs) says what to do in which order while both services run.
- **Go back.** Your agent takes out every conversation with its private notes, files and true dates. For Zendesk two commands copy them into your account, show first what they would do, and mail no customer. For another service the steps are written out, and the copying is by hand. If you move here again later, copies of your own conversations are recognised in a Zendesk file and do not come in twice. [The way back](docs/moving-in.md#move-back-to-your-old-service).
- **Let an answer wait for the mail provider.** When your provider refuses an answer for now, HappyToHelp tries again for up to 23 hours, sends it once, and keeps answers in the order they were written. It tries again only where the provider shows that nothing was sent, or can recognise the same mail. The ticket says what became of it.
- **Hear about it.** Owners and admins are told of every answer that did not leave. Held mail, which has no ticket yet, is announced by email, and once more two days before it is deleted.
- **Be asked first, and mean it.** When you choose to be asked before customers are written to, the AI page and Notifications show every message that still goes out by itself, such as the away message, "Request received", "Request solved" and the rating request. Turn them all off in one step, or keep some on purpose. A new installation connected to a Business starts with all of them off and its assistant in draft, so its first customer gets nothing you did not turn on. [Messages that go out by themselves](docs/SETUP-WORKFLOW.md#messages-that-go-out-by-themselves).
- **Answer from your own mailbox, even late.** When a customer writes again before HappyToHelp has read the answer you sent from Gmail, Microsoft 365 or another mail program, your answer stands where it belongs in time. The later question goes on waiting, and nobody is mailed.
- **Keep every question in view.** A ticket with a second question that nobody answered says so before it is solved.
- **Promise only what you mean.** The chat names no answer time until you enter one.

**What an agent can now do**

- Take conversations out with `happytohelp.conversations.export`, and ask what customers still wrote since a time you give.
- Read, for each record a file could not bring in, what helps.
- Ask which tickets changed since it last looked, and find one person by address.
- See every message that goes to customers by itself, on or off, and turn off the ones the owner names with `happytohelp.automatic_messages.off`. Turning one on stays with people, but for the away message.
- Log a call from somebody without an email address.
- See when mail is held back, when replies stop leaving, and when an approved answer still waits.

**Changed for programs that use the API**

- **Solving a ticket with a waiting question now returns 400 `unanswered_questions`.** Answer the question first, or send `leave_unanswered: true` with the same call. The agent tool that solves a ticket refuses in the same case, as `invalid_arguments`, and takes the same field.

**Mended**

- When a customer wrote for the first time while their company's file waited for approval, the import failed with an internal error every time. It now says what happened and how to go on, and their message stays safe in its own ticket.
- A move could no longer be undone once the workspace was renamed, a setting changed, a help article published or a new mail had come. Now only a change to what the file brought in stands in the way. That holds for files moved in before this update too.
- A mail that reached the old service and HappyToHelp comes in once.
- Mail with words only in its subject becomes a ticket. Mail that says nothing at all is held and named, not refused. The same mail delivered again is answered as already received.
- A ticket comes in whole when one of its messages has no text.
- An imported message that repeats a help article keeps its own words.
- Owners are mailed after an hour when no agent has opened a customer's message.
- "Request received" no longer goes out for a request that is already answered.

**Before you rely on it**

- **No real provider and no real account was used.** The moves, the way back and the mail trouble were tried on invented companies and played services.
- **A person whose address is only typed in your chat is not joined to the same address in a file.** That person and their tickets are refused by name. Once a mail from them has passed its sender check, a later Zendesk file brings them in. From Intercom, Freshdesk or Help Scout such a person stays out: read the old ticket there and carry over what matters.
- A mail that arrives after a file was reviewed, and that the file holds too, can stand in the ticket twice.
- An answer from a second address of the same customer opens a second ticket.
- Of an old message that was rewritten in the old service, the words held here stay, and the review names it.
- A waiting answer cannot be stopped by hand.
- A workflow you published goes on sending its emails when you choose to be asked first. The list names them; you change them in the workflow.
- With SendGrid, Mailgun or your own mail server, an error that may hide a sent mail is not tried again. The ticket shows it as unknown.

**What the update changes for what is already there**

Nothing is sent to a customer by the update. Tickets, imports, waiting requests and scheduled replies stay as they are.

**One case changes settings.** If your company already asks before messages to customers when you update, HappyToHelp turns off the away message, "Request received", "Request solved", the rating request in chat and the survey within a minute, once. **Notifications** says which ones and why. What the owner had turned on with its switch stays on, and what you turn on again stays on. Every other workspace keeps its settings.

Answers that ended as failed or unknown before the update stay so. If mail is held already, the owner may get one mail that names it.

**No migration.**

**You can undo** to 0.4.123 on the same stores. It was tried on synthetic data, back and forward again. **First look which answers still wait for the mail provider**; read below why.

### Upgrading from 0.4.123

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. There is no migration: start 0.4.124 on the same stores.

Refresh tool discovery with `tools/list`: there are three new tools, `happytohelp.conversations.export`, `happytohelp.conversations.export_file` and `happytohelp.automatic_messages.off`, and the import tools take `freshdesk` and `intercom` files. **A program that solves tickets must handle 400 `unanswered_questions`**: answer the waiting question, or send `leave_unanswered: true` when it is meant to stay open. Enter the time in which your team answers under **Settings → Chat widget** if the chat should name one: it no longer says 24 hours by itself. If the company already asks before messages to customers, look at **Notifications** a minute after the update and turn on again what should go out by itself.

### Returning to 0.4.123

**First see whether an answer still waits for the mail provider.** The tickets say so, and `happytohelp.conversations.export` counts them as `waiting_mail`. Wait until none is left if you can. 0.4.123 does not know this wait. It does not send such an answer and shows it as unknown, so do not write the same again from there unless the customer must have it at once. When you come back to 0.4.124 within 23 hours of the first try, HappyToHelp sends it, once. After that it ends as not sent and you are told.

Then pause and drain, and back up D1. No statement is needed: restore the recorded 0.4.123 Worker and bindings over the same stores.

- Everything that was imported stays, and so do conversations and answers. 0.4.123 cannot read the status of a Freshdesk or Intercom file that was reviewed here, nor take it back. Do that before you go, or after you return.
- Conversations that are to go back to Zendesk must be taken out before you return to 0.4.123: it has no export for agents.
- A notice about an answer that did not leave has no text there. Read these notices first.
- Messages that go out by themselves stay on or off as they are. If a notice hold is in force, 0.4.123 applies it to the two emails only: turn off the away message and the rating request before you go if they must stay quiet.
- Held mail stays held, but is no longer announced. The chat says "Responds within 24 hours" again where you entered no time, and solving with a waiting question is no longer refused.

Never replay jobs, approvals or provider requests.

## 0.4.123 — 2026-12-23

A new company that wants to be asked first starts quiet, answers your people write in their own mailbox show in the ticket, HappyToHelp can read a Microsoft 365 mailbox without writing to it, and your own agent can leave drafts on any installation.

**What you can do now**

- **Start without a word to anybody.** When your company's rule is "ask me first" for messages to customers, a new installation sends them nothing by itself: no away message, no "Request received", no "solved", no rating request, and the assistant starts in Draft. **Settings → Workspace → Notifications** shows each automatic message with one lasting switch. The assistant has its own under **Settings → AI**.
- **Know that the assistant follows the same rule.** The built-in assistant could answer customers by itself although your Business said to ask first. It now goes to Draft, and the AI page says why.
- **Go on answering in your mailbox.** What your people write in a connected Gmail, Microsoft 365 or IMAP mailbox itself now stands in the ticket as the team's, and is mailed to nobody.
- **See who waits in a Microsoft 365 mailbox**, a shared one too, before you move anything. HappyToHelp only reads it. Microsoft asks for an app your company registers; [the steps](docs/moving-in.md#microsoft-365) are written out.
- **Let your own agent draft replies.** Any installation will do, with no Run Edit Run Business and no email. The agent reads what waits and leaves a reply in your reply box. Only you can send it. [How to set it up](docs/connected-applications.md#let-your-own-agent-draft-replies).
- **Hear when a mailbox stops.** If a connected mailbox stops letting HappyToHelp in, or its provider has been silent for hours, each owner gets one mail about it. The mailbox page says in plain words what happened and what to press.

**What an agent can now do**

- Read every time as an ISO time beside its number.
- Ask to write first to one customer who has never written, with `new_person` in `happytohelp.conversations.start`. The owner sees that person, how the company knows them and the exact message. Only his yes adds the person and sends it.
- Turn the away message on or off and set its words, with `happytohelp.away_message.set`. Turning it on or changing the words asks as a message to customers does.
- See which arguments a tool did not know, in `arguments_not_used`, instead of taking a whole list for a narrower one.

**Mended**

- Mail that a provider lists but does not hand over is asked for until it comes. It was given up after three tries, and an empty copy was kept.
- When a teammate writes to a client with the office in copy, the client is the customer on the ticket, not the teammate.
- Gmail mail that is moved into the Inbox later comes in.
- "Request received" and "solved" leave from the connected mailbox the customer wrote to, and nobody gets "Request received" for old mail or after a teammate has already answered.
- An old conversation comes in without the one file that is too big, and says so.
- A later import file is planned from the records it changes, so it stays quick with thousands of them. A refused undo names the newer files to undo first.

**Before you rely on it**

- **A new owner without mail still needs a link.** Sign-in works with a mailed link, a one-time link from the command the sign-in page names, or your password. Opening HappyToHelp from your Business in one step is not in this release.
- The quiet start is for new installations. If you say "ask me first" later, the assistant goes to Draft, but the away message and the two emails stay as they are until you switch them off.
- An answer written in the mailbox shows only if it is fetched before the customer writes again. In a trial with 15 such answers, 13 showed and one supplier order rightly stayed out. **One answer was missing**, because its customer had written again first.
- Replies sent while a mail provider is down can end as "unknown". Five did in that trial and never left. HappyToHelp does not send them again: look in the sent mail, and write again if they are not there.
- In a shared Microsoft 365 mailbox, answers count only if Microsoft keeps a copy there. The steps say how to turn that on.
- An agent's request to write to a new person has only the approval link so far. It does not show on your Business's Today.
- **No real Gmail, Microsoft 365 or IMAP mailbox was used.** All of this was tried on synthetic data and played providers.

**What the update changes for what is already there**

- **The assistant.** A workspace whose Business asks before customer messages, also by a general rule, goes to Draft within a minute of the update. The owner may choose automatic again on the AI page.
- **A connected mailbox.** Answers written there since the last look begin to show in tickets. "Request received" and "solved" leave from that mailbox instead of the workspace's sender. Mail of which only an empty copy was kept is asked for again.
- Your automatic messages, the away message, waiting requests, a lasting yes and scheduled replies stay as they are. In our trial the update itself sent no mail.

**No migration**, and no new grant except for the new away message tool.

**You can undo** to 0.4.122 on the same stores. It was tried on synthetic data. **First cancel replies that agents have scheduled**; read below why.

### Upgrading from 0.4.122

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. There is no migration: start 0.4.123 on the same stores.

Refresh tool discovery with `tools/list`. Answers carry an ISO time beside each number, `happytohelp.conversations.start` takes `new_person`, and there is one new tool, `happytohelp.away_message.set`, which needs its own permission. A client that reads a mailbox's `error_code` now finds a sentence there, and the ticket it is about in `error_ticket`. `AUTOMATIC_MESSAGES` (`on` or `off`) is a new, optional setup answer that counts for new workspaces only. Look at the AI page after a minute: under a Business that asks before customer messages it now says Draft.

### Returning to 0.4.122

**First cancel the replies that agents have scheduled and that still wait.** Let the agent list those tickets with `happytohelp.conversations.list` and `{"scheduled_reply":"waiting"}` and take each back with `happytohelp.conversations.unschedule`, or cancel them on each ticket under **Schedules**. Otherwise one can fall due during the change, and 0.4.122 decides alone what becomes of it. **Disconnect a Microsoft 365 mailbox that is only read**, since 0.4.122 cannot read one. Let mail that a provider still holds back arrive first: 0.4.122 does not know those notes and will not ask for it again.

Then pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.122 Worker and bindings over the same stores.

- **The away message comes back.** 0.4.122 does not know its switch, posts it when the team is away, and has no switch for it. "Request received", "solved" and the rating request stay as you set them.
- The assistant stays in Draft until somebody chooses automatic on the AI page, and 0.4.122 no longer changes it when the Business asks first.
- Answers written in the mailbox stay in their tickets, but new ones do not come in. "Request received" and "solved" leave from the workspace's sender again.
- People added by an owner's yes stay. Other requests keep waiting, and the owner's yes sends them once.

Never replay jobs, approvals or provider requests.

## 0.4.122 — 2026-12-23

See what your agent would have sent by itself before you switch it on, keep every answer a customer writes under a quoted mail, let your agent send a reply at a set time, and find every call that waits for you on your Today.

**What you can do now**

- **See what would leave without you.** **Reports → Before you switch on** has a new panel, "If you switch on". It takes the answers your agent recorded against your old tickets and counts them under the rules you have now: what would go out by itself, what would wait for your yes, and what would get no reply. It sends nothing and saves nothing.
- **Find everything that waits on your Today.** When you use HappyToHelp with a Business, your agent can now put every held call on your Today, with the words you are asked about: a first reply, a help article, a conversation it wants to start, a ticket notice, and whatever your company's policy holds. Before, that worked only for replies the agent itself had marked.
- **Say yes to a reply that goes out later.** The approval page shows the words and the time. On the ticket, **Schedules** shows what waits and which agent scheduled it, and anybody on the team can cancel it there.
- **Sign in when mail is not set up yet.** The sign-in page now names the command that prints a one-time link for you.

**What an agent can now do**

- Give a reply a time with `send_at`, see what became of it, and take it back with `happytohelp.conversations.unschedule`. A reply scheduled now needs the same yes as one sent now. One about money, or marked `ask_owner`, always asks.
- Read what would go out by itself with `happytohelp.switch_on.dry_run`.
- Name a ticket by its visible number, its old number or one of its messages. The refusal then gives the right id.

**Mended**

- An answer a customer wrote below the quoted mail was refused and lost. It now comes in.
- The team is told about every ticket on which a person waits, also when the subject reads like a payment notice.
- When mail that names a ticket waits in **Suspended**, the ticket's team is told once, and reminders to that customer pause.
- A plain wish for no more mail is understood in nine languages.
- A reviewed import can be applied after new customers have written. It failed every time.
- A later import file no longer reads back everything brought in before it, which could fail in a workspace with thousands of conversations. A preview that failed can be run again, and a refused import says what is in the way and who can change it.
- The sender's name is kept when a mail gateway passes on "Name <address>" as JSON.

**Before you rely on it**

- **A scheduled reply leaves at its time without another tap.** When it is due, HappyToHelp asks again whether agents are stopped, whether the agent still has its access and your yes, whether your policy is the same, whether anybody has written on the ticket, who would receive it, and whether one of them has asked for no more mail. If anything has changed, nothing is sent and nothing tries again; the agent finds it under `not_sent`. A rule that lets small sums go is not used for scheduled replies: they ask.
- **Mail that was refused before is now a customer's message**, so your ordinary automatic answers apply to it. Mail whose own words cannot be told from the quoted ones waits in **Suspended**. A signature or footer below a quote can come in with the message.
- The panel counts under your policy for an ordinary support agent. A rule that names one agent can change its real numbers, and replies about small sums are counted as waiting.
- Your Business has to know these requests to show them on Today. The approval link works without it. A call held for somebody other than you, or under a newer kind of policy (`/2`), has only the link.
- All of this was tried on synthetic data and played providers.

**What the update changes for what is already there**

- Requests that wait keep waiting, and your yes sends them once. A lasting yes stays as it is, with its last day.
- If your agent may write to customers without a yes only through a rule for everything (`*`), it now asks you once, at its first message.

**No migration**, and no new grant.

**You can undo** to 0.4.121 on the same stores. It was tried on synthetic data. **First cancel replies that agents have scheduled**; read below why.

### Upgrading from 0.4.121

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. There is no migration: start 0.4.122 on the same stores.

Refresh tool discovery with `tools/list`. `happytohelp.conversations.reply` takes `send_at`, and there are two new tools: `happytohelp.conversations.unschedule`, which comes with the grant for replies, and `happytohelp.switch_on.dry_run`, which comes with the one for reading conversations. No grant needs renewing. An agent whose policy lets it write to customers only through a rule for everything (`*`) asks the owner once, at its first message; he says yes, or the policy names `external`. If an import stayed stuck when it was applied, apply it again.

### Returning to 0.4.121

**First cancel the replies that agents have scheduled and that still wait.** Let the agent list those tickets with `happytohelp.conversations.list` and `{"scheduled_reply":"waiting"}` and take each back with `happytohelp.conversations.unschedule`, or cancel them on each ticket under **Schedules**. 0.4.121 would send them at their time as if a teammate had scheduled them, also when agents have been stopped since, or the owner has taken his yes back.

Then pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.121 Worker and bindings over the same stores. **Let no agent write before it has read `tools/list` again:** 0.4.121 does not know `send_at` and sends such a reply at once. A waiting request for a reply at a set time is refused there when you approve it, and nothing is sent. Other requests keep waiting, and the owner's yes sends them once. A notice that mail waits in Suspended stays in the team's inbox without a label. A lasting yes keeps its last day. An answer written below a quoted mail is refused again there. Never replay jobs, approvals or provider requests.

## 0.4.121 — 2026-12-23

See who waits in Zendesk or a mailbox your people still answer from, compare your agent's own answers with the last 90 days before it writes to anybody, and give your own yes to every reply about money.

**What you can do now**

- **See who waits, in the first hour.** Keep answering in Zendesk or in your mailbox. Your agent sees who waits there, longest first, and can prepare drafts. HappyToHelp only reads: it sends nothing, answers nothing and marks nothing as read there. Connect Zendesk under **Move in**, or a mailbox under **Settings → Email**, with its IMAP server and an app password or with Google sign-in.
- **Compare before you switch on.** After importing your old tickets, your agent can write what it would have answered to up to 90 days of messages, without seeing what your people wrote. **Reports → Before you switch on** then shows both side by side, wrong answers first, with a line for answers that speak of money when your people did not.
- **Decide about money yourself.** HappyToHelp itself now holds each reply, message or help article from your agent that gives, promises, refuses or changes money, or names a price you have not published. It waits for your yes to exactly those words, also when you have allowed ordinary replies. Before, this depended on your agent marking the reply.
- **Give a yes that ends.** A yes to ordinary replies now has a last day: 90 days ahead, or 30 days or a year if you choose. After that day the next reply asks you again. The Agents page shows the day.
- **Know what you are answering.** The approval page says at the top when the customer has written again, has asked for no more mail, or is still waiting in the desk where your people answer. It also says why a reply was not sent, and when your agent has taken its question back.
- **Trust the mail settings.** Settings says **Receiving** only once a mail has arrived at that address.

**What an agent can now do**

- Take back a question you have not answered, with `happytohelp.conversations.withdraw`.
- Open a list of who waits with `oldest_first`, read `older_waiting` and `followed_mailboxes`, and give you each ticket's own link in `url`.
- See that a draft is already waiting, in `ticket.draft_waiting`.
- Record how its answers compare, with `happytohelp.switch_on.compare`.

**What changes for agents and connected applications**

- **An agent must say what a reply does about money.** `happytohelp.conversations.reply` and `happytohelp.conversations.start` take `money`, `none` or `decides`. Where nobody reads the message first, a call without it is refused, nothing is sent and the refusal says what to add.
- **A reply over the API cannot decide about money.** It returns 409 `owner_yes_required`, or 409 `money_unstated` when the customer asked for money and the reply does not say. `reply` on the API's own `/mcp` needs `money` on every call. Send such a reply from the inbox, or let the company's agent send it.
- **Replies by the built-in AI and by a connected computer** go to a person when they are about money. The built-in AI may still repeat what a published help article says for everybody.

**Mended**

- When a teammate answers from their own mailbox and copies support, the customer no longer gets the same answer twice.
- When your policy asks you about every ticket change, your yes now also sends the customer notice named on the request.
- A dependency that reads HTML mail was updated. The weaknesses reported for the older version could not be reached here.

**Before you rely on it**

- HappyToHelp reads words about money in twelve languages, and only the plainest ones in others. Some promises can be said in ways no list knows. Then it depends on what your agent says in `money`.
- A company policy can still let small sums go: only a rule for `money` that lets it run and has a limit. See [Money needs the owner's own yes](docs/AGENT-DOOR.md#money-needs-the-owners-own-yes).
- A followed mailbox is read back 30 days, at most the newest 5,000 messages, every five minutes. An answer sent from a program that keeps no copy among the sent mail is not seen. Newsletters and automatic mail are left out and counted.
- A reply sent from HappyToHelp to somebody who waits in another desk leaves from another address and does not show there. The approval page says so. Let your people send the draft instead.
- Google sign-in needs your own Google app. An app password is quicker. It could itself send mail, but HappyToHelp stores no sending server for such a mailbox. Following a Microsoft 365 mailbox is not possible.
- Your agent judges its own answers, and one model can judge the same answer differently twice. Read the wrong ones and the ones about money yourself. HappyToHelp cannot know who is still your customer: give your agent today's list.
- All of this was tried on synthetic data and played providers.

**What the update changes for what is already there**

- Requests that wait keep waiting, with or without `ask_owner`, and your yes sends them.
- A lasting yes you gave before keeps working without a last day. Replies about money are now asked under it too. To give it a last day, take it back; the next reply asks you again.
- If your agent already follows your Zendesk, its list now also shows who wrote in the 30 days before you began.

**One migration**, and no new grant.

**You can undo** to 0.4.120 on the same stores. It was tried on synthetic data. Read below what 0.4.120 does not hold.

### Upgrading from 0.4.120

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Apply `377_switch_on_verdicts.sql` once after 376, then start 0.4.121 on the same stores. It adds columns to `switch_on_turns`, changes no existing row and needs no backfill.

Refresh tool discovery with `tools/list` before an agent writes to customers again: it must now send `money` with each reply. No grant needs renewing: `happytohelp.conversations.withdraw` comes with the grant for replies and `happytohelp.switch_on.compare` with the one for drafts. If your own code replies over the API, let it handle 409 `owner_yes_required` and `money_unstated`. See [Money needs the owner's own yes](docs/AGENT-DOOR.md#money-needs-the-owners-own-yes).

### Returning to 0.4.120

**0.4.120 does not hold replies about money by itself, and a yes to ordinary replies has no last day there.** Take that yes back on the Agents page before you return if you do not want this.

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.120 Worker and bindings over the same stores and refresh tool discovery. Keep migration 377 and its ledger entry; 0.4.120 does not use its columns.

Replies marked `ask_owner` by an agent keep waiting, and your yes sends them once. A request that HappyToHelp itself held because of money is refused when approved in 0.4.120, and nothing is sent; the agent asks again. A followed mailbox is not read in 0.4.120 and cannot send. It goes on being read when you upgrade again. A lasting yes keeps the last day you chose, which counts again after an upgrade. Never replay jobs, approvals or provider requests.

## 0.4.120 — 2026-12-22

A reply your agent marked for your own yes now shows on Today in your Business, with the exact words, whom they go to and a link to the approval page.

**What you can do now**

- **See the question where you look anyway.** When your agent marks a reply with `ask_owner`, for example because it promises a refund, credit, discount or price, it can put the question on your Today. You read the words that would go out and who would receive them, and open the approval page here to answer.
- **Trust what Today says.** Your Business reads the request here each time. If the customer writes again it stays, with a line saying that something new is there. The approval page shows you the message before you answer.
- **Not be asked about what can no longer be sent.** The request leaves Today once you have answered it, when it runs out, when the ticket is closed, when somebody else would now receive the reply, or when a fact the reply would mark as told has changed.

**What an agent can now do**

- **Pass the question on.** The answer to the held call carries `business_request`. The agent gives its `arguments`, unchanged, to `native_approval.reference` at the Business and the `need` it returns to `session.report`. The same call with the same `idempotency_key` returns the same ones.
- **Look it up.** `native_approval.read` finds marked replies too.
- **Ask afresh.** If a yes can no longer send the words, `ticket.asked_owner` says `no_answer` and the agent may write a reply that fits the ticket and ask again. Before, it was told to wait until the request ran out.

**Before you rely on it**

- Your installation must be paired with your Business, and the Business must be a version that takes such requests. Otherwise the agent gives you the approval link, as before, and nothing is lost.
- You still answer on the approval page here, not on Today. A yes covers that one reply only, also while a yes to ordinary replies is in force.
- There is no request for Today when somebody besides you has to answer, when the agent works for somebody else, or under policy catalogue 2. The approval link works in each case.
- Very long replies are cut on Today and marked as cut. The approval page has all of it.
- If the customer's data is erased or the customer is deleted while a request waits, Today can keep its own copy until the request runs out, unless your agent withdraws it there.
- On a ticket that another tool handed over, the request can stay on Today while mail cannot go out, for example because email is turned off for the workspace. A yes then sends nothing, and the page says that your yes is kept.
- A request that has left Today stays on the Agents page until it runs out. If what ended it is undone, for example the recipients change back, it can be answered there again, also after your agent has asked afresh. Each yes sends the words shown with it.

**Requests already waiting** can be put on Today too: the agent repeats its call with the same `idempotency_key`.

**No migration** and no new grant.

**You can undo** to 0.4.119 on the same stores. It was tried on synthetic data. An entry that is already on Today stays there with its old words after going back and cannot be opened from there; answer it on the Agents page or by the approval link.

### Upgrading from 0.4.119

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Then start 0.4.120 on the same stores. There is no migration.

Refresh tool discovery with `tools/list`. No grant needs renewing. For a marked reply that already waits, the agent repeats its call with the same `idempotency_key` and passes on the `business_request` it gets. See [Replies that need the owner's own yes](docs/AGENT-DOOR.md#replies-that-need-the-owners-own-yes).

### Returning to 0.4.119

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.119 Worker and bindings over the same stores and refresh tool discovery.

Marked replies keep waiting on this installation's `/agents` page, and a yes there sends once. 0.4.119 does not answer your Business about them, so one that is already on Today stays there with the words it last had, and its link does not open from Today. Answer it on `/agents` or by the approval link. Ordinary requests work as before. Never replay jobs, approvals or provider requests.

## 0.4.119 — 2026-12-22

Your answer to a reply your agent marked now counts whenever you give it, also after the customer has written again.

**What you can do now**

- **Answer hours later.** If anything has been said on the ticket since the reply was written, the approval page shows it above **Approve**. Your yes then sends exactly the words you were shown, once.
- **See what arrives while you decide.** If something new comes in between your look and your press, your answer is not used. The page shows you the new message and asks again.
- **Say yes when it is too late to send.** If the words can no longer be sent, for example because the ticket was closed, somebody else would now receive them or the customer asked not to be written to, nothing is sent. The page says your yes is kept, and your agent is told.
- **Get to the question from your mail.** The email about a customer who has waited 8 hours links to your agent's marked reply for as long as it waits.

**What an agent can now do**

- **Tell the customer "I have asked"** without cancelling its own question.
- **Find your answer.** `ticket.asked_owner` in `happytohelp.conversations.read` says what was asked, your yes or no, and what to do next.
- **Not miss it.** `happytohelp.conversations.list` with `needs_reply: true` names under `owner_answers` each ticket where you said no, or said yes and nothing was sent, and the customer has had no reply since.
- **Repeat its call safely.** It gets your recorded answer. The same words under a new key do not ask you twice.

**Before you rely on it**

- One yes still covers one reply only. It gives no lasting permission, and a no never sends.
- A reply that promises money and is **not** marked still goes out under a lasting yes. HappyToHelp does not read the words to decide.
- After a yes that could not be sent, your agent writes a reply that fits the ticket and is told to give no more than you agreed to. That reply follows your usual rules, so under a lasting yes it goes without asking. HappyToHelp does not check its words.
- Nothing new wakes an agent when you answer. It sees your answer the next time it looks.
- `owner_answers` covers 30 days after your answer and looks at the newest 500 approval requests. A ticket leaves it when the customer gets a reply or the ticket is solved.
- What was asked is shown to the agent's own sponsor and to whoever may answer the request. Connected applications do not get it.

**Requests already waiting** keep waiting when you update, and you can answer them as above. A no given before the update, or a yes that sent nothing, shows in `owner_answers` while that customer still has had no reply.

**No migration** and no new grant.

**You can undo** to 0.4.118 on the same stores. It was tried on synthetic data.

### Upgrading from 0.4.118

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Then start 0.4.119 on the same stores. There is no migration.

Refresh tool discovery with `tools/list`. No grant needs renewing: an agent that may read tickets sees `ticket.asked_owner`, and one that may list them sees `owner_answers`. See [Replies that need the owner's own yes](docs/AGENT-DOOR.md#replies-that-need-the-owners-own-yes).

### Returning to 0.4.118

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.118 Worker and bindings over the same stores and refresh tool discovery.

0.4.118 ties a marked reply to the ticket as it was read. A waiting one still sends on your yes if nothing was said on the ticket since; otherwise the yes is refused and nothing is sent. `ticket.asked_owner` and `owner_answers` are gone until you upgrade again; the answers stay recorded. Never replay jobs, approvals or provider requests.

## 0.4.118 — 2026-12-22

Your support agent can now see the customers who wait for an answer in a Zendesk you still use, and a reply it marks as giving something away waits for your own yes.

**What an agent can now do**

- **See who waits in Zendesk.** `happytohelp.conversations.list` with `needs_reply: true` also lists customers who wrote in Zendesk after HappyToHelp began to follow it, while the ticket is New or Open there. `other_desk` gives the ticket number and status there.
- **Bring Zendesk up to date.** `happytohelp.import.zendesk.pull` and `.status` do it over your Zendesk connection. The first pull waits for one yes from you. Later pulls run without asking.
- **Ask you before giving something away.** It sets `ask_owner` on a reply that gives a refund, credit, discount or price, or goes beyond what you promised. That reply waits for you whatever you allowed before, and your yes sends that reply only. This is also how it asks you a question.
- **Show where a draft has its details from.** Dates, amounts, order numbers and payments are listed as written down, said only by the customer, or not found. You see the same list on the approval page.
- **Read and set AI replies.** `happytohelp.ai_replies.read`, `.draft`, `.off` and `.auto`.
- **Open held mail.** `happytohelp.held_mail.list`, `.read` and `.release` do what the **Suspended** page does.

**Before you rely on it**

- A reply that promises money and is **not** marked still goes out under a lasting yes. HappyToHelp does not read the words to decide.
- The Business does not show a marked reply yet. Your agent must give you its approval link.
- If the customer writes again, or another reply is sent, before you answer a marked reply, your yes sends nothing and the agent must ask again. So the agent should tell the customer first, then ask.
- Tickets that already waited in Zendesk before HappyToHelp began to follow it are not in `needs_reply`. List them once with `moved_in: true`.
- An answer sent from HappyToHelp does not show in Zendesk. While your team answers there, let the agent save drafts.
- Released mail whose sender is not proven is not in `needs_reply`. The agent finds it under `released` in `happytohelp.held_mail.list`. Held mail is deleted after 14 days.

**Start and keep the Zendesk copy**

By pull: in Zendesk Admin Center, open **Apps and integrations → APIs → OAuth clients** and add a client of kind **Public**, with the redirect URL `https://<your HappyToHelp>/api/move-in/zendesk/callback` and the scopes `read` and `hc:read`. In HappyToHelp, open **Settings → Move in existing support history → Zendesk**, enter your subdomain and the client's identifier, choose **Connect** and allow it. The agent then pulls about once an hour. You take the yes back on the **Agents** page.

By file: an agent with its own read access to Zendesk sends the changed tickets with `happytohelp.import.upload`, `.plan` and `.apply`. `scripts/split-zendesk-export.mjs --previous` also carries over tickets deleted or marked as spam there. Send a file only when something changed: each applied file adds about half to one megabyte to the database per thousand tickets. A policy that asks about access changes asks for every file.

Following sends nothing to any customer and no unread mail to you.

**Your policy can now be your yes**

A rule in your company's policy that names customer sends and lets them go is your yes, for every kind of send, and nothing asks first. With only a rule for all classes, or no rule, the first of each kind still asks. A limit, review or approval rule, a block, Stop and a marked reply decide as before.

**What changes for owners who get mail today**

- While an agent answers customers, a message in a ticket it looks after mails you only when it has waited 8 hours without an answer, once for that wait. This replaces the one-hour and one-day waits of 0.4.117. If the agent's answer waits for your approval, the mail is called **An answer waits for approval** and links to it.
- A ticket that a person took over, or that was handed to a person, mails after about a minute as before. When the agent's access ends, what was held back goes out.
- An agent counts as answering for seven days after a reply, sent or waiting for approval.

**Grants.** The pull and its status use the existing `happytohelp.import` scope. Seven scopes are new, each a tool's own name: `happytohelp.ai_replies.read`, `.draft`, `.off` and `.auto`, and `happytohelp.held_mail.list`, `.read` and `.release`. Agents you already have gain none until the owner gives them. Changing AI replies needs the sponsor's permission to manage Settings, and held mail needs permission to manage conversations. A draft's details are checked only against records the grant opens: without the facts, people and articles scopes it shows less.

**One migration** adds an index and changes no row.

**You can undo** to 0.4.117 on the same stores. It was tried on synthetic data.

### Upgrading from 0.4.117

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Apply `376_waiting_in_other_desk.sql` once after 375, then start 0.4.118 on the same stores. It adds one index, changes no row and needs no backfill.

Refresh tool discovery with `tools/list`. To let an agent read and set AI replies or open held mail, the owner renews its grant with those tools' own names. Follow [Work beside a Zendesk that is still in use](docs/moving-in.md#work-beside-a-zendesk-that-is-still-in-use), [Replies that need the owner's own yes](docs/AGENT-DOOR.md#replies-that-need-the-owners-own-yes), [Decide whether AI answers customers by itself](docs/AGENT-DOOR.md#decide-whether-ai-answers-customers-by-itself) and [Find held mail](docs/AGENT-DOOR.md#find-held-mail-and-release-it-into-a-ticket).

### Returning to 0.4.117

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.117 Worker and bindings over the same stores and refresh tool discovery. Keep migration 376 and its ledger entry.

0.4.117 does not follow Zendesk. Its `needs_reply` leaves out customers who wait there, and a later file refuses a ticket that changed, as before. Imported tickets, messages and released mail stay as ordinary tickets. A reply marked `ask_owner` or a first pull that still waits for a yes is refused when approved in 0.4.117, and nothing is sent or read; the agent asks again. A first send under a policy rule that names customer sends asks again unless a yes is already recorded. The new tools are gone until you upgrade again, and unread mail follows the one-hour and one-day waits of 0.4.117 again. Never replay jobs, approvals or provider requests.

## 0.4.117 — 2026-12-22

Your support agent is now told what the owner's yes covers and whether customer mail arrives at all, never sends the same reply twice, can see what your other tools said about a customer, and can carry "never write to me again" between your tools.

**What an agent can now do**

- **Know where it stands.** A reply that waits for approval says what this yes covers, what it does not, that it is sent by itself once approved, and how to allow ordinary replies. The start and an empty queue say whether customer mail reaches HappyToHelp, when the last message came, what is missing and who can fix it.
- **Correct a wrong call.** A refused argument is named, with what is accepted and an example where the form is not obvious. The value you gave is never repeated.
- **Know who waits.** Poll `happytohelp.conversations.list` with `needs_reply: true` for people waiting for an answer. On a large queue this read now costs much less.
- **Not send twice.** Sending the same words again before the customer writes returns the reply already sent.
- **See what other tools know.** `happytohelp.facts.record` keeps payments, parcels, invoices, bookings and promises beside the customer. `happytohelp.facts.list` shows what is new and not yet told, and a reply or first message marks what it tells with `tells`. Recording sends nothing.
- **Carry a wish not to be written to.** `happytohelp.opt_outs.changes` reads every mark set or taken back since last time. `happytohelp.opt_outs.bring` brings in wishes that people told another tool.

**What changes for owners who get mail today**

- **Unread customer messages** still reach you while an agent is answering. They now leave out messages the agent has already answered, and where an agent has answered customers in the last seven days a message waits an hour first. You are still mailed about one the agent has not answered within that hour, also while it is working on it. An agent’s first answer, or its first after a quiet week, gets no such hour.
- While a reply waits for your approval, the unread mail for that customer is held back. It goes out when you decline it, when it expires, or at the latest when the customer has waited a day. Nothing else mails you that an approval waits, so decide them where your agent links to them.
- Receipts, payment notices and mail from no-reply senders get no automatic answer.
- A message that plainly asks for no more mail, such as "stop emailing me", gets no automatic receipt, solved notice or AI answer. It still waits for you. It is read in English only, and marking the person is what makes the wish hold.
- While **Email customers and your team about conversations** is off, the chat no longer tells visitors you will email them.
- The chat on your help-centre pages now follows **Require email**. If you switched it off, those pages stop asking, and such a visitor reads your answer in the chat.
- The default "request received" mail promises a reply time only if you filled in **Expected reply time**. Text you saved yourself stays as it is.

**Waiting requests and a new policy**

- A request that waits for the owner now lives through a new policy that still allows it. A policy that blocks the act, asks somebody else, or sets a limit or review ends it, and its page says why.
- A yes counts only for what its page showed. If a new policy changes what a yes would do, nothing is used up and the page shows the new effect.

**What an agent may no longer do**

- Reply to a person who asked not to be written to, on a ticket where they wait for no answer and have written nothing since they asked. It can still answer what they write, and a teammate can write as before.

**Grants.** Four scopes are new: `happytohelp.facts.record`, `happytohelp.facts.list`, `happytohelp.facts.update` and `happytohelp.opt_outs.bring`. Agents you already have gain none until the owner gives them. Reading changed wishes uses the existing `happytohelp.people.read`. Recording, listing and changing facts also needs the sponsor's permission to manage contacts.

**What to know**

- A fact is what another tool said at a given time. It is not proof. Its age is shown, and nothing refreshes it by itself.
- A fact reaches a customer only by their proven address or by naming them. Others wait on the **Contacts** page, where someone says whose they are or removes them.
- A receipt is recognised by its sender name or subject, so an unusual one can still get an automatic answer.
- Past changes to wishes last as long as the security log. After that a first read still lists marks that stand, but not old take-backs.
- An unsubscribe from a newsletter is kept apart and holds nothing back here.
- A list that names a person erased here is refused whole, with the places to remove.

**There is no migration.**

**Before you undo:** 0.4.116 does not know facts or wishes brought from another tool. Follow the steps below first, or its people list stops working and erasing a person can leave facts about them behind.

### Upgrading from 0.4.116

There is no migration. Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, back up D1, R2 and Durable Objects together, then start 0.4.117 on the same stores.

Refresh tool discovery with `tools/list`. To let an agent use facts or bring in wishes, the owner renews its grant with `happytohelp.facts.record`, `happytohelp.facts.list`, `happytohelp.facts.update` or `happytohelp.opt_outs.bring`. Without that, those tools stay closed. Follow [Keep what other tools say](docs/AGENT-DOOR.md#keep-what-other-tools-say-about-a-customer) and [Keep that wish the same](docs/AGENT-DOOR.md#keep-that-wish-the-same-in-every-tool).

### Returning to 0.4.116

Pause and drain again. Before you start 0.4.116, run these two statements on the D1 database, after the backup:

1. `DELETE FROM context_tracked_events WHERE type='CUSTOMER_FACT' AND subject_id LIKE 'address:%';` Facts stored under an address are not removed by the older erasure. The tool that recorded them can record them again after you upgrade.
2. `UPDATE contacts SET metadata_json=json_set(metadata_json,'$.do_not_write.message_id','brought','$.do_not_write.conversation_id','brought') WHERE json_extract(metadata_json,'$.do_not_write.opt_out') IS NOT NULL;` Without this, 0.4.116 refuses `happytohelp.people.read`, and `happytohelp.conversations.read` for a marked person's ticket, with `output_invalid`. With it the marks stay in force. Its pages can link such a mark to a ticket that does not exist.

Restore the recorded 0.4.116 Worker and bindings over the same stores and refresh tool discovery. The new tools are gone until you upgrade again. 0.4.116 can remove the list of other tools' wishes from a contact when your site sends new signed details for that customer, so compare `happytohelp.opt_outs.changes` after you upgrade again. Requests carried through a new policy end at the next look in 0.4.116, and the agent then asks again. 0.4.116 answers automatically a message that asks for no more mail, unless the person is marked, and its help-centre pages ask every visitor for an email. A notification saved without a reply time keeps working. To save it again in 0.4.116, fill in **Expected reply time**, and give every `{{expected_reply}}` you wrote a fallback such as `{{expected_reply | We will get back to you.}}`. An older version also has the older unread mail: one for every customer message, answered or not. Never replay jobs, approvals or provider requests.

## 0.4.116 — 2026-12-22

An owner who opens a request from an agent now always sees what waits, and one button that lets him answer it. Every yes he gives is carried out by itself.

**What an owner sees**

- **Signed in, but not able to answer.** After the first claim, a link from `rer signin` or **Open HappyToHelp** in Business, `/agents` said "No installer grants for this workspace" while requests waited. It now says how many wait and what each one is. A request's own address shows what the agent asks. Both say why he cannot answer yet and have one button, **Email me a sign-in link**.
- **Signed out.** The same addresses offer **Email me a sign-in link** and **Use your password**.
- **Back to the request.** Each of these ways leads back to the request he opened, also through a second factor.
- **No mail from this installation.** The page says so and explains the one-time link. It no longer offers a mail that cannot leave, also when a managed mailbox is not active. Holding automatic customer mail does not hold sign-in mail.

**What a yes does**

- A yes to one reply or article no longer closes the others that wait. Each waits for its own answer, in any order, and is sent or published once.
- A yes given while the policy from Business has run out is no longer used up. The page says so, and the request waits for the same yes a minute later.
- A customer never hears the same thing twice. When the agent has meanwhile answered afresh, a late yes to the old words sends nothing.

**For agents**

- `GET /agents/api/approvals` no longer answers an owner with an empty list while requests wait. It lists them with a `sign_in` object that names the sign-in that opens them.
- Repeat a waiting call with the same `idempotency_key` to see its answer. If the answer names a `standing_approval`, the owner now allows this kind. Do not send the waiting call again under a new key unless it cannot wait. Follow [When the first replies wait together](docs/AGENT-DOOR.md#when-the-first-replies-wait-together).

**Who may answer has not changed.** Whoever holds the deployment can open a `rer signin` session, an agent included, so that session reads and never decides. Teammates, other workspaces and visitors see no more than before.

**Also changed.** The HappyToHelp link on the agent pages opens the inbox. Too many sign-in requests now get a sentence instead of a bare error.

**What to know**

- A request made under an older revision of the company policy is still refused when he says yes. The agent has to ask again.
- Requests that wait beside a standing approval stay on `/agents` until they are answered or their 30 days are over.
- On an account with a password, a `rer signin` session can still answer, as before.

**There is no migration.**

### Upgrading from 0.4.115

There is no migration. Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Start 0.4.116 on the same stores.

Refresh tool discovery with `tools/list`: the descriptions of tools that wait for the owner changed. No scope, grant or setting changes. Requests that wait keep waiting and can be answered after the upgrade. A request that an earlier version closed stays closed, so the agent asks again.

### Returning to 0.4.115

Before you return, let the owner answer what waits. In 0.4.115 the first yes to a kind closes the other waiting requests of that kind, and a yes given while the policy has run out is used up.

Pause and drain again. Restore the recorded 0.4.115 Worker and bindings over the same stores and refresh tool discovery. There is no migration to keep or reverse. Answers already given and standing approvals stay. An owner in a `rer signin` session sees an empty Agents page again: he has to sign in with a mailed link and then open the request's address once more. Never replay jobs, approvals or provider requests.

## 0.4.115 — 2026-12-22

Your support agent can now write first to people you already deal with, leave alone whoever asks for it, and move a whole Zendesk account in over several files.

**What an agent can now do**

- **Write first, by email.** `happytohelp.conversations.start` sends service mail, such as a changed appointment, to 1 to 20 people already in your workspace. Each person gets their own conversation and never sees another person's address. It is not a newsletter tool. The result says who was left out and why: they asked not to be written to, mail to them bounced, their email is off, they are blocked or being erased, or no proven address is recorded. Repeating a call with the same key never mails twice.
- **Leave a person alone.** `happytohelp.people.do_not_write` marks a person who asked not to be written to, from the message in which they said so. A teammate can do the same from the ticket or contact page. The mark covers every ticket and every contact with that address, and can be taken back.
- **Move a whole Zendesk account.** An agent can import many files, one after another. Each review names the records it refuses, and `status` compares what arrived with what is in the workspace. `scripts/split-zendesk-export.mjs` makes the files from Zendesk's own exports, also for a catch-up after the mail has moved. Follow [Moving in](docs/moving-in.md).
- **Find who is waiting after a move.** `happytohelp.conversations.list` takes `moved_in` and `source_ticket_id`. `note_count` now counts imported notes and notes added by connected tools.

**Who approves a first message**

- The owner is asked every time and sees the exact words, each person who gets them and each person left out. The yes covers only that.
- **Exception: a call can send without asking.** If your company policy has its own limit for outside messages, that rule decides instead. Inside the limit, the agent writes to these people and nobody is asked first. To see every first message, set a review for outside messages, or do not give this grant.

**What the do-not-write mark does**

- Held back: confirmations, solved and closed notices, surveys, workflow and problem notices, automatic AI answers by email, replies scheduled before the mark, and first messages.
- Still sent: a direct reply by a teammate or an agent, automatic answers outside email such as in a chat they open, and account mail such as sign-in links.

**Grants.** Two scopes are new: `happytohelp.conversations.start` and `happytohelp.people.do_not_write`. Agents you already have gain neither until the owner gives them. The changes to moving in and to lists keep their scopes. A signed `/2` policy must list the surface `happytohelp.conversations.start.customer`, or every first message is refused.

**Also changed.** A follow-up ticket shows its own reference in mail. Before, it showed "Request #FOLLOWUP".

**What to know**

- First messages leave at 10 a minute unless your installation sets another pace. The rest wait. If agents are paused when a message's turn comes, it is not sent, and resuming does not send it later. Its status says so. The same holds when the person asks not to be written to while it waits.
- An address that somebody only typed into another tool's form is not proven, so a first message never goes there.
- Known bounces come from delivery reports and from Resend's delivery events. Other bounces are not known.
- The mark does not stop a direct reply, also when the agent has a standing yes for replies. The result says that the mark is there, and so does the approval when the owner is asked.
- A mark on a contact who only typed an address in a chat covers that contact, not other contacts with the address.
- Mail already held for a provider key is not checked against the mark again when it is released.
- A ticket that an import file refused is remembered as refused. Correct the file before you apply it, or undo that file first.
- Zendesk due dates, private-group tickets, suspended tickets and the blocklist do not come across. The guide says what a person does with each.
- Large accounts take time. An invented shop with 4,000 tickets made 69 files and took 40 minutes on one local machine. No real Zendesk account was used in the checks.

**There is one migration,** `375_started_conversation_erasure.sql`. It adds one trigger that stops an approval from being saved while a person it names is being erased. It changes no existing row.

**Before you undo:** 0.4.114 ignores the do-not-write mark. It can write to somebody who asked not to be written to. Read the steps below first.

### Upgrading from 0.4.114

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Apply `375_started_conversation_erasure.sql` once after 374, then start 0.4.115 on the same stores. It adds one trigger, changes no existing row and needs no backfill.

Refresh tool discovery with `tools/list`. To let an agent write first or set the do-not-write mark, the owner renews its grant with `happytohelp.conversations.start` or `happytohelp.people.do_not_write`. Without that, nothing changes for the agent. Check the company policy before you give the first one: a limit for `external` work lets a call send without asking. A signed `/2` policy must list `happytohelp.conversations.start.customer`. Follow [Write first](docs/AGENT-DOOR.md#write-first-to-people-the-company-already-deals-with) and [Leave a person alone](docs/AGENT-DOOR.md#leave-a-person-alone-who-asks-for-it).

### Returning to 0.4.114

**0.4.114 ignores the do-not-write mark. It can write to somebody who asked not to be written to**, for example with a confirmation or a notice that their ticket was solved. Before you return, write down everyone whose `do_not_write` is set in `happytohelp.people.read`. Then keep outgoing email off in **Settings → Email**, or block those contacts, until you no longer need the older version.

Let first messages that still wait leave before you return, or accept that they are lost: 0.4.114 does not send them and does not say so. Pause and drain again. Restore the recorded 0.4.114 Worker and bindings over the same stores and refresh tool discovery. Keep migration 375 and its ledger entry. 0.4.114 runs with its trigger in place. Conversations that an agent started stay as ordinary tickets, and imported records stay. The two new tools are gone until you upgrade again, and a first message that still waits for a yes cannot be approved. Marks stay on their contacts and count again after an upgrade, with one exception: 0.4.114 removes a mark when your site sends new signed details for that customer. Compare your list after you upgrade again. Never replay jobs, approvals or provider requests.

## 0.4.114 — 2026-12-22

Your support agent can now carry a week on its own: answer requests another tool handed over, stay on the right customer, tag and report the week, and not be woken by out-of-office mail.

**What an agent can now do**

- **Answer a handed-over request.** A ticket another tool opened through `POST /api/v1/conversations`, such as a contact form, is answered by email, and the customer's answer returns to the same ticket. If that is not possible, nothing is saved and the agent is told why.
- **Answer after a ticket closed.** `follow_up: true` on `happytohelp.conversations.reply` opens the linked follow-up ticket and sends the reply there, once. It passes the same policy and approval as any reply, and the approval says that it opens a follow-up.
- **See whether an address is proven.** `happytohelp.conversations.read` and `happytohelp.context.read` say whether the customer's address was proven by signing in or by authenticated mail, or was only typed or recorded.
- **Tag tickets.** `happytohelp.conversations.update` takes `add_tags` and `remove_tags`, by name.
- **Report the week in one call.** `happytohelp.reports.read` adds how many people wrote, the topics by tag, and which tickets are still open.
- **Find and set aside automatic mail.** `happytohelp.conversations.list` takes `automatic_mail`. `happytohelp.conversations.no_reply_needed` says that nobody waits on one email, and can be taken back.
- **Read the team's private notes**, if the owner allows it, with `happytohelp.notes.read`.

**Grants.** Two scopes are new, and no existing grant includes them:

- `happytohelp.conversations.no_reply_needed`: renew the grant to include it.
- `happytohelp.notes.read`: nobody gets it until the owner grants it. The notes are for teammates, never for customers.

The other tools above keep their scopes, so their grants need no renewal. The address proof appears only when the grant also includes `happytohelp.people.read`.

**What changes for incoming mail**

- **Automatic mail stays quiet.** An out-of-office answer that carries a standard mark stays on its ticket. It no longer reopens a solved ticket, opens a second one or counts as somebody waiting. This holds on handed-over requests too, where it does not confirm the typed address.
- **A failed delivery shows where it belongs.** A standard delivery report joins the ticket as "Not delivered to" the address, with the reason, and marks that answer as bounced.
- **Newsletters and other list mail now wait for an answer.** They can come from a person, so they reopen a ticket and wait until somebody answers, solves or marks them. The exception is a mailing that carries both `Precedence: bulk` and one-click unsubscribe (`List-Unsubscribe-Post`): mailing programs send that and people do not, so it waits for nobody. `List-Unsubscribe`, `List-Id` or a bulk mark alone does not tell the two apart.
- **An absence notice without a mark still waits** like a customer's mail. An agent can mark it. Mail from a `no-reply` address waits too.

**What changes with your Business**

- A first reply or first article can be answered from the Business for the full 30 days, also after the agent's grant ends and after Stop and Resume. A request already open there keeps its deadline.
- Customer turns are now counted when the app uses the customer mailbox key from `mail.mailbox`. A Stop ends that key: turns are not counted until you Resume, call `mail.mailbox` again and deploy the new key. `happytohelp.integrations.read` says so.

**What to know**

- **A proven address still shows as verified on a form ticket.** If a customer proved an address before, it shows as verified on a request that names it, although the form does not prove who sent the request. The detail says so; the approval page does not. Check before you share account details.
- **A new email never joins a handed-over request.** It opens its own ticket. Only an answer to that ticket's mail joins it.
- An agent still cannot answer a ticket from HappyToHelp's own request form or customer portal.
- A closed ticket gets one follow-up this way. If the customer's address was proven only by answering on the closed ticket, the follow-up is refused.
- An email marked as needing no reply no longer counts as the customer's own words. An address that only that email confirmed is unverified again until the mark is taken back. Mark only a machine's mail, and solve the ticket when a person wrote.
- A ticket that holds automatic mail gets no automatic customer notices. Mail with a weaker mark, such as list mail, gets no AI reply.
- Mail already stored keeps its earlier classification, and counts already sent stay sent.
- Delivery reports that do not return HappyToHelp's own mail stay in Suspended.
- Under policy catalogue 2, `happytohelp.conversations.update` changes only the priority, so tags need catalogue 1.
- Lists in `/api/v1` now refuse a filter they do not have with 400 and name the ones they do. Check any script that sent a misspelled filter.

**There is no migration.** To undo, return to 0.4.113 on the same stores.

### Upgrading from 0.4.113

There is no migration. Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Start 0.4.114 on the same stores.

Refresh tool discovery with `tools/list`. Renew the agent's grant to include `happytohelp.conversations.no_reply_needed`. Add `happytohelp.notes.read` only if the owner wants the agent to read private notes. The changed inputs and outputs of `happytohelp.conversations.list`, `happytohelp.conversations.read`, `happytohelp.conversations.reply`, `happytohelp.conversations.update`, `happytohelp.context.read` and `happytohelp.reports.read` keep their scopes. Follow [Mail nobody waits on](docs/AGENT-DOOR.md#mail-nobody-waits-on) for the reply queue.

If this app uses the customer mailbox key from `mail.mailbox`, read `business_reporting` in `happytohelp.integrations.read` after the start. It should say `on`. After a Stop and Resume, call `mail.mailbox` again and deploy the key it gives.

### Returning to 0.4.113

Pause and drain again. Restore the recorded 0.4.113 Worker and bindings over the same stores and refresh tool discovery. There is no migration to keep or reverse. Tags, follow-up tickets, private notes, delivery reports and marked emails stay as ordinary data. 0.4.113 treats a marked email as automatic mail, and has no tool to take the mark back. Its older rules apply to new mail: automatic answers reopen solved tickets again, and list mail does not wait. Requests for a first yes stay open on `/agents`, but the Business can read them only while the agent's grant and policy lease last. Under the customer mailbox key, counting is off again and counts not yet sent are dropped. Never replay jobs, approvals or provider requests.

## 0.4.113 — 2026-12-22

Before you turn support sending on, you can now see what your manager agent would have done with recent real customer messages, beside what happened.

**Where it is.** Open **Reports → Before you switch on**. While sending is off, **Settings → Email** links to it. You need permission to view reports, and you see only the tickets you can already open.

**What it shows.** Each customer message has three columns: what the customer wrote, what your manager would have done, and what happened. The manager can say it would have replied, with the exact words, done something without replying, waited for you, or left it alone. The totals and everything it needs from you are at the top. Choose the last 7, 14, 30 or 90 days.

**Nothing is sent.** Recording an answer sends nothing. It creates no draft or notification and changes no ticket or queue. A customer never sees it.

**To fill the page,** ask your manager to go through your recent support messages and record what it would have done with each one. The page gives you the words to use.

- `happytohelp.switch_on.read` lists the messages and shows a conversation as it stood when the customer wrote. It uses the `happytohelp.conversations.read` grant.
- `happytohelp.switch_on.propose` records what the manager would have done. `happytohelp.switch_on.outside` records an answer sent another way, or that nobody answered. Both use the `happytohelp.conversations.draft` grant, and the person sponsoring the agent must be allowed to reply.
- There is no new grant. An agent that already has both can start after it refreshes its tools.

**"We don't know" means exactly that.** HappyToHelp has no reply to that message, and nobody has said what happened. It cannot see answers sent from your own scripts or another mailbox. Choose **I answered elsewhere** or **Nobody answered** to settle it. The manager never replaces what a person marked.

**What to expect**

- Several messages in a row from one customer count as one. If your scripts answered between them, they stay one message until you or your manager record those answers.
- A reply written while sending is off counts as saved in HappyToHelp and is shown as not emailed. That message has no **I answered elsewhere** button.
- Your manager can replace its own record of an outside answer but cannot withdraw it. You can clear it on the page.
- If a ticket was merged into one that a teammate with limited access cannot open, that teammate reads "There is no reply in HappyToHelp".
- Erasing any message in a ticket removes everything recorded here about that ticket.

**The upgrade runs one migration.** `374_switch_on_turns.sql` only adds: one table for these records, a rule that clears them on erasure, and one index on your existing messages. The time to build that index on a very large live table has not been measured, so allow for it when you choose when to upgrade.

### Upgrading from 0.4.112

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Apply `374_switch_on_turns.sql` once after 373, then start 0.4.113 on the same stores. It adds one table and its index, one erasure trigger and one index on `messages`. It changes no existing row and needs no backfill. The time to build the index on a very large live `messages` table has not been measured, so keep writers paused until the migration finishes.

Refresh tool discovery with `tools/list`. There is no new scope: `happytohelp.switch_on.read` uses `happytohelp.conversations.read`, and `happytohelp.switch_on.propose` and `happytohelp.switch_on.outside` use `happytohelp.conversations.draft`. Follow [Show the owner what you would have done](docs/AGENT-DOOR.md#show-the-owner-what-you-would-have-done), then ask the owner to open Reports, Before you switch on. Keep support sending as it is; this release does not turn it on.

### Returning to 0.4.112

Pause and drain again. Restore the recorded 0.4.112 Worker and bindings over the same stores and refresh tool discovery. Keep migration 374 and its ledger entry. Its table and indexes stay, and 0.4.112 does not use them. The erasure trigger keeps working, so erasing a message still removes what was recorded about its ticket. The page and its three tools are gone until you upgrade again, and the records are still there when you do. Never replay jobs, approvals or provider requests.

## 0.4.112 — 2026-12-22

An agent can now work a support queue, an outage and a first customer from what HappyToHelp tells it.

- **The queue says who wrote and what they asked.** Each row of `happytohelp.conversations.list` can carry the customer's name and email and the start of their latest message. Names and addresses need `happytohelp.people.read`. The message needs `happytohelp.conversations.read`. Filter by `requester_id` or an exact `email` to find a customer's other tickets.
- **Tickets go to a named teammate.** `happytohelp.teammates.list` gives the ID and name of the people who can take a ticket.
- **Spam closes silently.** `happytohelp.conversations.spam` blocks the sender and solves the ticket, and sends them nothing. The block applies to that sender everywhere in the workspace, and their later mail waits in Suspended mail. It closes one ticket: their other open tickets stay open. A teammate can undo it by unblocking the contact and reopening the ticket.
- **Tickets about one problem stay together.** `happytohelp.conversations.link` groups them. List with `problem_id` to find everyone who wrote, and use `latest_reply_at` to tell each person once. Customers are not told about the group. See [Answer many tickets about one problem](docs/AGENT-DOOR.md#answer-many-tickets-about-one-problem).
- **Quoted help articles read as words.** Agents used to see an internal reference in their own replies. They now see the text, limited to articles the sponsoring person may read.
- **The support address and article links are there to give out.** `happytohelp.integrations.read` returns the address customers write to, whether mail can arrive and leave, and the help center and contact form links. `happytohelp.articles.read` returns `public_url` once anyone can open the article.
- **Reports and settings need less.** Leave out `end` for a one-day report. An unusable range now says why. `happytohelp.settings.read` no longer needs a project ID.

**New grants.** `happytohelp.teammates.list`, `happytohelp.conversations.spam` and `happytohelp.conversations.link` each have their own scope. Renew an existing grant to include them.

**Changed answer.** A full `happytohelp.conversations.read` now gives `history_count` instead of `history`. Pass `include_history: true` to get the history.

**Customer names in mail.** A customer with no name in HappyToHelp now gets the one in their own email, so automatic mail may greet them by it. A name already set is never replaced.

**Tickets and replies are counted in your Business.** If you deployed HappyToHelp with your Business's `mail.sender` key and linked one workspace, counting starts by itself when you upgrade. There is nothing to set, and `H2H_TURN_REPORTING` is gone.

- Each count sends only a type, ticket opened or customer replied, and a random key. It sends no name, address, message or ticket. Past tickets are not sent.
- The key decides which Business gets the counts, as it does for mail.
- Stop in the Business ends counting and drops counts still waiting. After Resume, only new tickets and replies count.
- Counting stays off with the customer mailbox key from `mail.mailbox`. Keep that key, because customer mail needs it.
- `business_reporting` in `happytohelp.integrations.read` says whether counting is on, and why not when it is off. See [Reporting controls](docs/AGENT-DOOR.md#reporting-controls-and-recovery).

### Upgrading from 0.4.111

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Deploy 0.4.112 over the same stores. Keep migration 373 and its ledger entry. No migration or backfill is needed.

Remove `H2H_TURN_REPORTING` if you set it by hand; it has no effect now. Refresh tool discovery with `tools/list` and renew agent grants to add the three new scopes. An agent that uses ticket history must pass `include_history: true`. Read `business_reporting` in `happytohelp.integrations.read` to see whether your Business receives counts.

### Returning to 0.4.111

Pause and drain again. To settle counts that are still waiting, run the SQL in [retained-store undo](docs/AGENT-DOOR.md#upgrade-and-retained-store-undo) and check that none remain. If you skip it, 0.4.111 retires them instead of sending them. Counts your Business already received stay, and 0.4.111 sends no new ones.

Restore the recorded 0.4.111 Worker and bindings over the same stores, keep migration 373 and refresh tool discovery. Discard held queue cursors. Never replay jobs, approvals or provider requests.

Blocked senders stay blocked, names stay, and linked tickets stay linked. People can change all three in the dashboard. In 0.4.111 agents see article references instead of quoted words, a full ticket read includes its history again, and `happytohelp.settings.read` needs `project_id`.

## 0.4.111 — 2026-12-22

Agents can now reach every article and customer they are allowed to see. `happytohelp.articles.list` finds a permitted article by title however many matches the agent cannot read, and `happytohelp.people.read` continues past the first 100 customers. When there is more, the answer carries `next_cursor`. Pass it back as `cursor` with the same search.

A manager's first reply, first article and first customer notice now wait 30 days for the owner instead of one. An owner who has been away still sees the exact words on the installation's own `/agents` page. A yes sends them once, after checking the draft, recipients, access and policy again. A request that still waits stays on that page however many newer ones arrive.

The 30 days apply on HappyToHelp's own page. A copy of the request shown in Business still closes sooner, so the owner should answer on `/agents`. A wait set in the company's own policy is unchanged. See [Send a reply or publish a draft](docs/AGENT-DOOR.md#send-a-reply-or-publish-a-draft).

### Upgrading from 0.4.110

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Deploy 0.4.111 over the same stores. Keep migration 373 and its ledger entry. No migration or backfill is needed.

Refresh tool discovery with `tools/list`. Requests already open keep the closing time they were given. Resume agents before the owner answers one: a yes while agents are paused closes the request unsent.

### Returning to 0.4.110

Pause and drain again. Restore the recorded 0.4.110 Worker and bindings over the same stores, keep migration 373 and refresh tool discovery. Never replay jobs, approvals or provider requests.

Requests opened on 0.4.111 keep their later closing time, and 0.4.110 still sends each at most once. Its `/agents` page lists only the newest 200 requests, so open an older one by its own link. New requests wait one day again.

Discard held article and customer cursors. 0.4.110 ignores `cursor` on `happytohelp.articles.list` and returns the first page.

## 0.4.110 — 2026-12-21

When you tap **Show conversations** on mobile, the list stays open even if an earlier ticket finishes loading or a reply finishes sending. You can select the next customer without reopening the list. Following a ticket link or using Back or Forward still opens the selected conversation.

### Upgrading from 0.4.109

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Deploy 0.4.110 over the same stores and reload the inbox. Keep migration 373 and its ledger entry. No migration or backfill is needed.

On mobile, open a ticket and return to the list while it loads. Check that the list stays open and that selecting another ticket shows the right customer and draft before resuming.

### Returning to 0.4.109

Pause and drain again. Restore the recorded 0.4.109 Worker and bindings over the same stores, keep migration 373 and reload the inbox. Never replay jobs, approvals or provider requests.

In 0.4.109 a late ticket read can reopen the previous conversation over the mobile list. If that happens, tap **Show conversations** again and confirm the customer name before replying.

## 0.4.109 — 2026-12-21

Support can now reach every stopped reply on a ticket, not only the newest 20. A `mail_stopped: requester_changed` row with more carries `stopped_replies_cursor`. Pass it with `mail_stopped` alone to `happytohelp.conversations.list` for that ticket's next older replies until the cursor is null, then read each with `stopped_message_id`, even outside the latest 1,000 turns.

The walk keeps its order when replies share times, a newer stop lands or evidence is erased. A newer stop appears on a fresh list. Queue cursors, ordinary pages and exact reads are unchanged.

### Upgrading from 0.4.108

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Keep the current stores, grants, drafts, holds and erasure records. Leave migration 373 applied. No migration or backfill is needed. Queue cursors from 0.4.108 keep working.

Refresh tool discovery with `tools/list`. Check scoped reads, Stop and the waiting queue before resuming. See [Find stopped replies](docs/AGENT-DOOR.md#find-replies-whose-email-stopped-after-a-requester-change). A stopped reply gives no permission to send, reopen or retry.

### Returning to 0.4.108

Pause and drain again. Restore the recorded 0.4.108 Worker and bindings over the same stores and refresh tool discovery. Keep 373 and its ledger entry. Never replay jobs, approvals or provider requests.

0.4.108 silently ignores `stopped_replies_cursor` and returns the ordinary filtered first page. Its rows have no `stopped_replies_cursor`, so treat that result as a first page, not a continuation, and set held stopped reply cursors aside until 0.4.109 returns. Message IDs already found still read exactly with `stopped_message_id`. Queue cursors work on both. For 0.4.107 and earlier, see the 0.4.108 notes.

## 0.4.108 — 2026-12-21

Support can find published replies whose email stopped after a requester change, even when nobody wrote back. List tickets with `mail_stopped: requester_changed`, then pass a listed message ID as `stopped_message_id` to read that reply, even outside the latest 1,000 turns.

Check `email_status.requester_copy` for the requester at publication. It separates who was included, provider acceptance, the latest delivery report and current portal access. A requester’s copy may have reached the provider before a later copy stopped. If the acknowledgement was lost, acceptance stays unknown. Check with the provider and never resend to find out. The operator transcript also shows exceptions under the reply’s mail status.

### Upgrading from 0.4.107

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Keep the current stores, grants, drafts, holds and erasure records. Leave migration 373 applied. No migration or backfill is needed. Older replies without a recorded publication have an unknown requester copy.

Refresh tool discovery with `tools/list`. Check scoped reads, Stop and the waiting queue before resuming. See [Find stopped replies](docs/AGENT-DOOR.md#find-replies-whose-email-stopped-after-a-requester-change). A stopped reply gives no permission to send, reopen or retry.

### Returning to 0.4.107

Pause and drain again. Restore the recorded 0.4.107 Worker and bindings over the same stores and refresh tool discovery. Keep 373 and its ledger entry. Never replay jobs, approvals or provider requests.

0.4.107 silently ignores `mail_stopped` and `stopped_message_id` and returns the ordinary list or the whole transcript. Treat a row without `stopped_replies` or a message without `mail_stopped` as unfiltered. Discard filtered cursors on `queue_restart_required`. The older Worker omits `requester_copy`. Keep uncertain outcomes unknown.

## 0.4.107 — 2026-12-21

Support can now compare the opening requester with the author of each public message, even after a mailbox merge or ticket reassignment. Use the message ID and revision to distinguish identical turns. Contact references work within one ticket. Missing or erased evidence reads as unknown.

Use the signed ticket read or operator transcript. Customer views gain no author references. Requester access can transfer, while existing audience checks, approvals and Stop still govern replies.

### Upgrading from 0.4.106

Pause ingress, writers, agents, schedules, consumers and delivery. Drain requests, record the serving Worker and bindings and reconcile pending claims. Verify a joint backup of D1, R2 and Durable Objects. Apply `373_ticket_contact_origins.sql` once after 372. Start 0.4.107 in isolation. Check scoped reads, unknown older contact history, new turns on a synthetic store, erasure, Stop and audience holds before resuming. No backfill.

### Returning to 0.4.106

Pause and drain again. Keep the current stores, migration ledger and 373. Restore the recorded 0.4.106 Worker and bindings for isolated reads only. Its reads lack the new attribution and privacy checks. The database triggers still record new origins and remove erased ones if writes occur. Keep writers, agents, consumers, schedules and delivery paused until 0.4.107 or a corrected release returns. Reconcile claims and receipts, leave uncertain outcomes unknown and never replay work. See [retained-store instructions](docs/AGENT-DOOR.md#adopting-the-change-on-a-retained-store).

## 0.4.106 — 2026-12-21

Staff replies, scheduled answers and inquiry acknowledgments keep the audience recorded when the work was committed. Reassigning a requester can transfer access to earlier messages. It cannot redirect their email. A conflicting Reply-To from another ticket stops a staff send. Sponsored answers still use the eligible canonical address or an operator’s approved choice.

Check the ticket for accepted copies, stopped mail or an unknown result before following up. A provider’s acceptance does not prove delivery. The status can compare the primary copy with today’s preference without showing a private address.

### Upgrading from 0.4.105

Pause ingress, writers, agents, schedules, consumers and delivery. Drain active work, record the serving Worker and bindings and reconcile pending claims. Back up D1, R2 and Durable Objects together. After 370, apply 371_notification_publications.sql and then 372_publication_address_tracking.sql before starting the new Worker and consumers. Keep grants, drafts, holds, erasure records and delivery history. Check owner access, scoped reads, pending schedules and notice controls before resuming. Leave reporting off without independent permission.

### Returning to 0.4.105

Pause and drain again. Reconcile attempts against existing receipts and preserve uncertainty on missing responses. Follow [retained-store undo](docs/email.md#upgrade-and-retained-store-undo-for-migrations-371-and-372). Retain 370, 371 and 372 along with the migration ledger and current stores. Restore the recorded 0.4.105 Worker and bindings for isolated reads only. Keep writers, agents, job processing and mail paused until a guarded Worker is back. Never replay submissions, approvals, jobs or provider requests.

## 0.4.105 — 2026-12-21

Operators can distinguish customer questions from API submissions and see when a message arrived, left review and entered the ticket. A manager can read the public file metadata on the exact waiting turn without opening an attachment. Uncertain history stays unknown.

Reporting stays off on upgrade. Where measurement is already authorized and separately configured, a new opening or reply gets one stable event key. Native support works without a relay.

### Upgrading from 0.4.104

Pause writers, schedules, consumers and delivery. Drain in-flight work, record the serving Worker and bindings and back up D1, R2 and Durable Objects. Apply 370_customer_turns.sql after 369 before starting the new Worker. Keep the same stores, issuer bindings, grants, drafts, claims and notice holds. Check owner access and scoped reads. No backfill or mail configuration is needed.

### Returning to 0.4.104

Pause and drain again. Follow [retained-store undo](docs/AGENT-DOOR.md#upgrade-and-retained-store-undo) to reconcile attempts and retire all outstanding reports before switching. Verify zero pending retries. Keep migration 370, the ledger and current stores. Restore the 0.4.104 Worker and its bindings. Check owner access, holds, drafts and claims. Never replay jobs, submissions, approvals or provider requests.

## 0.4.104 — 2026-12-20

Sponsored managers can page through every visible matching ticket and read just the customer message awaiting a reply, even beyond the transcript window. The list distinguishes the latest question from the start of a continuous wait. If changes disrupt a scan, restart at the first page.

A restricted saved reply stays in its draft slot until access returns or it is explicitly removed. Deferred teammate email skips an address that has changed. New project imports require a public display name. Native setup still accepts an omitted name.

### Upgrading from 0.4.103

Pause writers, consumers and delivery. Record the Worker and bindings and back up D1, R2 and Durable Objects. Keep the same stores, setup answers, issuer bindings, notice holds and cutoffs. No migration or new grant is needed. Check owner access before resuming.

### Returning to 0.4.103

Use the [compatibility build](https://github.com/just-every/run-happytohelp/blob/v0.4.104/docs/email.md#upgrade-and-undo) with the current stores. Keep the updated native modules and draft reader to prevent draft loss and stale delivery. Discard cursors. Never replay jobs, approvals or provider requests.

## 0.4.103 — 2026-12-20

In Settings → Notifications, inspect which customer notices can send and hold three categories independently. The first covers request acknowledgements and solved notices together. The others cover workflow customer emails and survey invitations by email. Inbound mail, routing, staff work and saved choices continue.

Sponsored managers can inspect published actions, audiences and recorded outcomes with separately scoped notice tools. Already claimed work may finish. Participant copies of messages, scheduled replies and scripts can still send.

### Upgrading from 0.4.102

Pause writers, agents, schedules and delivery. Record the serving Worker and bindings, then back up D1, R2 and Durable Objects. Use the same stores and issuer bindings. No migration or automatic hold is applied. Confirm owner access and inspect the effective settings before resuming.

### Returning to 0.4.102

Stock older Workers ignore holds and replay cutoffs, even after restore. On a store that has used the controls, follow the compatibility return in [Support email](https://github.com/just-every/run-happytohelp/blob/v0.4.103/docs/email.md#upgrade-and-undo). Pause processing and retain the 0.4.103 native modules on the previous source. Keep all current stores and verify the three controls before resuming. Never replay deliveries, setup, jobs or approvals.

## 0.4.102 — 2026-12-20

When you import the repository as a project, setup uses your verified account email privately for the first owner. Enter your display name and widget website, then choose mail and AI settings. You can leave mail off and decide about AI later.

Local setup still accepts or generates a private password. Existing owners keep their sign-in.

### Upgrading from 0.4.101

Pause agents, writers, schedules and delivery. Drain work, record the Worker, plan and bindings, and back up D1, R2 and Durable Objects. Use the new source on the same stores. No migration is required. Keep existing generated secrets and any mailbox-issued bindings. Check owner sign-in before resuming.

### Returning to 0.4.101

Pause and drain again. Restore the recorded Worker and its matching configuration on the same stores. Keep migration 369, owners, decisions, receipts and replay records. The older source cannot start a new generic import. Do not rerun setup or replay jobs, publications, approvals or provider requests.

## 0.4.101 — 2026-12-20

When you approve a first public help article, your manager can publish future guides without asking each time only after HappyToHelp confirms publication of the exact draft you reviewed. If the draft changed or the outcome is uncertain, other requests stay open.

Confirmed earlier approvals still work under your current policy. Unconfirmed approvals remain in the history and grant no permission. You can take back standing approval in Agents.

### Upgrading from 0.4.100

Pause agents, writers, schedules and delivery. Drain outstanding work, record the Worker and bindings, and back up D1, R2 and Durable Objects. Install the new Worker on the same stores. No migration is required. Check the public article and its receipt before acting on an uncertain outcome.

### Returning to 0.4.100

Pause and drain again. Disable agent article publication before restoring the previous Worker and bindings on the same stores. Keep publication disabled until the fix is restored. The older Worker can honor unconfirmed approvals. Keep migration 369, the ledger, approvals, receipts and replay records. Never restore an older snapshot or replay approvals, jobs, notifications or provider requests.

## 0.4.100 — 2026-12-20

When an assistant repeats a follow-up that a teammate already accepted, it can keep the conversation and give an authorized answer. The quote, owner, deadline, stop condition and dependency must still match. The repeat adds no commitment or acceptance record.

New, pending or changed promises still require review. A repeat cannot clear another reason for review, including a workspace rule to review dependency lookups. Checks for copied private details and unsupported English claims cannot catch every wording.

### Upgrading from 0.4.99

Pause writers, schedules and delivery. Drain outstanding work, record the serving Worker and bindings, and back up D1, R2 and Durable Objects. Switch to the new Worker on the same stores. No migration or change to permissions is required.

### Returning to 0.4.99

Pause and drain again. Restore the 0.4.99 Worker and its recorded bindings on the same stores. Keep migration 369, the ledger, history and replay records. Repeated proposals will again require review. Do not restore an old snapshot or replay messages, jobs, approvals, notifications or provider requests.

## 0.4.99 — 2026-12-20

An assistant can check follow-up dependencies and keep an authorized reply and assignment. Leads can require review after every lookup. Follow-up proposals still need acceptance. Checks for copied references and direct English promises or recovery claims cannot cover every wording.

Advice rollouts can include more than 100 conversations. By default a reopening records the outcome, keeps the assignment and lets other cases continue. Leads can route the reopened case to the team or owner and independently stop the rollout. Separate version approval is optional for new versions. Prior proposal reviews, rejections, tool revocations and explicit stops still apply.

Updated Vite, Hono, Seroval, ws and semver in the application and the affected ws and Sharp dependencies in the local proof tools.

### Upgrading from 0.4.98

Pause writers, schedules and delivery. Drain outstanding work, record the serving Worker and bindings, and back up D1, R2 and Durable Objects. Apply 369_procedure_rollout_choices.sql after 368 before starting the new Worker. Active rollouts retain their limits and use continue and keep. For a different reopening rule, stop the rollout and approve a new one with the desired settings before resuming.

### Returning to 0.4.98

Pause and drain again. Stop affected rollouts before switching to the 0.4.98 Worker on the same stores. Keep migration 369, its triggers, all decisions, history and replay records. The old controls cannot manage the new choices or show limits above 100. Keep procedure changes and regression checks paused until upgraded again. Never replay jobs, approvals, messages or provider requests.

## 0.4.98 — 2026-12-19

Agents can find unanswered customer messages with needs_reply and read delivery or bounce events for new Resend replies. A signed callback updates the delivery record while the original send receipt stays unchanged.

### Upgrading from 0.4.97

Pause writers, schedules and delivery, drain pending work and back up D1, R2, Durable Objects, bindings and the serving Worker. Apply 368_resend_reply_events.sql after 367 before starting the new Worker. For Resend delivery tracking, configure RESEND_WEBHOOK_SECRET and the signed events subscription in docs/email.md.

### Returning to 0.4.97

Pause and drain again, disable the subscription and restore the 0.4.97 Worker. Keep both new tables, migration history and replay records. Never resend mail to reconstruct a delivery result.

## 0.4.97 — 2026-12-19

A manager can now read how many conversations reopened in a window, and how complete that answer is. The report read (happytohelp.reports.read for an agent, and the dashboard's Reports read) returns conversationEvents for the chosen calendar window: the window in UTC, the time it was read up to, the reopenings that happened in it and the number of conversations they touched, older conversations included, and a coverage state. A window with complete history and no reopenings reads complete with zero. A window that is still open, or that includes imported or incomplete history, reads partial and counts only what was observed. A read that fails reads read_failed with no figures, and a caller without report access gets no figures at all. Correct resolutions read no_source with no count: HappyToHelp has no source of correctness verdicts, so it does not infer one from a closed ticket, silence, a rating or the absence of a reopening. The read writes nothing.

### Upgrading from 0.4.96

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required. After the update, the report read also returns conversation events with their coverage; nothing is written by it.

### Returning to 0.4.96

Pause and drain again. Preserve the complete current installation and its data. Restore the recorded 0.4.96 Worker only with its matching earlier backup in isolation, with delivery off. Keep the newer pair intact for a forward return. 0.4.96 returns no conversation events, so a manager reading them gets no figure until the forward return.

## 0.4.96 — 2026-12-19

A manager's agent now waits for the owner's first yes before anything of a kind reaches a customer, on the ordinary agent policy as well. When the owner's policy lets his manager's agent reply to customers, publish help articles, or change a ticket so that a workflow mails the customer, the first of each kind waits as one approval for him that shows the exact words and recipients, and nothing reaches the customer before it. His yes sends it and lets the manager do that kind from then on without asking, until he takes it back on his standing-approval page. Each later send asserts his standing approval in its own write, so a take-back during a send refuses it whole and the next one asks again. Replies, help articles and workflow notices are separate kinds, each with its own first yes, and a customer notice that a manager's change or reply triggers is mailed only while his yes to workflow notices stands. Stop refuses first, and anything stricter in his policy keeps deciding: a cap on customer sends, a review, his own approval of each send, or a company hold. The approval is kept in this installation, so updating HappyToHelp leaves it standing with nothing to verify again. The 0.4.94 path that let a receiver claim carry customer sends is removed; nothing used it.

### Upgrading from 0.4.95

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required. After the update, the manager's first reply, first article and first notice-triggering change each wait for the owner's yes.

### Returning to 0.4.95

Pause and drain again. 0.4.95 does not hold a first customer send on a policy that lets the manager's call run, so before returning, set the policy to ask before customer sends or keep agents stopped, and take back every standing approval. Preserve the complete current installation and its data, including the standing-approval ledger and its take-backs. Restore the recorded 0.4.95 Worker only with its matching earlier backup in isolation, with delivery off. Keep the newer pair intact for a forward return. Never resend a reply, republish an article or replay a notice as part of a return.

## 0.4.95 — 2026-12-18

The owner's first yes to a kind of customer send now stands for that kind. When a manager's agent first replies to a customer in the support desk, or first publishes a help article, the owner's approval page shows the whole reply or article and says plainly that his yes also lets the manager send that kind from now on, until he takes it back. After that yes, later replies of that kind send once each without asking him, and each receipt names his standing approval. A help article is its own kind and asks for its own first yes. Taking it back is one act on the owner's standing-approval page: the next send of that kind asks again, and a send already being written when he takes it back is refused whole, never half-sent. Nothing expires it in the middle of work. Stop, a revoked consent or a withdrawn receiver still refuse first. A company policy that caps or reviews customer sends keeps doing so: a standing approval stands in only for the owner's own, unscoped, uncapped ask. Business reads each installation's standing approvals on every load through a signed read and keeps no copy.

### Upgrading from 0.4.94

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Apply 367_agent_standing_approvals.sql, then use the existing update path with the same bindings. Business must already show standing approvals on Today before this release serves a first ask.

### Returning to 0.4.94

Pause and drain again. Take back every standing approval first, so that nothing keeps sending under a yes that 0.4.94 cannot show or take back; 0.4.94 asks for each reply and article. Preserve the complete current installation and its data, including the standing-approval ledger and its take-backs. Restore the recorded 0.4.94 Worker only with its matching earlier backup in isolation, with delivery off. Keep the newer pair intact for a forward return. Never resend a reply or republish an article as part of a return.

## 0.4.94 — 2026-12-18

A Business manager's token can now carry customer replies and help-article publication. Before this release, a token whose receiver claim named the customer-send class was refused as a credential, so the reply and publication calls added in 0.4.93 could not be reached. Now such a token reaches the same ask as before: each reply or article waits as one pending approval for the owner that shows the whole reply or article and every recipient, and nothing reaches a customer until he approves it. The claim must still match the enrolled surface and classes exactly. The manager can also read that pending approval back through the native approval read, as it already could for workflow notices.

### Upgrading from 0.4.93

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required.

### Returning to 0.4.93

Pause and drain again. Reject or let expire any pending reply or article approval first: on 0.4.93 a manager token that carries customer-send is not a credential, so an approval given after the return cannot be read back by the manager. Preserve the complete current installation and its data. Restore the recorded 0.4.93 Worker only with its matching earlier backup in isolation, with delivery off. Keep the newer pair intact for a forward return. Never resend a reply or republish an article as part of a return.

## 0.4.93 — 2026-12-18

Under a company's reviewed Business policy, an agent can now send a customer reply or publish a help article through the agent door. Each one is a customer send. It waits as one pending approval for the owner that shows the whole reply or article and every recipient, and nothing reaches a customer until the owner approves it. An approved reply or article is sent once, and repeating the same call returns the same result. Each new reply or article asks again. If the reply's recipients or words, or the article, change before the approval, the approval no longer applies and nothing is sent.

The call needs a Business token that carries the reply or publication surface. Until such tokens are issued, these calls stay refused. Agents under the earlier policy work exactly as before.

### Upgrading from 0.4.92

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required.

### Returning to 0.4.92

Pause and drain again. Reject or let expire any pending reply or article approval first: 0.4.92 refuses these calls under a reviewed Business policy, so an approval given after the return sends nothing. Preserve the complete current installation and its data, including later replies, decisions, receipts and pending effects. Restore the recorded 0.4.92 Worker only with its matching earlier backup in isolation, with delivery off. Keep the newer pair intact for a forward return. Reconcile uncertain deliveries before resuming. Never resend a reply or republish an article as part of a return.

## 0.4.92 — 2026-12-18

When an agent's approved ticket update triggers a reviewed workflow rule that notifies customers, each notice now keeps to the approval it was given. Every customer address is claimed once and sent at most once, under the approval and the UTC-day usage it was approved with. A claim that is interrupted is left uncertain for an operator to check and is never sent again automatically. A run restored under a different ID, or one whose approval, lease or UTC day no longer matches, is refused before anything is sent. Lease and approval deadlines now compare in milliseconds, not whole seconds.

Each approved notice action now starts its own pass and the run continues at the next minute, so a second short action no longer fails at its final claim. A later action is cancelled, not sent, if the ticket changes or the UTC day rolls over before its pass.

Known limit: one action fits up to five customer addresses in a pass. With six it sends all six and then ends uncertain, and from seven the later addresses can go unnotified. Nothing is sent twice. 0.4.91 reached up to seven addresses in one action.

The Move in declaration in `importers.json` is now valid and lists Zendesk, Help Scout, Freshdesk, Intercom and the legacy HappyToHelp widget at `/app/move-in`, which already exist. Move in itself is unchanged.

### Upgrading from 0.4.91

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished, including any reviewed customer notice run, before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required. Do not requeue or retry a notice that an earlier version left uncertain.

### Returning to 0.4.91

Pause and drain again. Preserve the complete current installation and its data, including later replies, decisions, receipts and pending effects. Restore the recorded 0.4.91 Worker only with its matching earlier backup in isolation, with delivery off. In 0.4.91 a reviewed run restored under a different ID could send a customer notice again, and notice claims were not bound to the approval's reservation. Keep the newer pair intact for a forward return. Reconcile uncertain deliveries before resuming. Never requeue notices, recreate authorization, move a debit or retry an uncertain attempt as part of a return.

## 0.4.91 — 2026-12-16

Ticket Summary now shows past SLA breaches when no deadlines remain open. It says “Every target met” only when the ticket has completed targets and met them all. With no targets, it shows “No open deadlines”. An open deadline still takes priority. Schedules keeps the full history. Opening an older closed ticket now keeps its saved SLA targets and results even if the team has since edited or disabled the policy.

### Upgrading from 0.4.90

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required. This update does not restore lost snapshots or remove previously recorded breaches. Existing history checks still run.

### Returning to 0.4.90

Pause and drain again. Preserve the complete current installation and its data, including later replies, decisions, warning receipts and pending effects. Restore the recorded 0.4.90 Worker only with its matching earlier backup in isolation, with delivery off. In 0.4.90, Summary can incorrectly report that every target was met. Viewing an older closed ticket can also change or remove its saved SLA results. Preserve the backup before opening tickets. Keep the newer pair intact for a forward return. Check ticket history and reconcile later changes and uncertain deliveries before resuming. Never replay a notification on the strength of a restored queue alone.

## 0.4.90 — 2026-12-16

When a teammate replies to a solved ticket, that reply now counts as the answer when the ticket reopens. A new customer message still starts a wait. Reports correct false next-response misses in saved histories, including tickets that were later solved or closed, and retain genuine breaches.

HappyToHelp also reconciles warning records when it repairs response cycles. A merged conversation stays out of active SLA checks until the merge is undone. These corrections cannot recall notifications already sent.

### Upgrading from 0.4.89

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required. Reads and scheduled checks can update saved SLA records.

### Returning to 0.4.89

Pause and drain again. Preserve the complete current installation and its data, including later replies, decisions, warning receipts and pending effects. Restore the recorded 0.4.89 Worker only with its matching earlier backup in isolation, with delivery off. Keep the newer pair intact for a forward return. Check ticket history and reconcile later changes and uncertain deliveries before resuming. Never replay a notification on the strength of a restored queue alone.

## 0.4.89 — 2026-12-16

After a move, unrelated email starts a new ticket when no open, writable conversation qualifies. Imported comments and automatic replies alone no longer make an imported ticket eligible. A matched customer reply still follows its thread. A refused reply leaves an existing ticket’s mailbox unchanged. This update leaves earlier mail in place.

Agent reads can now recover from a brief database overload without repeating the whole request. If a read may already have counted against a limit or opened a decision, an interrupted request returns `outcome_unknown` without a retry hint. Check agent activity and pending decisions before taking further action.

### Upgrading from 0.4.88

Pause writers and mail delivery. Back up the installation and record the serving Worker and bindings. Deploy through the existing update path with the same D1, R2 and private settings. No migration is required.

### Returning to 0.4.88

Pause writers and delivery. Preserve the complete current state, including later mail, decisions and pending effects. Restore the recorded 0.4.88 Worker and bindings only with the matching earlier backup in isolation. Keep the newer state intact for a forward return. Reconcile later records and uncertain effects before resuming delivery.

## 0.4.88 — 2026-12-14

A search with `happytohelp.articles.list` could exceed the database statement limit and return HTTP 503. HappyToHelp now reads permitted article summaries in one query per pass and rechecks access and revisions before returning results. The search still considers the first 100 matches in article ID order.

### Upgrading from 0.4.87

Back up the installation and record the serving Worker version and bindings. Deploy through the existing update path with the same D1, R2 and private settings. This update requires no migration.

### Returning to 0.4.87

Restore the recorded 0.4.87 Worker and its bindings on the same D1 and R2.

## 0.4.87 — 2026-12-11

When the managed mail relay confirms a temporary refusal before provider dispatch, HappyToHelp can retry a new desk or manager reply once. The retry uses the original recipients, attachments and threading. If the retry response is lost, HappyToHelp checks its receipt and shows the recorded outcome on the same reply.

### Upgrading from 0.4.86

Back up the installation and record the serving Worker version and bindings. Deploy through the existing update path with the same D1, R2 and private settings. This update requires no migration.

### Returning to 0.4.86

Restore the recorded 0.4.86 Worker and its bindings on the same D1 and R2.

## 0.4.86 — 2026-12-11

Support agents can see the email status of each reply. `happytohelp.conversations.reply` returns the current `message.email_status` for the committed message. `happytohelp.conversations.read` shows each message’s recorded email status, including outcomes from earlier replies. The `sent` state confirms provider acceptance only. `failed` and `uncertain` stay visible without automatic redelivery.

### Upgrading from 0.4.85

Back up the installation and record the serving Worker version and its bindings. Deploy through your existing update path with the same D1, R2, bindings and private settings. No migration or new configuration is required.

### Returning to 0.4.85

Restore the recorded 0.4.85 Worker version and its bindings on the same D1 and R2. Use the Inbox to see recorded reply email status after the rollback.

## 0.4.85 — 2026-12-10

Open HappyToHelp from Business to go straight to your company’s inbox. When the inbox is empty, **View help articles** takes you to the workspace’s articles, where you can start an article or review drafts your agent prepared.

### Upgrading from 0.4.84

Back up the installation and record the serving Worker version and its bindings. Deploy through your existing update path with the same D1, R2, bindings and private settings. No migration or new configuration is required.

### Returning to 0.4.84

Restore the recorded 0.4.84 Worker version and its bindings on the same D1 and R2. Business Open will return to Global Inbox.

## 0.4.84 — 2026-12-10

A company's agent can now read HappyToHelp's whole event log. `happytohelp.events.list` answered `503 agent_door_unavailable` once the log held many events the caller may not see, such as changes to conversations it cannot read: checking each one used up the request's database allowance, so a single call, even with `limit: 1`, could fail.

A call now spends a bounded amount of work, so it can return fewer events than `limit`, or none, while `cursor` moves on. Pass `cursor` as `after` and read on until a call returns no events and the same cursor. Events come oldest first, each once. An event is still shown only to a caller that holds the record's read scope and can read the record; a cursor that moves without events shows only that the log moved on.

### Upgrading from 0.4.83

Back up the installation and verify an archive restore separately. Record the serving Worker version and its bindings. Keep the same D1, R2, keys, saved settings, private deploy receipts and private settings file. This upgrade adds no migration, no setting, secret or binding, and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209, and deploy exactly as for 0.4.83:

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

On Run Edit Run's hosting, run the deploy as `rer business run --grant <grant> -- rer deploy …`, like the roll. Tools, scopes and grants are unchanged. An agent that reads events keeps its cursor and reads on until a call returns no events and the same cursor. From 0.4.82 or earlier, first follow the upgrade steps in the 0.4.83 entry of CHANGELOG.md.

### Returning to 0.4.83

Restore the recorded 0.4.83 Worker version and its bindings together on the same D1 and R2. There is no D1 step: this release changes no stored row. A cursor from 0.4.84 still reads on under 0.4.83, and `happytohelp.events.list` again fails with `503 agent_door_unavailable` behind a long run of events the caller may not see (reasoned: no return from 0.4.84 to 0.4.83 was run).

## 0.4.83 — 2026-12-10

A company's own agent can now stage a legacy HappyToHelp package itself, so moving in an older workspace's history needs no owner action. `happytohelp.import.legacy.stage` puts one file of the package into the workspace's private custody per call: `manifest.json` first, then each file it lists. A file goes inline as base64 up to 64 KiB, or as raw bytes with `PUT /api/rer/agent-import/legacy/<manifestSha256>/<file>` and the agent door's own bearer, up to 2 MiB for the manifest, 4 MiB for a rows or context file and 16 MiB for an object. Each file passes the checks the owner's upload under Move in applies: its digest and size against the manifest, one source workspace, row counts and the source secret policy. AI usage history stays omitted. The policy and its audit see only each file's name and digest, and each newly held file is recorded as the agent's operation. Staging approves nothing: review, approve, start and result work as in 0.4.82. The tool needs the `happytohelp.import` scope and the Business import door (`RER_IMPORT_DOOR=on`). Bytes that differ from the package, a caller without the scope, another Business and a revoked consent each leave nothing in custody. The owner's own upload under Move in is unchanged. See [Move in your support history](docs/moving-in.md#business-import-door).

A workspace set up on Run Edit Run's hosting now takes the name, website, colour and welcome message given in setup's answers. `rer deploy --answers` bound none of them, because the deploy declaration did not list them, so the owner claim named the workspace from its workers.dev address and its help center read "My workspace". The declaration now binds `WORKSPACE_NAME`, `OWNER_NAME`, `WIDGET_ORIGIN`, `PRIMARY_COLOR` and `WELCOME_MESSAGE` when they are answered, and a company name that a deploy writes into `src/first-run.json` names the workspace when no name is answered. They apply only at the first owner claim: an existing workspace, including one its owner renamed, keeps its name. The one-time read of the company's website no longer reads the installation's own address, which had renamed a fallback-named workspace after its own help center ("My workspace Help Center").

The operator guide now gives the one `rer deploy --set-secret` step for a roll that adds the company mailbox to an installation first set up with the owner-only relay. Until it runs, the Worker keeps the relay's settings and replies stay owner-only. See [A roll that adds the company mailbox](OPERATIONS.md#a-roll-that-adds-the-company-mailbox).

### Upgrading from 0.4.82

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.82. A Business installation with a company mailbox keeps the whole `mail.mailbox` answer in that file: its nine settings and both keys. A Business-linked installation whose agent will move history in keeps `RER_IMPORT_DOOR=on` there.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings. The secret list gains five optional inputs, `WORKSPACE_NAME`, `OWNER_NAME`, `WIDGET_ORIGIN`, `PRIMARY_COLOR` and `WELCOME_MESSAGE`; a deploy without `--answers` binds none of them, and an installed workspace never reads them again. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

If the Worker was first installed with Run Edit Run's owner-only relay and the settings file now holds the company mailbox, the deploy keeps the relay's settings and says "this Worker keeps the … it holds". Then run one more deploy with the same file, environment, trust and grant:

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive --set-secret MAIL_PROVIDER,MAIL_FROM,MAIL_RELAY_URL,MAIL_API_KEY,MAIL_MODE,MAIL_RECIPIENTS,H2H_RER_MAIL_VERSION,RER_MAILBOX_ID,RER_MAIL_ADDRESS,RER_MAIL_CONTROL_URL,RER_MAIL_INGRESS_KEY
```

Add `TEXT_RELAY_URL,MAIL_SUBSCRIBE_SITE_KEY` to the list when the file holds them; rer refuses a shorter list, changes nothing and prints the complete one. On Run Edit Run's hosting, run it as `rer business run --grant <grant> -- rer deploy …`, like the roll. Do not call `mail.mailbox` again: a new call rotates both keys. Within a few minutes `happytohelp.integrations.read` answers `email.is_enabled` 1.

Sign in as the owner and check the existing conversations, Settings and Move in. One new tool appears in the agent door, `happytohelp.import.legacy.stage`, under the existing `happytohelp.import` scope; an adopted policy classifies it as `standard`. Existing grants and policies are unchanged.

### Returning to 0.4.82

Restore the recorded 0.4.82 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.82 source for any dry run. This release adds no migration and changes no stored row shape. Files an agent staged stay in custody like a package the owner staged; under 0.4.82 the agent can still review, approve, start and follow it, and the owner can finish staging it under Move in. `happytohelp.import.legacy.stage` leaves the agent door, and calls to it are refused as an unknown tool. A workspace keeps the name its claim gave it. Confirm the owner can sign in and check the existing conversations and Settings before resuming agent work (reasoned: no return from 0.4.83 to 0.4.82 was run).

## 0.4.82 — 2026-12-10

A manager can now close or set the status of a conversation, and set the workspace's public details, through the agent door. `happytohelp.conversations.status` takes a ticket's `id`, its current `version` and a workspace `status_id` (`new`, `open`, `pending`, `on_hold`, `solved` or `closed`, or one of the workspace's own) and sets it as the Status menu does, under the same ticket-management permission as `conversations.update`; a stale version is refused, an unknown status is refused, and a closed ticket stays final. `happytohelp.settings.update` saves any of the brand name, brand colour (`#RRGGBB`), chat welcome message and public support phone, address, hours, email and website through the validation Settings → Appearance uses, under Settings management; `happytohelp.settings.read` now returns those fields so a change can be read back. Until now neither was possible at the door, so closing a conversation, or setting the support hours, public support email or brand colour of a company already installed, fell to its owner. Neither tool sends anything to a customer, and neither changes mail, availability switches, domains or security settings; each records the agent and sponsor as a native operation, needs its own exact scope, and refuses a caller holding only read scopes. See [Support agent access](docs/AGENT-DOOR.md#close-a-conversation-and-set-the-workspaces-public-details).

A company's own agent can now move in the history of an older HappyToHelp workspace without the owner signing in again. When the owner has connected the company's Business, its agent reviews a staged export with `happytohelp.import.legacy.review`, approves exactly that package and its source workspace with `happytohelp.import.legacy.approve`, starts or resumes the move-in with `happytohelp.import.legacy.start` and follows it with `happytohelp.import.legacy.result`. Before, only the original owner's own browser session, with a fresh sign-in, could approve a package, and its move-in paused whenever that session ended. An approval and its run belong to the agent and the consent that approved it: another agent, a later consent or a browser session cannot run it. Revoking the agent or its consent, or stopping the Business, pauses the move-in at its next step, and a new consent approves again before it continues. The tools need the `happytohelp.import` scope and the installation's Business import door (`RER_IMPORT_DOOR=on`). The owner's own path in Move in, its second sign-in and its review are unchanged. A move-in sends nothing and switches nothing. See [Move in your support history](docs/moving-in.md#business-import-door).

### Upgrading from 0.4.80

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.80. A Business installation with a company mailbox keeps the whole `mail.mailbox` answer in that file: its nine settings and both keys. A Business-linked installation whose agent will move history in also sets `RER_IMPORT_DOOR=on` there; the Business's next settings push opens its import door, and the owner can still close it.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings; this release changes none of them unless you added `RER_IMPORT_DOOR`. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Sign in as the owner and check the existing conversations, Settings and Move in. Six new tools appear in the agent door with the release. A Business grants the scopes of two of them (`happytohelp.conversations.status`, `happytohelp.settings.update`) to an agent before it can call them; the four legacy move-in tools use the existing `happytohelp.import` scope. An adopted policy classifies all six as `standard`. Existing grants and policies are unchanged.

### Returning to 0.4.80

Restore the recorded 0.4.80 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.80 source for any dry run. This release adds no migration and changes no stored row shape. Tickets an agent solved or closed and public details it set stay as ordinary native records; the settings read back unchanged. A move-in the agent approved or started stays recorded; under 0.4.80 its next step finds no browser session and pauses with `import_authority_revoked`, and the owner can approve it again in Move in and resume it. The six tools leave the agent door, and calls to them are refused as unknown tools. Confirm the owner can sign in and check the existing conversations and Settings before resuming agent work (reasoned: no return from 0.4.82 to 0.4.80 was run).

## 0.4.80 — 2026-12-10

A support agent can now edit the starter help it prepared. `happytohelp.articles.revise` changes the title, content or summary of an unpublished help-center article, and `happytohelp.saved_replies.update` changes the title or content of a saved reply. Until now the agent door could create both but not change either, so a wording fix had to be made by a person or saved as a second copy. Each edit names the revision the agent read (`source_revision` from `articles.read`, `version` from `saved_replies.read`), so a change a person made since is refused with `revision_conflict` and not overwritten. A published article is refused with `article_not_draft` and stays as it is; publication still goes through `happytohelp.articles.publish` or a person. A saved reply keeps its visibility and ticket actions, and nothing is sent. Each tool needs its own exact scope and the permission the dashboard asks for the same record, and records the agent and sponsor as a native operation. See [Support agent access](docs/AGENT-DOOR.md#prepare-starter-help-for-review).

A company's conversation mailbox now binds even when Run Edit Run's mailbox control is unreachable for a while or refuses the Worker while a deploy settles. Before, a bind that met any error other than an assignment conflict stopped for good after eight attempts, about eight minutes, and neither the cron nor a redeploy ran it again. The mailbox stayed reserved and customer mail never routed to the workspace. Now such a bind keeps retrying, backing off to once an hour, until the control accepts it. A bind that an earlier release stopped is taken up by the first scheduled pass after the upgrade, with no Retry to press. The outbox row records the control's own error, and the Worker logs it. An assignment conflict still waits for Run Edit Run.

### Upgrading from 0.4.78

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration. Its first scheduled pass sets a mailbox bind that an earlier release stopped back to pending, and changes no other stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.78. A Business installation with a company mailbox keeps the whole `mail.mailbox` answer in that file: its nine settings and both keys.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings; this release changes none of them. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Sign in as the owner and check the existing conversations, help articles and saved replies. The two new tools appear in the agent door with the release; a Business grants their scopes (`happytohelp.articles.revise`, `happytohelp.saved_replies.update`) to an agent before it can call them, and its adopted policy classifies both as `standard` internal writes. Existing grants and policies are unchanged.

Open Settings → Email. A company mailbox that stayed reserved, or that showed it could not be activated, turns active within a few minutes of the upgrade once the control accepts the bind. If it does not, the error on its row in `rer_mailbox_outbox` names the control's answer.

### Returning to 0.4.78

Restore the recorded 0.4.78 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.78 source for any dry run. This release adds no migration and changes no stored row shape. Edits an agent made stay as ordinary native records, with the earlier article text in its history and the earlier saved-reply versions kept (reasoned: no return from 0.4.80 to 0.4.78 was run). The two tools leave the agent door with the return, and calls to them are refused as unknown tools. Under 0.4.78 a mailbox bind that is still retrying stops for good after its eighth attempt again, and the owner's Retry in Settings → Email runs it once more. Confirm the owner can sign in and check the existing conversations, articles and saved replies before resuming agent work.

## 0.4.78 — 2026-12-10

A company's reply now reaches the customer from every Run Edit Run mailbox. A Business's conversation mailbox has a local part of up to 45 characters, and HappyToHelp's reply address added 35 more (`+r.` and a 32-character token), past the 64 that an email address allows. The reply, and the customer's request-received notice, failed before any send was attempted, and the conversation showed "Email not sent · no attempt recorded". A mailbox with room keeps the 32-character token. A longer one now gets a 16-character token from the same signature, so its reply address fits. Replies to mail sent earlier still thread. Customer mail that Cloudflare routes with a quoted bounce address (`smtp.mailfrom="bounces+…=…@…"`) is no longer suspended as failed authentication. A follow-up that cannot be sent now logs why (the error's name, code and message, with addresses masked) beside the message id.

### Upgrading from 0.4.77

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.77. A Business installation with a company mailbox keeps the whole `mail.mailbox` answer in that file: its nine settings and both keys.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings; this release changes none of them. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Sign in as the owner and check the existing conversations. A reply on a mailbox whose local part is over 29 characters also needs Run Edit Run to accept the 16-character reply address; until it does, such a send is refused and shows as failed in the conversation. A reply written within the hour before the upgrade is sent by the next minute's outbox pass. One older than an hour was already set aside unsent and is not sent again: send it again from the conversation. A notice that ended uncertain is never replayed.

### Returning to 0.4.77

Restore the recorded 0.4.77 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.77 source for any dry run. This release adds no migration and changes no stored row shape. Under 0.4.77 a mailbox whose local part is over 29 characters again cannot send replies, and a customer's reply to a 16-character reply address that 0.4.78 sent no longer reaches its conversation.

## 0.4.77 — 2026-12-10

A support agent can now prepare starter help for people to review. `happytohelp.articles.draft` creates a new help-center article that is always a draft, and `happytohelp.saved_replies.create` creates a native saved reply. Until now the agent door could list and read articles and saved replies but not add either, so a manager could not set up a new help desk's first answers. Neither tool publishes, sends or touches a ticket: a draft goes public only through `happytohelp.articles.publish` or a person in **Knowledge**, and a saved reply carries text only and is used from the composer with the native Send. Each write uses the permission the dashboard asks for the same record (knowledge publication for an article; Settings management for a shared reply, reply permission for a personal one), runs in the native transaction under the sponsor's current role and policy, and records the agent and sponsor as a native operation. Each tool needs its own exact scope, so a caller holding only the list and read scopes is refused and creates nothing. See [Support agent access](docs/AGENT-DOOR.md#prepare-starter-help-for-review).

### Upgrading from 0.4.76

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.76. A Business installation with a company mailbox keeps the whole `mail.mailbox` answer in that file: its nine settings and both keys.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings; this release changes none of them. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Sign in as the owner and check the existing conversations, drafts, help articles and saved replies. The two new tools appear in the agent door with the release; a Business grants their scopes (`happytohelp.articles.draft`, `happytohelp.saved_replies.create`) to an agent before it can call them, and its adopted policy classifies both as `standard` internal writes. Existing grants and policies are unchanged.

### Returning to 0.4.76

Restore the recorded 0.4.76 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.76 source for any dry run. This release adds no migration and changes no stored row shape. Articles and saved replies an agent created stay as ordinary native records: draft articles remain drafts, saved replies remain usable from the composer, and their native operations remain readable by staff (reasoned: no return from 0.4.77 to 0.4.76 was run). The two tools leave the agent door with the return, and calls to them are refused as unknown tools. Confirm the owner can sign in and check the existing conversations, articles and saved replies before resuming agent work.

## 0.4.76 — 2026-12-10

A Business's HappyToHelp now binds its conversation mailbox. With the Business's `mail.mailbox` answer in the private settings file, `rer deploy` now binds `MAIL_MODE`, `H2H_RER_MAIL_VERSION`, `RER_MAILBOX_ID`, `RER_MAIL_ADDRESS` and `RER_MAIL_CONTROL_URL` beside the settings and keys it already bound (`MAIL_RECIPIENTS`, `RER_MAIL_INGRESS_KEY` and the relay sender). Under 0.4.75 the deploy left these five out without a word, because `deploy.json` did not declare them, so the Worker never learned its mailbox, its scheduled check never bound the workspace and the address stayed reserved. Each is declared optional, with the same empty public default the checkout's own `wrangler.jsonc` gives it (`H2H_RER_MAIL_VERSION` defaults to `1`): an installation without a mailbox is asked for nothing new and its Worker behaves as before.

### Upgrading from 0.4.75

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.75. A Business installation whose mailbox stayed reserved under 0.4.75 puts the whole `mail.mailbox` answer in that file: its nine settings (`MAIL_MODE`, `MAIL_PROVIDER`, `MAIL_FROM`, `MAIL_RELAY_URL`, `MAIL_RECIPIENTS`, `H2H_RER_MAIL_VERSION`, `RER_MAILBOX_ID`, `RER_MAIL_ADDRESS`, `RER_MAIL_CONTROL_URL`) and both keys (`MAIL_API_KEY`, `RER_MAIL_INGRESS_KEY`).

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings: with a mailbox answer the secret list now names the five mailbox settings. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

If rer then names one `rer deploy --set-secret` step to switch the Worker to the mailbox, run it as printed. Within a few minutes the Worker's scheduled check binds the workspace and the mailbox turns active in the Business (exercised once on a test company: 0.4.75 with the five settings bound by hand, then the one `--set-secret` step; the route was active about a minute later).

Open Settings → Email and check the mail state, sign in as the owner, and check the existing conversations and drafts.

### Returning to 0.4.75

Restore the recorded 0.4.75 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.75 source for any dry run. This release adds no migration and changes no stored row. A 0.4.75 deploy does not bind the five mailbox settings; if the Worker no longer holds `RER_MAILBOX_ID`, HappyToHelp sends to the owner only and customer replies stop until the mailbox settings are bound again. Confirm the owner can sign in and check the existing conversations and drafts before resuming (reasoned: no return from 0.4.76 to 0.4.75 was run).

## 0.4.75 — 2026-12-09

HappyToHelp now deploys isolated, the route shared hosting requires for code its operator did not write. A plain `rer deploy` from the checkout offers the isolated route and prints the private deploy folder it needs, and the isolated controller's dry run accepts this release's declarations and deploy hook (the build itself needs Docker). The deploy hook is rer's own `ownerDeploy`, the same for an isolated and an operator-trusted deploy, so HappyToHelp's own deploy step and its deploy-time mail policy are gone. What they did now comes from settings declared in `deploy.json` and from the Worker when it starts. See [Isolated deploy](docs/INSTALLER.md#isolated-deploy).

Mail is chosen with `MAIL_PROVIDER` in the private settings file: `none`; a Business's relay sender (`MAIL_PROVIDER=rer` with `MAIL_FROM`, `MAIL_RELAY_URL` and `MAIL_API_KEY`); or `resend`, `sendgrid` or `cloudflare`, with the sender and key under Base's names (`MAIL_FROM`, `MAIL_API_KEY`) or HappyToHelp's (`EMAIL_FROM`, `EMAIL_API_KEY`). Relay mail without an assigned conversation mailbox now starts owner-only, so a Business's relay sender reaches a hosted HappyToHelp as settings alone, with or without `MAIL_RECIPIENTS=owner`. rer checks sign-in mail itself: away from a Business, a deploy that names no way to send is refused (choose `MAIL_PROVIDER=none` for mail off), and so is a deploy whose only provider is Mailgun until rer accepts Mailgun. Switching a Worker from the relay to a Business mailbox is the one `rer deploy --set-secret` step rer names. No setup manifest generates a managed mail key any more, so an isolated deploy never binds a made-up one.

A custom public address, `H2H_PUBLIC_ORIGIN`, is now a setting the Worker holds and applies when it starts. It stays until removed with `--unset-secret H2H_PUBLIC_ORIGIN`. A value that is not an exact HTTPS origin makes the Worker answer every request with a 503 that names the setting. Company answers saved in a local trial (workspace name, welcome message) are no longer copied into a hosted deploy; set them in the workspace after signing in.

A support-draft poll no longer reads more of a workspace's history each time the installing agent asks for work. The poll's search for waiting requests started from every customer message the workspace has ever kept, so on a workspace with a long history it read rows in proportion to that history. It now starts from open tickets and reads their waiting set in one page, so what it reads follows the number of requests waiting for the team. On a synthetic workspace, a poll with 10 waiting requests and 1,000 solved ones read about 700 rows instead of 4,700, and a poll with 200 waiting requests read about 4,100 instead of 25,800. The support specialist's waiting-conversation search uses the same query.

### Upgrading from 0.4.74

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying: `MAIL_PROVIDER=none`, `MAIL_PROVIDER=rer` with the relay or mailbox settings and keys it already uses, or `MAIL_PROVIDER=resend`, `sendgrid` or `cloudflare` with the sender and key it already uses (either `MAIL_FROM` and `MAIL_API_KEY` or `EMAIL_FROM` and `EMAIL_API_KEY`). An installation on Mailgun stays on 0.4.74 until rer accepts Mailgun, or moves to another provider first. Keep `H2H_PUBLIC_ORIGIN` in the file if the installation uses a custom address.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

To move an installation deployed in operator-trusted mode to the isolated route, make the private deploy folder that a plain `rer deploy` prints, and copy the deploying checkout's `.rer/deploy/<environment>.json` and `.rer/deploy/<environment>.secrets.env` into that folder's `.rer/deploy/` (0600) before the first isolated deploy. rer refuses to replace kept keys it does not hold (reasoned: no installation was moved).

Open Settings → Email and check the mail state, sign in as the owner, and check the existing conversations and drafts.

### Returning to 0.4.74

Pause draft work and reconcile any in-flight draft call. Restore the recorded 0.4.74 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.74 source for any dry run. This release adds no migration and changes no stored row. A 0.4.74 deploy reads `H2H_PUBLIC_ORIGIN` and its mail choice from the private settings file, as before. A Worker that sends through the owner-only relay needs `MAIL_RECIPIENTS=owner` in that file under 0.4.74, which does not start relay mail owner-only by itself. Confirm the owner can sign in and check the existing conversations, drafts and delivery count before resuming (reasoned: no return from 0.4.75 to 0.4.74 was run).

## 0.4.74 — 2026-12-09

The one-time sign-in command printed by `rer deploy` for a hosted installation with mail off now runs as printed. It selects the checkout’s sole app deployment and the sole owner across its live workspaces. If either choice is ambiguous, use `--environment` to name the deployment or `--email` or `--project` to select the sign-in account. Missing matches and blank selector values produce an error before a link is issued.

A Business's HappyToHelp can now reply to customers by email. Put the Business's `mail.mailbox` answer in the private deploy env file: its settings and both keys, `MAIL_API_KEY` and `RER_MAIL_INGRESS_KEY`. Then run `rer deploy --env-file`. The deploy binds the mailbox settings and switches a Worker that sent through the owner-only relay to the mailbox in the same command. The installation keeps its own inbound token and encryption key, and a rotated pair of keys replaces only what changed. A hosted deploy never generates a managed mail key any more. A conversation-mail deploy without one is refused unless the Worker already holds it, and the owner-only relay no longer binds an unused ingress key. Replies wait for the mailbox's return route and keep the owner's approvals. See [Reply to customers from a Business](docs/email.md#reply-to-customers-from-a-business).

The hosted deploy dry run now shows supplied relay mail settings under secret bindings. An omitted optional input appears under public bindings when the upload uses its declared public default. The report covers the local deployment plan. Existing Worker secrets still require a provider check.

The support specialist's discovery resource now also lists up to ten waiting conversations in order, so a conversation the specialist is holding, including one whose write awaits approval, no longer blocks the next. The `happytohelp.specialist-drafts` contract is now revision 2. It also states what a late approval does: approving a write after another write already saved that conversation's draft executes with zero draft and delivery counts and changes nothing. Callers read those counts, not the approval state. A specialist write that names a key other than one of its grant's wake keys is now refused before the sponsor is asked to approve it. See [Installer-issued specialist drafts](docs/AGENT-DOOR.md#installer-issued-specialist-drafts).

HappyToHelp checks the recipients and content of a delegated workflow notification against the owner's approval when the worker dispatches it. An internal ticket update or a new unsent reply can proceed under the installation's adopted policy. A signed Zendesk history order uses the named reviews and preserves attachment metadata with general imports closed.

A reply now always refers to mail its recipient received. Each reply's `In-Reply-To` and `References` name the newest mail of the conversation that recipient holds: their own latest message, or their copy of the previous reply. On Cloudflare Email Sending, which assigns every `Message-ID` itself, a second reply in a row named an identifier the customer never received; it now names the customer's own latest message again. A copy of a customer's message sent to another participant of the conversation is no longer named to the customer either, on any provider. A mail client that threads by these headers therefore keeps replies in a row under the customer's mail (reasoned: the tests check the headers, not a mail client).

### Upgrading from 0.4.73

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and import setting. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. Apply migration 364 for delegated notifications and policy continuity, migration 365 for signed Zendesk history orders, and migration 366 for installation-bound receiver qualifications, in that order, before the new Worker serves requests. They add tables and change no rows.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

An installation can keep its existing mail choice. To switch a Business from its owner-only relay to its mailbox, install all nine settings and both issued keys from its `mail.mailbox` answer in the private settings file before the deploy, and keep the installation's inbound token and encryption key. Open Settings → Email and verify the assigned mailbox. Customer replies wait for an active return route and any required approval. While the route is pending, use a native password or the hosted sign-in command from the deploying checkout. After a deploy with mail off, use the printed sign-in command and confirm it opens Inbox for the intended owner.

A caller that implements only revision 1 of `happytohelp.specialist-drafts` must adopt revision 2 before it uses the specialist job on this release. Grants, scopes and policies are unchanged. Reply threading needs no setting (exercised: the email journey sends two replies in a row through SendGrid, Resend and a stand-in for Cloudflare and checks each copy's headers; no mail client was checked).

Check the existing owner, conversations and drafts, and confirm that the specialist can still discover work and create an unsent draft.

### Returning to 0.4.73

Pause outgoing replies, stop delegated work and suspend grant issuance. Reconcile every pending delivery, approval, queued workflow, mail claim and history order, and confirm that no delegated run can be picked up by the older Worker. Restore the recorded 0.4.73 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.73 source for any dry run. Migrations 364, 365 and 366 can stay: they only add tables that 0.4.73 does not read. Keep the migration ledger, policy high-water record, approval decisions, operation history, inbound token, encryption key, private settings and installer signer. If the previous mail choice was the owner-only relay, restore its current sender credentials and owner recipient restriction together. Drafts and approvals already recorded stay as they are.

0.4.73 accepts only `rer-agent-classes/1` policies. If Business adopted a `rer-agent-classes/2` policy while 0.4.74 served, keep grant issuance suspended after the return until Business adopts a `rer-agent-classes/1` policy under a new sequence (reasoned: no return from 0.4.74 to 0.4.73 was run). 0.4.73 already ignores the recorded policy adoption time, so the stored policy needs no edit; that step applies only to a return to 0.4.72.

With mail off, pass the environment and the owner’s email or workspace ID to the 0.4.73 sign-in command. Confirm the owner can sign in, that customer mail is in the state it was in before the upgrade, and check the existing conversations and drafts before resuming.

## 0.4.73 — 2026-12-08

A granted support specialist can now write its own reply. The new installer job `support-specialist` (`happytohelp.specialist-drafts` revision 1 in `agent-contracts.json`) finds a conversation waiting on the team, reads it together with the company's saved replies, published knowledge pages and earlier team answers (with the earlier customer removed), and saves the specialist's words unchanged as an unsent reply for a person to review. HappyToHelp calls no model for this job and sends nothing. A connected application can hold the same job through native consent with the permission `support.drafts.write`. The existing `support-drafts` job and its fixed composer are unchanged.

When the Business adopts a signed agent policy and the workspace's verified native owner has not yet bound a sponsor, the adoption response now carries `Rer-Agent-Sponsor-Binding: v1`. That header only invites Business to complete the existing owner binding with a fresh custody challenge; it grants nothing by itself. A paused installation, a renewal after binding and a policy signed by a revoked key do not advertise it.

A reply to a customer now carries `In-Reply-To` and `References` on Cloudflare Email Sending too, so the customer's mail client threads the first reply to each customer message under that message; a second reply in a row refers to an identifier the customer never received and relies on the subject. Cloudflare assigns every `Message-ID` itself and refuses a supplied one, so none is sent there; Resend, SendGrid and Mailgun are unchanged. The deploy documents now say, before step one, that receiving customer replies by forwarding mail to the Worker needs a domain you own with Cloudflare Email Routing (or SendGrid Inbound Parse): a `workers.dev` address alone cannot receive mail and gets no reply address.

The agent door now accepts a Business bearer that lasts up to a day, and a door paired with Business says so in its resource metadata as `bearer_max_lifetime_seconds`. Business Stop still refuses such a bearer on its next request for as long as the Business is stopped. A newly adopted policy sequence (a revision, a Pause or lifting it, a revocation) now ends every bearer that outlasts the door's default short lifetime, on its next request; signing the sequence already adopted again does not. A bearer issued in the 30 seconds after a new policy sequence is refused for its whole life, and the issuer mints a new one after that window.

0.4.70 and 0.4.71 were not published. 0.4.73 builds on 0.4.72 and keeps its self-hosted installer change.

### Upgrading from 0.4.72 or 0.4.69

Keep the same D1, R2, private deploy settings, owner-claim bindings and installer signer. Back up the installation before upgrading, and apply `363_specialist_draft_grants.sql` before the new Worker serves requests or the manager requests a `support-specialist` grant. It redefines one view and changes no rows. Use the deployment instructions in [RELEASE.md](RELEASE.md).

### Returning to 0.4.72

Revoke any `support-specialist` grant in Agents, pause draft work, reconcile any in-flight call, and restore the recorded 0.4.72 Worker with its original bindings. Migration 363 can stay. Unsent drafts the specialist wrote stay in their reply boxes as ordinary drafts. Remove the recorded policy adoption time before the 0.4.72 Worker serves, as RELEASE.md says. Check the existing drafts and delivery count before resuming.

## 0.4.72 — 2026-12-07

On a self-hosted installation, the installer can now use the verified Business owner claim to obtain its draft grant and prepare a private, unsent reply. The installer must sign the grant request with its configured key. On managed hosting, the installation ID must still match the claim.

### Upgrading from 0.4.69

Keep the same D1, R2, private deploy settings, owner-claim bindings and installer signer. Back up the installation before upgrading. Use the deployment instructions in [RELEASE.md](RELEASE.md). This upgrade adds no migration.

### Returning to 0.4.69

Pause draft work, reconcile any in-flight call, and restore the recorded 0.4.69 Worker with its original bindings. Check the existing drafts and delivery count before resuming.

## 0.4.69 — 2026-12-06

0.4.68 stayed a prerelease because a browser test lost its connection to the local test server before the application read the request. 0.4.69 carries the same application and upgrade steps as 0.4.68. Its browser journeys now send each held request on its own connection.

### Upgrading from 0.4.67 or the 0.4.68 prerelease

Follow the 0.4.68 steps below. This upgrade adds no migration.

### Returning to 0.4.67

Follow the 0.4.68 put-back steps below.

## 0.4.68 — 2026-12-06

An unanswered request stays eligible for a specialist’s unsent Inbox draft after an automatic away reply. A staff or AI reply ends that eligibility until the requester writes again.

Hosted upgrades retain an existing private mail recipient policy binding. Fresh installations still use the declared public default when no override is supplied.

The public source now includes `agent-contracts.json`, generated from the tool registry. Its `happytohelp.installer-drafts` revision 1 names the installer job, scope and work resource an installing agent uses to prepare unsent drafts, and Verify fails when it drifts.

### Upgrading from 0.4.67

Back up the installation and verify an archive restore separately. Record the serving Worker, bindings and import setting. Keep the same D1, R2, encryption keys, saved settings, private deploy receipts and installer signer. Migration 355 is now recorded as a copy from Base. It keeps the filename and bytes already shipped in 0.4.67. This upgrade adds no migration.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.199. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice and required inputs. The dry run leaves remote bindings and readiness unchecked. For the authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Check the existing owner, conversations and drafts, and confirm the import setting and binding types against the recorded installation. An override previously converted to a public binding is no longer available for inheritance.

### Returning to 0.4.67

Hold the draft watcher under its pass lock and reconcile in-flight calls. Keep the installer signer, grant, pending keys and saved results together. Restore the recorded 0.4.67 Worker and bindings against the same D1 and R2 with the migration ledger intact. Check the native owner, conversation, saved draft and delivery count before resuming specialist writes.

## 0.4.67 — 2026-12-05

An application with the workspace draft-preparation grant can check for waiting work and use its wake key to prepare one unsent Inbox draft. Repeated checks leave conversations and drafts untouched. Draft preparation skips conversations with a saved reply draft or an active editor reservation.

Zendesk uploads and connected imports accept records up to 960 KiB. New reviews group records within bounded custody chunks, and each apply transaction commits at most 20 entries. Reviewed and approved plans retain their stored grouping. The import report shows progress across all plans.

### Upgrading from 0.4.64 or 0.4.65

Back up the installation and verify an archive restore in a separate installation. Record the serving Worker, bindings, private settings and import setting. Keep the same D1, R2, encryption keys, private deploy receipts, installer signer and mail settings across the upgrade and put-back. Retain the existing environment's private deployment state alongside the upgrade checkout.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including public rer 0.2.199. Its default isolated path requires an operator-owned deployment control directory and refuses this HappyToHelp hook. The public upgrade path requires the installation operator to approve the exact first-party source, local changes, frozen dependencies and install scripts before granting them access to settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

From the upgrade checkout, set `environment` to the name in your existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For preflight, use a copy of the retained settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment. Select the trusted path on the deploy invocation only.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice and required inputs against your installation. A successful dry run validates and builds locally. It leaves provider credentials, remote bindings and readiness unchecked.

From 0.4.64, apply `356_agent_reply_approval_erasure.sql` and `357_agent_reply_approval_upgrade.sql` first. From either 0.4.64 or 0.4.65, apply `358_reply_draft_editors.sql`, `359_agent_owner_sponsor.sql`, `360_agent_owner_sponsor_custody.sql`, `361_draft_work_wakes.sql` and `362_installer_draft_grants.sql` in that order. Finish the missing migrations before the new Worker receives requests or queue messages and before admitting installer grants or starting the draft watcher. Resubmit any prerelease Business reply approval that migration 357 closed because its original recipients could not be verified.

For the authorized upload, supply the installation's scoped Cloudflare credentials for this command and use the retained private settings.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Check that the native owner can sign in, existing conversations and unsent drafts are intact, and the import setting matches the recorded setting. Ask staff to reload existing Inbox tabs so their editors can register reservations.

### Returning to the recorded Worker

Hold the draft watcher under its pass lock. Stop polling and preparing drafts, preserve the installer signer, grant, pending keys and saved results together, and reconcile in-flight calls. If you are reversing an import, complete its reviewed Undo before restoring the Worker. Restore the recorded Worker, bindings and settings against the same D1 and R2. Retain the forward schema and migration ledger.

On a 0.4.64 put-back, check the native owner, original conversation, saved draft and a new requester message, and confirm the delivery count stays unchanged. Keep specialist writes held. On retake, verify that the existing grant reads eligible new work before releasing the hold.

An older exporter can refuse the forward schema. To recover writes made after put-back, stop the application and preserve a consistent copy of its complete storage and private settings. Use the compatible 0.4.67 exporter on that copy, then import into a fresh 0.4.67 installation. Verify the owner, conversations, unsent drafts and files. A fresh installation needs a new grant and observation. The pre-upgrade archive recovers data up to the time it was taken.

Before exporting locally, stop the managed app with `rer dev --stop` or `rer preview --stop` using this release's pinned rer. Local export requires checkpointed ConversationSocket storage. If export reports SQLite recovery files, keep the original files together.

### Hosting the release demo

Publishing the release from verified `main` in `just-every/run-happytohelp` triggers **Run demo**. The workflow checks out the exact release commit, installs frozen dependencies and selects rer's trusted hooks for the synthetic demo at `demo.run-happytohelp.com` through the existing `run-demo` GitHub environment. A manual dispatch on `main` or a version tag can deploy or remove the public demo or the separate test demo at `demo.test.run-happytohelp.com`. The test host uses Turnstile test keys.

## 0.4.65 — 2026-12-04

Zendesk move-in accepts ticket records up to 960 KiB. Owners and authorized agents can discard an unapplied Ready review. Re-importing an unchanged record keeps its identity when the source filename changes. Business agents can submit support replies and Help Center articles under the installation’s approval policy.

### Upgrading from 0.4.64

Record the serving Worker version and bindings, and back up the installation. Use rer 0.2.194 and the retained settings for `rer install` and `rer deploy --dry-run`. Preserve the paired installation, its import setting, D1, migration ledger, local mail authority and encryption custody. Apply 356_agent_reply_approval_erasure.sql and then 357_agent_reply_approval_upgrade.sql before serving the update. Resubmit any prerelease Business reply approval closed because its original recipients could not be verified. To reverse an import, use its reviewed undo on this version. To return to v0.4.64, restore the recorded serving Worker version and bindings on the same D1 with the forward migration ledger intact.

Local export requires checkpointed ConversationSocket storage. If SQLite recovery files remain, the export stops before writing its snapshot or archive. Preserve the files together. Open the original installation with its own storage, let it finish checkpointing, stop it, and run the export again. If the files’ origin is uncertain, use a verified backup of the original installation.

## 0.4.64 — 2026-12-04

HappyToHelp owner deployments accept the Business pairing settings through rer 0.2.194. Run Edit Run can verify the installation's native owner with a signed grant. Offline Zendesk packs omit mapped attachment URLs.

### Upgrading from 0.4.63

Back up the installation. Run `rer install` and `rer deploy --dry-run` using rer 0.2.194 and the retained deployment settings. Apply `migrations/355_local_mail_authority.sql` on the installed D1 before starting the updated Worker. To verify the managed mail relay, sign in with a fresh emailed owner link. To put back v0.4.63, restore the previous serving Worker version and settings on the same D1. Keep the migration ledger and the new table in place.

## 0.4.63 — 2026-12-03

Hosted mail smoke can verify the managed relay after the installation owner signs in through an emailed link. Command-line owner links grant access without verifying the mailbox. The empty-installation restore walkthrough now follows rer 0.2.189.

When upgrading from v0.4.60, back up D1 and apply `migrations/353_owner_mail_proof.sql` and `migrations/354_owner_mailboxes.sql` before starting the Worker.

## 0.4.62 — 2026-12-03

- Hosted smoke uses a signed owner-mail endpoint. Production managed-relay verification requires a durable Base identity claim for the current owner.

## 0.4.61 — 2026-12-03

The company’s agent can move Zendesk and Help Scout support history using its Business installation credential.

- Stage the export, review its source counts and omissions, apply the reviewed fingerprint, repeat safely and undo from the same agent identity.
- Zendesk Full JSON ZIP and NDJSON retain supported ticket history, private notes, organizations and customer status. A standard active staff member with a verified source identity and supported permissions carries their workspace access. Suspended, inactive and unproven staff stay held. The import sends no invitations or messages.
- Help Scout accepts Inbox and Docs API responses, including standard thread page links. Staff whose account status or inbox access cannot be established appear as held.

## 0.4.60 — 2026-12-03

- A new company's first setup finishes from its own answers: a hosted deploy carries setup's website, workspace name, owner name, brand colour and chat greeting to the live copy, and a first owner set up by the company's signed Business enters without a separate first sign-in.
- Hosted sign-in without mail works on a new company's Cloudflare account: `scripts/hosted-signin.mjs` sends each D1 statement as a single query, which every account accepts. It used to send a one-statement batch, which such an account refused with `provider-http-400` (D1 7500, "No SQL statements were provided"), so no sign-in link was issued. The first workspace also stores setup's website, so Settings shows it instead of an empty Website field.

## 0.4.59 — 2026-12-02

This release carries everything in 0.4.58, which stayed a prerelease, and deploys with rer 0.2.179. Its own change is to the deploy journeys: they now follow rer's deploy contract, which refuses a production deploy that still holds the seed's company defaults, and changes a Worker's held mail only through the one `rer deploy --set-secret` step rer names. Nothing changes for an agent or customer doing their normal job.

From 0.4.58:

- **The company's name from the first deploy.** Setup writes its name and colour answers to `src/branding.json`, the brand a deploy builds from, and rer setup commits that file on the company's branch. The hosted owner claim then names the workspace from it instead of `My workspace`. A workspace already claimed is never renamed. Sign-in pages, their titles and the team's sign-in, reset and confirmation mail read the installation's own workspace name, with HappyToHelp as a Powered by credit; an installation with sign-up open, or one still named `My workspace`, keeps HappyToHelp's name.
- **Owner and teammate sign-in through rer.** The owner and operator sign-in exchanges rer uses (Setup's sign-in and the preview owner link) now resolve to HappyToHelp's own users and memberships, so they no longer answer 404. Native identity stays the authority: only the live first owner of the installation's workspace is admitted, and a real member is never overwritten by the operator directory. A newly set-up workspace is seeded with first content; existing installations keep theirs untouched.
- **Mail on the first hosted deploy.** A first deploy connected to a Business takes its owner-only relay mail; a standalone deploy starts with mail off and says how to sign in. A redeploy keeps the mail it has, and a deploy that would drop held provider mail settings stops before uploading.

Update from v0.4.58 without resetting: the update adds no D1 or Wrangler migration and changes no Durable Object class or binding. From v0.4.57, first follow v0.4.58's steps, which add D1 migrations 350_native_owner_signin.sql, 351_native_operator_signin.sql and 352_first_content_native_setup.sql. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.179. Keep Wrangler migration `v1` and the `CONVERSATIONS` binding. Run `rer deploy --dry-run` against the retained installation before deploying; a production deploy now asks for the company's set-up answers (name, help center greeting, public support contact) the checkout still lacks. To change the mail a deployed Worker holds, use the `rer deploy --set-secret` step rer names. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding. To roll back this update, redeploy v0.4.58, or restore the pre-update D1 backup and redeploy v0.4.57.

_Run Edit Run fleet, 2026-12-02._

## 0.4.58 — 2026-12-02

A company's first hosted HappyToHelp deploy now comes up as its own: named from setup's answers, signed into through rer's standard owner and teammate doors, and with mail that is either working or plainly off.

- **The company's name from the first deploy.** Setup writes its name and colour answers to `src/branding.json`, the brand a deploy builds from, and rer setup commits that file on the company's branch. The hosted owner claim then names the workspace from it instead of `My workspace`. A workspace already claimed is never renamed. Sign-in pages, their titles and the team's sign-in, reset and confirmation mail read the installation's own workspace name, with HappyToHelp as a Powered by credit; an installation with sign-up open, or one still named `My workspace`, keeps HappyToHelp's name.
- **Owner and teammate sign-in through rer.** The owner and operator sign-in exchanges rer uses (Setup's sign-in and the preview owner link) now resolve to HappyToHelp's own users and memberships, so they no longer answer 404. Native identity stays the authority: only the live first owner of the installation's workspace is admitted, and a real member is never overwritten by the operator directory. A newly set-up workspace is seeded with first content; existing installations keep theirs untouched.
- **Mail on the first hosted deploy.** A first deploy connected to a Business takes its owner-only relay mail; a standalone deploy starts with mail off and says how to sign in. A redeploy keeps the mail it has, and a deploy that would drop held provider mail settings stops before uploading.

Update from v0.4.57 without resetting. The update adds D1 migrations 350_native_owner_signin.sql, 351_native_operator_signin.sql and 352_first_content_native_setup.sql and changes no Durable Object class or binding. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.176. Keep Wrangler migration `v1` and the `CONVERSATIONS` binding. Apply the three new migrations once, in filename order after all earlier ones, before serving HTTP or queue traffic; for older installations, follow the upgrade steps in the intervening published releases first. Run `rer deploy --dry-run` against the retained installation before deploying. An existing workspace keeps its name, colour and content. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding. To roll back this update, restore the pre-update D1 backup and redeploy v0.4.57.

_Run Edit Run fleet, 2026-12-02._

## 0.4.57 — 2026-12-01

This release closes nineteen findings from a read of HappyToHelp's public surface. Nothing changes for an agent or customer doing their normal job.

- **Sign-in and identity.** A new sign-in email takes effect only after the new inbox confirms it with a link; until then the current address stays in use. A password-reset link stops working once the account changes its email or password. A workspace that requires two-factor sign-in no longer shows its tickets, teammates or inbox to a member who has not enrolled, even from another workspace's session. Anonymous device sign-in requests are limited per network and per installation.
- **Who sees what.** Roles narrowed to some ticket groups or articles now stay narrowed in the places that skipped the check: knowledge drafting evidence, gaps and outcomes, the article picker and knowledge search for a ticket, problem-ticket suggestions and past results, knowledge analytics, imported article files, local computer job replays, Business agent job and operation reads, and Zendesk import progress.
- **Spend.** Signed-out Help Center reads, sign-in and reset emails, automatic SMS and WhatsApp HELP answers, new voice calls, brand image generation and Setup model checks now take from per-network, per-workspace and per-installation allowances before any work is done. Teams signing keys are cached, and managed mail is checked before its body is read. The new limits are listed in `docs/PUBLIC-LIMITS.md` and can be raised with `RATE_LIMITS`.

Update from v0.4.56 without resetting. The update adds no D1 or Wrangler migration and changes no Durable Object class or binding. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.152. Keep Wrangler migration `v1` and the `CONVERSATIONS` binding. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding. To roll back this update, redeploy v0.4.56.

_Run Edit Run fleet, 2026-12-01._

## 0.4.56 — 2026-12-01

A first hosted deploy now applies its D1 migrations. On rer 0.2.142 the deploy stopped at the first migration with `d1-import-upload-transport-failed` (`UND_ERR_INVALID_ARG`, “invalid content-length header”): rer set its own Content-Length on the D1 import upload, Node's fetch added a second one, and the undici 7 that Wrangler loads refused the request before sending a byte. HappyToHelp now deploys with rer 0.2.152, which leaves the length to fetch. Running installations were not affected; nothing in HappyToHelp itself changed.

Update from v0.4.55 without resetting. The update adds no D1 or Wrangler migration and changes no Durable Object class or binding. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.152. Keep Wrangler migration `v1` and the `CONVERSATIONS` binding. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding. To roll back this update, redeploy v0.4.55.

_Run Edit Run fleet, 2026-12-01._

## 0.4.55 — 2026-11-30

The link in the owner's sign-in email now signs in on first use when the platform relay answers with a success status other than its 202 acceptance. With `MAIL_RECIPIENTS=owner` and `MAIL_PROVIDER=rer`, HappyToHelp counted every relay answer except 202 and the 5xx range as a refusal and marked the emailed link used, so a relay that answered 200 delivered a link that already read “This sign-in link is invalid, expired or already used”. Only a redirect or a 4xx answer is a refusal now. Any other answer, like a timeout or a 5xx, leaves the delivery outcome unknown: the link stays valid until it is used or expires, signs in once, and is never resent. The platform relay answers 202, so installations sending through it were not affected.

Update from v0.4.54 without resetting. The update adds no D1 or Wrangler migration and changes no Durable Object class or binding. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.142. Keep Wrangler migration `v1` and the `CONVERSATIONS` binding. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding. To roll back this update, redeploy v0.4.54.

_Run Edit Run fleet, 2026-11-30._

## 0.4.54 — 2026-11-29

A chat ticket now writes under a third of the D1 rows it did. On a disposable hosted copy, one ticket's life (first visitor message, visitor follow-up, team reply and solve) wrote 319 rows and read 1,194, against 1,154 written and 4,355 read on v0.4.53. At 100 tickets a day that is 31,900 rows written, about a third of the Workers Free allowance of 100,000 a day; v0.4.53 needed 115,400. Each measured action used 0 ms of Worker CPU, and the Inbox, widget and Reports show the same results.

| Action | v0.4.53 rows read / written | 0.4.54 rows read / written |
| --- | ---: | ---: |
| First visitor message | 729 / 305 | 301 / 142 |
| Visitor follow-up | 176 / 117 | 121 / 45 |
| Team reply | 1,723 / 380 | 434 / 79 |
| Solve | 1,727 / 352 | 338 / 53 |
| **Total** | **4,355 / 1,154** | **1,194 / 319** |

The review added one guard after the measurement: a message that is already its conversation's last message builds its Inbox entry when it is written. Native admissions write no extra rows for it and read one more row per message.

Eight D1 migrations change only derived data; no ticket, message or delivery row is rewritten. 342 moves the every-ticket and calendar Inbox counts into one rollup row per combination of ticket dimensions, with UTC-day histograms. 343 and 348 maintain Inbox entries, unread rows and tallies in place and retire the narrower `inbox_tallies` table. 344 drops duplicated reverse sort indexes; the ascending index serves both directions. 345 keeps one Reports workload snapshot per ticket. 346 lets admission and ticket edits advance the ticket version in their own update. 347 records integration events only for destinations subscribed when the action commits, which are the only events ever delivered. 349 records workflow journal entries that no rule, routing or SLA needs as complete, with their full evidence.

Update from v0.4.53 without resetting. Before applying the migrations, back up D1 and keep that backup (a D1 Time Travel bookmark or a `scripts/export-d1.mjs` export), together with R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker, apply migrations 342 to 349 once in filename order, then deploy. Retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.142. Keep Wrangler migration `v1` and the `CONVERSATIONS` binding. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding. The migrations are one-way, and v0.4.53 cannot run on a migrated database. To roll back this update, stop the Worker, restore the pre-upgrade D1 backup and redeploy v0.4.53. D1 writes made after the upgrade are not in that backup.

_Run Edit Run fleet, 2026-11-29._

## 0.4.53 — 2026-11-28

The Worker dispatches application HTTP to a pool of stateless `http:<shard>` instances of the existing `ConversationSocket` Durable Object. The pool stores no data. The Worker handles static assets and canonical redirects and forwards WebSocket upgrades directly to the conversation or project object. On a configured help host, the application checks the host policy before forwarding an upgrade. Socket handlers and scheduled discovery load on demand.

On the live v0.4.52 installation, ticket status updates, widget settings, Webhooks and the sitemap used 31–39 ms of Worker CPU. In scratch measurements the first-request and warm maxima fell from 124 and 80 ms to 4 and 9 ms, within the Workers Free 10 ms allowance. At ChargeDesk traffic levels, the estimated Durable Object volume is about 10,000 requests per day against the 100,000 daily allowance.

The update uses the existing Durable Object class and binding and adds no Wrangler or D1 migration.

Update from v0.4.52 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.142. The existing Wrangler migration `v1` already provisions `ConversationSocket` on v0.4.52. Keep that migration and the `CONVERSATIONS` binding in the deployment. The update adds no Wrangler or D1 migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding. To roll back this update, redeploy v0.4.52 (the restore point for the measured installation is Worker version `9b6ba461`).

_Run Edit Run fleet, 2026-11-28._

## 0.4.52 — 2026-11-27

The stateless Worker now dispatches three GET requests to the existing `ConversationSocket` Durable Object. Live v0.4.51 Worker fetch CPU p99 was 23.90 ms. The highest first-request and warm readings for these routes on the fixed scratch Worker were below the Workers Free 10 ms limit.

- **Settings** (`/projects/:id/settings`) used 65 ms live. The fixed scratch maximum was 4 ms on the first request and 1 ms warm.
- **Contact identity links** (`/api/management/projects/:id/contacts/:id/identity-links`) used 25 ms live. The fixed scratch maximum was 2 ms on the first request and 0 ms warm.
- **Signed-out root redirect** (`/`) used 15 ms live. The fixed scratch maximum was 2 ms on the first request and 1 ms warm.

The update uses the existing Durable Object and requires no migration.

Update from v0.4.51 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.142. The existing Wrangler migration `v1` already provisions `ConversationSocket` on v0.4.51. Keep that migration and the `CONVERSATIONS` binding in the deployment. The update adds no Wrangler or D1 migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-27._

## 0.4.51 — 2026-11-27

- **Owner pages on Workers Free.** The existing `ConversationSocket` Durable Object renders sign-in and selected workspace pages and handles heavier reads for Inbox, tickets, contacts, reports, knowledge and settings. The object also handles sign-in and activation requests that could exceed the Worker’s CPU allowance.

- **Project and ticket WebSockets.** The Worker forwards each upgrade directly to the Durable Object that owns the connection. That object checks access and accepts the hibernating WebSocket. Hosted Worker CPU for project upgrades fell from 13 to 2 ms warm and from 8 to 1 ms on a fresh isolate. Ticket upgrades fell from 8 to 2 ms warm and from 10 to 2 ms on a fresh isolate. All four measurements fit the Workers Free 10 ms allowance.

Update from v0.4.50 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.142. The existing Wrangler migration `v1` already provisions `ConversationSocket` on v0.4.50. Keep that migration and the `CONVERSATIONS` binding in the deployment. The update adds no Wrangler or D1 migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-27._

## 0.4.50 — 2026-11-27

- **Scheduled work and Queue deliveries on Workers Free.** The existing `ConversationSocket` Durable Object runs the scheduled pass and each delivered job. Scheduled tick dispatch now uses zero Queue operations. In hosted measurements, Cron CPU fell from 0–2 ms to 0–1 ms across 11 ticks. Queue delivery CPU fell from 12–128 ms to a maximum of 0 ms across 18 deliveries. The Durable Object used 30–168 ms for each scheduled pass (35 ms median) and 17–53 ms for each delivered job.

- **Widget sessions and new conversations on Workers Free.** The existing `ConversationSocket` Durable Object handles both paths. On a hosted Worker, opening a widget session fell from 14 ms to 0 ms on a fresh isolate and from 5 ms to 0 ms warm (3 ms maximum after the change). Starting a conversation with `POST /api/conversations` fell from 23 ms to 1 ms on a fresh isolate and from 6 ms to 0 ms warm (1 ms maximum). The Durable Object recorded 16 ms on the first request and 4–6 ms warm. The release requires no new Durable Object class or migration.

Update from v0.4.49 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.142. The existing Wrangler migration `v1` already provisions `ConversationSocket` on v0.4.49. Keep that migration and the `CONVERSATIONS` binding in the deployment. The update adds no Wrangler or D1 migrations. Any `scheduled.tick` messages still queued at upgrade go through the Queue’s retry and dead-letter handling. The next Cron tick rediscovers work that is still due. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-27._

## 0.4.49 — 2026-11-27

- **Chat and inbox on Workers Free.** A visitor’s chat message and the team’s inbox list now fit the Workers Free CPU limit. HappyToHelp runs both requests inside the `ConversationSocket` Durable Object through the `CONVERSATIONS` binding. Each conversation handles its own sends, and each project handles its own inbox list.

- **Fewer database round trips.** Widget settings and inbox pages load from fewer D1 queries, including the related information the inbox displays.

- **Ticket merges.** An away reply queued before a merge can no longer change the merged source ticket after confirmation.

- **Scheduled work on Workers Free.** The minute Cron trigger checks for due work and hands the processing to the existing Queue. The Queue consumer runs the scheduled pass with its own CPU allowance.

Update from v0.4.48 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.142. The existing Wrangler migration `v1` already provisions `ConversationSocket` on v0.4.48. Keep that migration and the `CONVERSATIONS` binding in the deployment. The update adds no Wrangler or D1 migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-27._

## 0.4.48 — 2026-11-27

- **Relay delivery rows keep the recipient and subject.** An owner sign-in email sent through the Run Edit Run relay is recorded with its recipient and subject, as with your own provider, so the sign-in activation check can match a used link to its delivery. An accepted send leaves the error column empty; a refused, uncertain or unanswered send records the relay’s HTTP status and any error code there. The message itself is never stored.

- **Hosted demo start failures.** The hosted demo deploys with Run Edit Run 0.2.142: a demo copy whose start fails late is now recorded and ended instead of holding its place.

Update from v0.4.47 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.142. An installation on v0.4.47 needs no new migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-27._

## 0.4.47 — 2026-11-27

- **Owner sign-in relay delivery records.** Each owner sign-in email attempt through the Run Edit Run relay creates an `email_deliveries` row. The outcome records the relay’s HTTP status and any machine-readable error code, such as `business_mail_recipient_forbidden`. The row excludes recipients, message content and credentials.

- **Mail provider switches.** A full deployment replaces the held mail key when switching between Run Edit Run and your own provider, once the installer has recorded the previous deployment’s mail settings.

- **Hosted demo deployment.** The hosted demo deploys with the owner-only mail setting and batches database migrations and sample inbox data during startup.

Update from v0.4.46 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.141. An installation on v0.4.46 needs no new migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-27._

## 0.4.46 — 2026-11-27

- **Lower Worker CPU.** The Worker does less work during Inbox loads, chat messages and scheduled recovery. In the chat benchmark, the 90th-percentile Worker time per message fell from 16.1 to 11.3 ms and D1 reads per chat POST fell from 988 to 770. The Inbox page shell is now built ahead of time, and the Inbox recovery check runs on the workspace read.
- **Chat replies keep their order.** With outbound email configured, or with workspace rules that depend on the current ticket, a visitor’s message still runs those steps inline, in order. Ordinary chat uses its queued delivery.
- **Setup confirms the starter AI with a real reply.** Setup asks the model for a short test reply with the assistant’s tool schemas attached, so a key that is saved but cannot answer a chat is no longer shown as confirmed. The provider check sends no visitor data and no executable tools.
- **A failed AI reply returns the chat to the team.** When the starter assistant’s reply request fails, the conversation goes back to the unassigned team queue with the away reply, instead of waiting on a reply that never arrives.

Update from v0.4.45 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.136. An installation on v0.4.45 needs no new migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-27._

## 0.4.45 — 2026-11-26

- **Owner sign-in mail through the platform relay.** `MAIL_RECIPIENTS=owner` now also works with `MAIL_PROVIDER=rer`, for a Business with no mail provider of its own: the owner’s own sign-in link goes through the platform’s owner-only relay, with no DNS to set up. The platform assigns `MAIL_FROM`, `MAIL_RELAY_URL` (its `/api/managed-mail/send`) and the private `MAIL_API_KEY`. Deploy now requires the owner address (`H2H_SETUP_OWNER_EMAIL`, else `OWNER_EMAIL`) in this mode instead of deploying with nothing to send, and `MAIL_RECIPIENTS` is a public setting that defaults to `any`. Conversation mail and every other message stay off. Setup steps are in `docs/email.md`.
- **Sign-in link kept when the send is uncertain.** When the relay answers 504 or times out, the message may still arrive, so the sign-in link is no longer spent and the same link still signs in once. A send the relay refuses still spends the link.
- **Owner-only mail shown as on.** With `MAIL_RECIPIENTS=owner` and a provider configured, **Settings → Email** and the Setup “Email to you” row now say that sign-in links are sent to the owner only and all other email is off, where they used to read “off”.
- **Passkey step.** The passkey step says a passkey belongs to the address it was made on.
- **Local host.** The local guides explain that `rer setup --host 127.0.0.1` (or `localhost`, or `::1`) moves a local copy to another host once and keeps its data, that plain `rer dev` follows the saved address, and that a passkey must be added again after moving hosts (rer 0.2.136).
- **Hosted demo.** The hosted demo is deployed at each published release, and the homepage offers a “Try the demo” link to it.

Update from v0.4.44 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.136. An installation on v0.4.44 needs no new migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-26._

## 0.4.44 — 2026-11-26

v0.4.43 was tagged but never published. Its changes are included in v0.4.44 and listed below.

- **Owner sign-in mail.** `MAIL_RECIPIENTS=owner`, with your own email provider, sends one kind of message: the owner’s own sign-in link, to the configured owner address (`H2H_SETUP_OWNER_EMAIL`, else `OWNER_EMAIL`). The owner chooses **Email me a sign-in link** on the sign-in page and receives a single-use link that expires after 15 minutes. Any other address, a teammate’s included, gets no mail and the same answer. Password resets, invitations, notifications, replies and surveys stay off, exactly as with outbound email off. The default, `any`, keeps ordinary behaviour, and managed email (`MAIL_PROVIDER=rer`) is refused with `MAIL_RECIPIENTS=owner` at deploy. Setup steps are in `docs/email.md`.
- **Cron cursors across settings.** When an SLA policy or business calendar changes mid-lap, the SLA rebuild restarts from the first ticket, so tickets on pages it had already passed pick up the change. Two overlapping runs no longer overwrite each other’s cursor. With CSAT surveys on in several workspaces, survey discovery rechecks recent resolutions by the shortest enabled delay, so a workspace with a longer delay no longer holds back invitations that are already due elsewhere.
- **CI.** Verify runs once per commit on push, and no longer on pull requests or a daily schedule. A release tag whose commit already passed on push runs only the slow tier: installer journeys, legacy export and every-release upgrades. CI counts the tests and fails when the count passes the cap in `test-budget.json`.
- **Idle scheduled minutes.** Each minute the Worker first asks D1, in one query, whether any scheduled work is due, and starts the scheduled consumers only when something is. Housekeeping and recovery checks are split into groups taken in turn, one group a minute, so each query stays within D1’s limit on table references. Expired rate-limit counters are removed on time even when nothing else is due. The Worker loads its request, queue and email code only when that kind of event arrives, so a scheduled minute does not load the whole application.
- **Local passkeys.** A new local installation uses `localhost` instead of `127.0.0.1`, because passkeys need a domain name and cannot use an IP address. An existing copy keeps its saved host. On a copy set up on `127.0.0.1`, **Profile → Security** names the one-time move to `localhost` that keeps its data: `rer dev --stop && rer setup --host localhost && rer dev`.
- **Scheduled D1 reads.** With SLA policies, CSAT surveys and a webhook active, the minute cron read 53,891, 112,891 and 271,291 D1 rows at 600, 1,200 and 3,000 conversations respectively. It now reads 99 at all three sizes. Integration discovery reads only unprepared intents and deliveries still queued or claimed.
- **SLA backstop.** The rolling SLA rebuild reads only open tickets and tickets with an open alert. After a full pass it waits up to an hour before the next one, and starts again when an SLA policy or business calendar changes.
- **Survey discovery.** A stored cursor lets the cron advance through resolutions in order. Each resolution is still rechecked until its invitation would be due.
- **Ticket updates.** In the reply benchmark, D1 reads fell from about 1,260 to 100 and writes fell from about 470 to 150.
- **Handle time.** The Handle time panel refreshes every 60 seconds while the tab is visible. It also refreshes when the tab becomes visible or regains focus.
- **Open-ticket polls.** Across the same three workspace sizes, a Handle time poll dropped from 1,819–9,019 D1 rows to 20 and a local-agent delegations poll dropped from 817–4,017 to 17. The device list counts only live and queued jobs for each device.
- **Team reports.** Handle time in team reports and scheduled team report emails reads only sessions that overlap the selected dates. A 30-day team report went from up to 8.97 million D1 reads to 51,682.
- **Ticket presence.** The five-second presence sweep reuses each stream’s authorization for up to a minute. Frames sent by the stream, replays and event deliveries still check the session live, so a revoked or narrowed stream closes on its next frame.
- **Database migrations.** Migration 339 adds indexes for open tickets, open SLA alerts, unprepared integration intents, live deliveries, survey discovery and handle-session end times. It also adds the survey discovery cursor table. Migration 340 replaces the Inbox count and report cohort triggers so they skip unchanged count buckets and rebuild report rows only when a field used by the report changes. Migration 341 adds poll indexes for handle sessions by ticket and start time, local-agent jobs by ticket and by device and status, and devices by operator. It drops `ticket_handle_conversation`, as recorded in the upgrade schema expectations.

Update from v0.4.42 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.136. From v0.4.42, apply `339_flat_scheduled_reads.sql`, `340_ticket_update_writes.sql` and then `341_open_ticket_poll_reads.sql` once before serving HTTP or queue traffic. For older installations, first follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-26._

## 0.4.42 — 2026-11-24

- **Visitor read acknowledgements.** The hosted widget acknowledges a delivered reply even if an operator socket closes. In the hosted reproduction, acknowledgement failures fell from 19 in 24 attempts to zero.
- **Widget ratings.** Thumbs-up and thumbs-down rating buttons render correctly in the hosted widget.
- **Draft discard.** Choosing **Discard** when leaving a conversation clears that conversation’s browser and server drafts, so the text stays cleared on return.
- **First check.** The README and setup guides explain how to send one signed-out test message with an email address at `/contact` and confirm it reaches **Inbox**.
- **Owner entry.** The README and installer guide explain how to open the private `RER_OPEN` link from plain `rer dev`. The README also points hosted owners to their installation’s `/login` page.
- **Hosted setup.** The README and setup guide explain that hosted deployment requires a real `OWNER_EMAIL` and rejects reserved addresses before deployment.
- **Import completion.** The README and moving-in guide explain that an import is complete when its row under **Your imports** reads `<file> — Complete`. The Zendesk importer evidence digest and size now match the updated guide.

Update from v0.4.41 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.131. An installation on v0.4.41 needs no new migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-24._

## 0.4.41 — 2026-11-24

v0.4.40 was tagged but never published because its release-upgrade check failed. The changes recorded in the 0.4.40 changelog entry are included in v0.4.41.

- **Installer upgrade verification.** The installer’s release-upgrade test uses the predecessor tag declared in `RELEASE.json` and accepts manifests that omit `pendingMigrations`.

Update from v0.4.39 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.131. An installation on v0.4.39 needs no new migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-24._

## 0.4.40 — 2026-11-23

- **Live Inbox.** The Inbox refreshes when its live connection opens, so new conversations with text or attachments appear without a page reload.
- **Mobile Inbox.** An open desktop conversation keeps its transcript and reply composer visible when the window narrows to 390 px.
- **Local setup.** The installer guide explains that selecting **Save and continue** after entering your customer-facing name opens the Setup checklist.

Update from v0.4.39 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.131. An installation on v0.4.39 needs no new migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-23._


## 0.4.39 — 2026-11-23

- **Inbox replies.** Clicking another customer's row with unsent text preserves the draft in the original conversation. Switching within Inbox needs no discard confirmation. The outgoing composer is disabled while the selected conversation loads, so the next reply goes to the selected customer.
- **Hosted Inbox.** The Inbox stays usable after a successful send when reselecting a conversation supersedes a streamed workspace read.
- **Inbox views.** The Open view stays selected when live assignment counts change, preventing an unexpected jump to Yours.
- **Widget setup.** Saving the website address from the install-code tab keeps other widget edits pending until you save them separately.
- **Scheduled recovery.** Migration 337 adds indexes for pending work so recovery jobs read less completed history and skip work when there is nothing due.
- **D1 writes.** Migration 338 removes the live-poll index write on each mailbox poll. It also narrows email and SLA recovery indexes to work those jobs handle and removes a duplicate suspended-mail index, reducing per-event writes against the shared 100,000-write daily D1 budget.
- **Published releases.** The Run page, walkthrough and install command continue to check out the exact tag of the latest published GitHub Release.
- **Local setup.** The installer guide explains that first launch downloads Playwright’s headless Chromium if it is missing from the browser cache and that rer uses it to check owner entry.

Update from v0.4.38 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.131. From v0.4.38, apply `337_scheduled_recovery_reads.sql` and then `338_scheduled_recovery_writes.sql` once before serving HTTP or queue traffic. For older installations, first follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-23._


## 0.4.38 — 2026-11-23

- **Quick start.** The release checkout command works in zsh and Bash on the Run page and in all seven copies in the README and installation guides. It reports when it cannot find a published release with a version tag.
- **Run page.** The copy button uses the updated published-release command shown on the page.
- **Inbox.** If a saved draft fails to load, operators can retry or continue without it. The composer unlocks when the read returns a 4xx response or a retry fails.
- **Saved replies.** Archiving a saved reply clears drafts made from it, so operators can still reply on those conversations.
- **Pending replies.** When an operator switches to another conversation and back during a send, the composer waits for the result. A sent reply stays out of the composer. If the send fails, the draft returns and can be sent once.
- **Hosted setup.** A dry run can finish with the local trial owner and reports what a real deployment needs, including the option to set `MAIL_PROVIDER=none` and use the one-time owner link.

Update from v0.4.37 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.131. An installation on v0.4.37 needs no new migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-23._


## 0.4.37 — 2026-11-22

- **Inbox.** The composer stays bound to the conversation it displays. Sending is paused while another conversation loads, so a reply cannot go to the previous customer during a switch. The server returns HTTP 409 when a supplied composer conversation ID differs from the target conversation and leaves the draft intact.
- **Saved replies.** Edits made before a saved reply finishes inserting survive a reload of the same ticket in the same tab. Once a new saved reply is stored, the API returns HTTP 201 with its ID even if knowledge references cannot be rendered. Retrying the same dashboard submission with the same `Idempotency-Key` returns the original ID and leaves a single saved reply.
- **Worker.** A completed Setup check remains successful if its result cannot be read immediately. A committed article save or publication remains successful if the subsequent knowledge index refresh fails. The dashboard can show the completed write and let the operator reload its details.
- **Quick start.** The README and installation guides continue to select the latest published GitHub Release. For an existing checkout, they show how to reopen it if the shell cannot find `rer`.
- **Hosted setup.** The operations guide explains how to supply Cloudflare credentials together in the process environment or in one private env file.

Update from v0.4.36 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.131. An installation on v0.4.36 needs no new migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-22._


## 0.4.36 — 2026-11-22

- **Saved replies.** Edits to an inserted public saved reply survive a reload in the same tab. Clearing the reply and then typing preserves the new text without bringing back the discarded template.
- **Quick start.** The README, installation guides and Run page resolve the latest published GitHub Release before cloning. The guides also explain first-start progress and the Chromium owner-entry check.
- **Setup.** A visit to the configured website with the installed widget can confirm the widget row automatically. Setup names the remaining checks and explains when a receiving address is local or cannot receive replies.
- **Inbox.** The conversation list announces the visitor email once to screen readers.
- **Attachments.** Plain-text downloads declare UTF-8 so accented characters are displayed correctly.
- **Reports.** Conversation metrics and their date-range filter appear before Team workload.
- **Rer 0.2.131.** First local start reports progress every 20 seconds, checks owner entry with Chromium on macOS and serves a retryable response while the app starts. Cloudflare deploy progress includes the current D1 migration and total for the database.

Update from v0.4.35 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.131. An installation on v0.4.35 needs no new migrations. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding.

_Run Edit Run fleet, 2026-11-22._


## 0.4.35 — 2026-11-22

v0.4.34 was tagged but never published because its installer verification failed. v0.4.35 includes the changes recorded in the v0.4.34 changelog entry.

- **Installer verification.** The fresh-clone restore journey now verifies Setup observations for the signed-in workspace separately while checking the remaining restored data against the archive. Full push verification runs the same native install, export, import, restore and reset journey.

Update from v0.4.33 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody before updating. Stop the old Worker and retain native owners, memberships, permissions, support history, files, erasure fences and every applied migration identity. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.129. A v0.4.33 installation applies no migrations. Its 200 SQL files are byte-identical to this release. Older installations must first apply every missing published migration once in filename order before this Worker serves HTTP or queue traffic. From v0.4.26, apply 333_report_cohorts.sql, 334_media_message_reads.sql, 335_socket_replay_projection.sql and 336_solved_time_rule_reads.sql; from v0.4.25 or v0.4.24, first apply the missing 330_identity_recovery.sql even when 331 and 332 are already recorded. Retain prior release buyer steps, including 332's conditional cleanup, the report and replay backfills, and report projection reconstruction after portable restore. Keep the durable recovery revocation watermark on rollback; portable restore requires fresh Managed recovery and custody binding. Build and run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. The dry run runs locally without provider credentials. Check the owner name separately. If the first hosted deploy has no saved name, pass `--owner-name` with the owner's display name. Legacy v1 remains cleanup-only and incomplete cleanup remains pending. Updating starts no import, repairs no earlier imported assignment, activates no mail provider and grants no historical user access. No reset, production import, recovery adoption, cutover or production deployment is authorized by this preparation.

_Run Edit Run fleet, 2026-11-22._


## 0.4.34 — 2026-11-22

An update from v0.4.33 covering saved replies, the public quick start and local owner-entry guidance.

- **Saved replies:** if you edit a public reply while a saved reply is loading, the editor keeps your edits. If the saved reply has already been staged, HappyToHelp discards that use so it cannot reappear after a reload.
- **Inbox:** when the ticket subject matches the message preview, assistive technology reads the text once.
- **Run page and walkthrough:** the install command and walkthrough use the same published HappyToHelp tag and its rer version. The public quick start stays on v0.4.33 with rer 0.2.128 until v0.4.34 is published.
- **Local owner entry:** this checkout pins rer 0.2.129. Wait for `RER_READY` and open the private `RER_OPEN` link to enter Setup as the owner. If the saved port is busy, free it before restarting or run `rer setup --port 8788` with a free port and omit `--host` to retain the saved hostname and data. Chromium readiness can still time out in an isolated browser home on macOS.
- **Hosted setup:** check the owner name separately from the offline dry-run report. Pass `--owner-name` on the first deploy if there is no saved owner name.
- **Migrations:** the 200 SQL files are byte-identical to v0.4.33.

Update from v0.4.33 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody before updating. Stop the old Worker and retain native owners, memberships, permissions, support history, files, erasure fences and every applied migration identity. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.129. A v0.4.33 installation applies no migrations. Its 200 SQL files are byte-identical to this release. Older installations must first apply every missing published migration once in filename order before this Worker serves HTTP or queue traffic. From v0.4.26, apply 333_report_cohorts.sql, 334_media_message_reads.sql, 335_socket_replay_projection.sql and 336_solved_time_rule_reads.sql; from v0.4.25 or v0.4.24, first apply the missing 330_identity_recovery.sql even when 331 and 332 are already recorded. Retain prior release buyer steps, including 332's conditional cleanup, the report and replay backfills, and report projection reconstruction after portable restore. Keep the durable recovery revocation watermark on rollback; portable restore requires fresh Managed recovery and custody binding. Build and run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. The dry run runs locally without provider credentials. Check the owner name separately. If the first hosted deploy has no saved name, pass `--owner-name` with the owner's display name. Legacy v1 remains cleanup-only and incomplete cleanup remains pending. Updating starts no import, repairs no earlier imported assignment, activates no mail provider and grants no historical user access. No reset, production import, recovery adoption, cutover or production deployment is authorized by this preparation.

_Run Edit Run fleet, 2026-11-22._


## 0.4.33 — 2026-11-22

An update from v0.4.32 covering local owner entry, hosted setup guidance and live Inbox updates.

- **Local owner sign-in:** wait for `RER_READY` and open the private `RER_OPEN` link to reach Setup signed in as the local owner. The release uses rer 0.2.128 and refreshes the Base copies to `6de49b64`. If the local link expires, the owner entry page shows how to get a fresh one.
- **Hosted deployment and first-owner sign-in:** when there is no saved owner name, supply `--owner-name "Your name"` on the first deploy. The offline dry run lists the required owner input. For hosted setup with email off, the sign-in command prints the first-owner link on its own line for the agent to pass privately as `tools[].sign_in` in `session.report`.
- **Inbox:** choosing **Solve and ask for a rating** updates the open ticket to **Solved** without a reload, and the visitor still receives the rating prompt. The live collaboration warning appears on a socket failure and stays hidden during the initial connection. The tooltip layer attaches to the rendered page without a hydration mismatch.
- **Quick start and Setup guides:** the Run page, README and install guides give commands for the same tagged checkout and rer version. Setup guidance uses **Your website address** for the widget and points to **Inbox → Knowledge → Create Article** for help-center publishing.
- **Migrations:** the 200 SQL files are byte-identical to v0.4.32. The two applied agent-door migrations are recorded as seed-owned in the Base copy inventory.

Update from v0.4.32 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody before updating. Stop the old Worker and retain native owners, memberships, permissions, support history, files, erasure fences and every applied migration identity. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.128. A v0.4.32 installation applies no migrations. Its 200 SQL files are byte-identical to this release. Older installations must first apply every missing published migration once in filename order before this Worker serves HTTP or queue traffic. From v0.4.26, apply 333_report_cohorts.sql, 334_media_message_reads.sql, 335_socket_replay_projection.sql and 336_solved_time_rule_reads.sql; from v0.4.25 or v0.4.24, first apply the missing 330_identity_recovery.sql even when 331 and 332 are already recorded. Retain prior release buyer steps, including 332's conditional cleanup, the report and replay backfills, and report projection reconstruction after portable restore. Keep the durable recovery revocation watermark on rollback; portable restore requires fresh Managed recovery and custody binding. Build and run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. The dry run needs no provider credentials and makes no provider requests; it does not qualify remote readiness. Legacy v1 remains cleanup-only and incomplete cleanup remains pending. Updating starts no import, repairs no earlier imported assignment, activates no mail provider and grants no historical user access. No reset, production import, recovery adoption, cutover or production deployment is authorized by this preparation.

_Run Edit Run fleet, 2026-11-22._


## 0.4.32 — 2026-11-21

An update from the latest published release, v0.4.31. This release updates the restore and setup experience, improves imports from Zendesk, connected mailboxes and older HappyToHelp workspaces, and fixes several day-to-day support workflows.

- **Installation and restore:** pins rer 0.2.127 and refreshes the Base copies to `c21583b3`. Restore a hosted export into a native destination. The post-restore journey uses the native owner session to check readiness and guide the owner back into the restored installation.
- **Setup and Cutover:** the managed-install guide explains how to repeat the start command to reopen a copy and how to restart a local checkout after changing settings. Setup marks the email-to-yourself check unavailable when local outbound mail is off and leaves it out of the progress count. The email and widget cards in Cutover link directly to the live-mail and local widget check guides.
- **Zendesk fidelity:** Move in accepts documented JSON arrays and API collections alongside newline-delimited exports. Numeric fields follow their source definitions and reject values that cannot be represented exactly. Imports retain primary phone numbers and the supported ticket-to-requester, requester-to-company and message-to-supplied-file links. The field ledger and review explain what came across, where source warnings came from, and what remains source-only, including followers, satisfaction history, extra company memberships and unsupported field types. Collect every needed API page and supply attachment bytes before importing.
- **Mailbox history and legacy imports:** read selected Gmail, Microsoft 365 or IMAP folders into a private Move in review without turning on live mail. Imported history stays out of customer views and Reports. The legacy package flow brings historical conversations, supported files, help articles and saved replies into a separate workspace. It retains source attribution and can match an old assignee to one current teammate. Old credentials and access stay behind, and AI, mail and old automatic work start off or paused. Large import undo now reports progress and identifies records that block reversal.
- **Widget and account access:** Setup confirms widget website changes and makes the steps for trying the widget clearer. The public widget explains when chat is unavailable. Local owners can re-enter Setup and choose a password without entering the generated starter password. Teammates land in the inbox after accepting an invitation. Invitation copy confirmations keep the private link out of announcements, and a clipboard failure offers an explicit way to reveal it for manual copying.
- **Inbox, AI and workspace fixes:** bulk replies stay within the database statement budget, and AI reply usage is reported for the selected workspace. Workspace creation opens Setup for the new workspace. Ticket-reference search respects the current workspace and access rules. Workflow scheduling gives clearer time-zone guidance, and delegation setup shows the developer values for the selected workspace.
- **Public and contributor documentation:** the guides explain connected-app setup, how to reach support through the Help Center, and how contributors install locked dependencies and run repository checks with Node 22.20.0 and pnpm 10.12.4. The release also carries test-only updates and Verify shard balancing. Those are not user-visible changes.
- **Migrations:** the 200 SQL files are byte-identical to v0.4.31. No new migration step is required for this upgrade.

Update from v0.4.31 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody before updating. Stop the old Worker and retain native owners, memberships, permissions, support history, files, erasure fences and every applied migration identity. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.127. A v0.4.31 installation applies no migrations. Its 200 SQL files are byte-identical to this release. Older installations must first apply every missing published migration once in filename order before this Worker serves HTTP or queue traffic. From v0.4.26, apply 333_report_cohorts.sql, 334_media_message_reads.sql, 335_socket_replay_projection.sql and 336_solved_time_rule_reads.sql; from v0.4.25 or v0.4.24, first apply the missing 330_identity_recovery.sql even when 331 and 332 are already recorded. Retain prior release buyer steps, including 332's conditional cleanup, the report and replay backfills, and report projection reconstruction after portable restore. Keep the durable recovery revocation watermark on rollback; portable restore requires fresh Managed recovery and custody binding. Build and run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. The dry run needs no provider credentials and makes no provider requests; it does not qualify remote readiness. Legacy v1 remains cleanup-only and incomplete cleanup remains pending. Updating starts no import, repairs no earlier imported assignment, activates no mail provider and grants no historical user access. No reset, production import, recovery adoption, cutover or production deployment is authorized by this preparation.

_Run Edit Run fleet, 2026-11-21._


## 0.4.31 — 2026-11-15

An update from the latest published release, v0.4.28, combining the staff-importer, sign-in documentation, ticket-identity, native public-contact and Zendesk pull-assignment fixes with the later field-visibility fixes and test-only release-upgrade and delegation journey corrections. The immutable v0.4.29 and v0.4.30 tags failed release qualification and remain unreleased; neither is an upgrade baseline.

- **Zendesk staff fields:** upload and source-pull imports retain supported, active agents-only field definitions and typed ticket values for staff review. Customer request forms require explicit source proof of portal visibility; hidden fields and imports whose visibility proof is unavailable stay out of those forms. Portal read-only, solve requirements, defaults and tag side effects still need native review where reported; importing a field does not activate those source policies.
- **Field visibility after erasure:** erasure removes source identifiers while retaining only the visibility decision needed to keep agents-only or unproven fields out of customer request forms. Zendesk pulls retain supported typed field values for staff review. Setup distinguishes imported staff-only fields from customer form readiness.
- **Imported ticket identity:** Zendesk and historical legacy imports preserve supported priority values and assign a ticket only when its recorded staff email matches one current workspace member unambiguously. A source staff record grants no membership or sign-in authority. Unmatched assignments stay unassigned with a reported omission; missing or unsupported priority is reported and defaults to Normal. Zendesk source pulls now carry the assignee record with each ticket batch, including staff already settled by an earlier batch. Tickets without a requester use a protected workspace-local “No requester” identity, shown without a customer profile or customer actions and excluded from customer operations and outbound recipients. Existing imported assignments are not rewritten by updating.
- **Native public contact:** the installation's retained support workspace supplies the native chat widget on the public home, Run, contract and docs pages and its own help center, plus the published Contact support request form. New workspaces receive the contact form and email-collection setting; the original owner's authenticated Setup can provision missing contact defaults without replacing existing forms. Visitor email remains unverified, automatic collection stays off, and contact submissions retain the normal native authority boundaries. Public portal sign-in and request forms explain when email delivery is unavailable and offer chat; narrow Run pages leave room for the chat launcher. Widget text and help-center controls retain the landed readability and layout fixes. These changes qualify no live mail provider or hosted customer journey.
- **Installation identity and documentation:** explicit owner and workspace answers take precedence over configured installation defaults; unanswered identity is derived. The install guide leads with the installer that brings Node and pnpm, and clarifies that normal setup does not download Chromium while browser verification does. Deployment docs distinguish the credential-free, zero-outbound dry run from live deployment prerequisites. Mail-off owner entry uses the supported native `scripts/hosted-signin.mjs` command or an existing native password; pinned rer 0.2.117's `rer signin` native-account dispatch gap remains documented. Keep one-time sign-in links private. The existing happytohelp.com and app.happytohelp.com services are unchanged.
- **Release-upgrade qualification:** the previous-release fixture now uses the verified v0.4.28 source commit and tree with its 200 migrations, instead of v0.4.26. This corrects the stale baseline that made the unreleased v0.4.29 tag expect no added migrations while actually upgrading a 196-migration store. The fresh-clone delegation journey supplies the email now required by the native widget and opens the installation's existing contact widget, including after reload, instead of mounting a second widget. The baseline and delegation changes are test-only work, not user-visible product changes; the release adds no product migration.
- **Migrations and toolchain:** no new or modified SQL migrations since v0.4.28. The inventory remains 200 files, highest prefix 336; migration 326 remains absent. Node 22.20.0, pnpm 10.12.4 and rer 0.2.117 are unchanged. No contract status or provider-readiness claim changes.

Update from v0.4.28 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody before updating. Stop the old Worker and retain native owners, memberships, permissions, support history, files, erasure fences and every applied migration identity. Use Node 22.20.0, pnpm 10.12.4 and the unchanged pinned rer 0.2.117. There are no new migrations from v0.4.28: the inventory remains 200 SQL files, ending at 336_solved_time_rule_reads.sql, with no migration 326. Older installations must first apply every missing published migration once in filename order before this Worker serves HTTP or queue traffic. From v0.4.26, apply 333_report_cohorts.sql, 334_media_message_reads.sql, 335_socket_replay_projection.sql and 336_solved_time_rule_reads.sql; from v0.4.25 or v0.4.24, first apply the missing 330_identity_recovery.sql even when 331 and 332 are already recorded. Retain prior release buyer steps, including 332's conditional cleanup, the report and replay backfills, and report projection reconstruction after portable restore. Keep the durable recovery revocation watermark on rollback; portable restore requires fresh Managed recovery and custody binding. Build and run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. The dry run needs no provider credentials and makes no provider requests; it does not qualify remote readiness. Legacy v1 remains cleanup-only and incomplete cleanup remains pending. Updating starts no import, repairs no earlier imported assignment, activates no mail provider and grants no historical user access. No reset, production import, recovery adoption, cutover or production deployment is authorized by this preparation.


## 0.4.30 — 2026-11-15 (retired, unreleased tag)

An update from the latest published release, v0.4.28, combining the staff-importer, sign-in documentation, ticket-identity, native public-contact and Zendesk pull-assignment fixes with the later field-visibility and release-upgrade fixture corrections. The immutable v0.4.29 tag failed release qualification and was never released; it is not an upgrade baseline.

- **Zendesk staff fields:** upload and source-pull imports retain supported, active agents-only field definitions and typed ticket values for staff review. Customer request forms require explicit source proof of portal visibility; hidden fields and imports whose visibility proof is unavailable stay out of those forms. Portal read-only, solve requirements, defaults and tag side effects still need native review where reported; importing a field does not activate those source policies.
- **Field visibility after erasure:** erasure removes source identifiers while retaining only the visibility decision needed to keep agents-only or unproven fields out of customer request forms. Zendesk pulls retain supported typed field values for staff review. Setup distinguishes imported staff-only fields from customer form readiness.
- **Imported ticket identity:** Zendesk and historical legacy imports preserve supported priority values and assign a ticket only when its recorded staff email matches one current workspace member unambiguously. A source staff record grants no membership or sign-in authority. Unmatched assignments stay unassigned with a reported omission; missing or unsupported priority is reported and defaults to Normal. Zendesk source pulls now carry the assignee record with each ticket batch, including staff already settled by an earlier batch. Tickets without a requester use a protected workspace-local “No requester” identity, shown without a customer profile or customer actions and excluded from customer operations and outbound recipients. Existing imported assignments are not rewritten by updating.
- **Native public contact:** the installation's retained support workspace supplies the native chat widget on the public home, Run, contract and docs pages and its own help center, plus the published Contact support request form. New workspaces receive the contact form and email-collection setting; the original owner's authenticated Setup can provision missing contact defaults without replacing existing forms. Visitor email remains unverified, automatic collection stays off, and contact submissions retain the normal native authority boundaries. Public portal sign-in and request forms explain when email delivery is unavailable and offer chat; narrow Run pages leave room for the chat launcher. Widget text and help-center controls retain the landed readability and layout fixes. These changes qualify no live mail provider or hosted customer journey.
- **Installation identity and documentation:** explicit owner and workspace answers take precedence over configured installation defaults; unanswered identity is derived. The install guide leads with the installer that brings Node and pnpm, and clarifies that normal setup does not download Chromium while browser verification does. Deployment docs distinguish the credential-free, zero-outbound dry run from live deployment prerequisites. Mail-off owner entry uses the supported native `scripts/hosted-signin.mjs` command or an existing native password; pinned rer 0.2.117's `rer signin` native-account dispatch gap remains documented. Keep one-time sign-in links private. The existing happytohelp.com and app.happytohelp.com services are unchanged.
- **Release-upgrade qualification:** the previous-release fixture now uses the verified v0.4.28 source commit and tree with its 200 migrations, instead of v0.4.26. This corrects the stale baseline that made the unreleased v0.4.29 tag expect no added migrations while actually upgrading a 196-migration store. The fresh-clone delegation journey supplies the email now required by the native widget. These are test-data corrections; the release adds no product migration.
- **Migrations and toolchain:** no new or modified SQL migrations since v0.4.28. The inventory remains 200 files, highest prefix 336; migration 326 remains absent. Node 22.20.0, pnpm 10.12.4 and rer 0.2.117 are unchanged. No contract status or provider-readiness claim changes.

Update from v0.4.28 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody before updating. Stop the old Worker and retain native owners, memberships, permissions, support history, files, erasure fences and every applied migration identity. Use Node 22.20.0, pnpm 10.12.4 and the unchanged pinned rer 0.2.117. There are no new migrations from v0.4.28: the inventory remains 200 SQL files, ending at 336_solved_time_rule_reads.sql, with no migration 326. Older installations must first apply every missing published migration once in filename order before this Worker serves HTTP or queue traffic. From v0.4.26, apply 333_report_cohorts.sql, 334_media_message_reads.sql, 335_socket_replay_projection.sql and 336_solved_time_rule_reads.sql; from v0.4.25 or v0.4.24, first apply the missing 330_identity_recovery.sql even when 331 and 332 are already recorded. Retain prior release buyer steps, including 332's conditional cleanup, the report and replay backfills, and report projection reconstruction after portable restore. Keep the durable recovery revocation watermark on rollback; portable restore requires fresh Managed recovery and custody binding. Build and run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. The dry run needs no provider credentials and makes no provider requests; it does not qualify remote readiness. Legacy v1 remains cleanup-only and incomplete cleanup remains pending. Updating starts no import, repairs no earlier imported assignment, activates no mail provider and grants no historical user access. No reset, production import, recovery adoption, cutover or production deployment is authorized by this preparation.


## 0.4.29 — 2026-11-15 (retired, unreleased tag)

One combined update from v0.4.28, covering the landed staff-importer and sign-in documentation fixes together with the ticket-identity, native public-contact and Zendesk pull-assignment fixes.

- **Zendesk staff fields:** upload and source-pull imports retain supported, active agents-only field definitions and typed ticket values for staff review. Customer request forms require explicit source proof of portal visibility; hidden fields and imports whose visibility proof is unavailable stay out of those forms. Portal read-only, solve requirements, defaults and tag side effects still need native review where reported; importing a field does not activate those source policies.
- **Imported ticket identity:** Zendesk and historical legacy imports preserve supported priority values and assign a ticket only when its recorded staff email matches one current workspace member unambiguously. A source staff record grants no membership or sign-in authority. Unmatched assignments stay unassigned with a reported omission; missing or unsupported priority is reported and defaults to Normal. Zendesk source pulls now carry the assignee record with each ticket batch, including staff already settled by an earlier batch. Tickets without a requester use a protected workspace-local “No requester” identity, shown without a customer profile or customer actions and excluded from customer operations and outbound recipients. Existing imported assignments are not rewritten by updating.
- **Native public contact:** the installation's retained support workspace supplies the native chat widget on the public home, Run, contract and docs pages and its own help center, plus the published Contact support request form. New workspaces receive the contact form and email-collection setting; the original owner's authenticated Setup can provision missing contact defaults without replacing existing forms. Visitor email remains unverified, automatic collection stays off, and contact submissions retain the normal native authority boundaries. Public portal sign-in explains when email delivery is unavailable. These changes qualify no live mail provider or hosted customer journey.
- **Installation identity and documentation:** explicit owner and workspace answers take precedence over configured installation defaults; unanswered identity is derived. The install guide leads with the installer that brings Node and pnpm, and clarifies that normal setup does not download Chromium while browser verification does. Deployment docs distinguish the credential-free, zero-outbound dry run from live deployment prerequisites. Mail-off owner entry uses the supported native `scripts/hosted-signin.mjs` command or an existing native password; pinned rer 0.2.117's `rer signin` native-account dispatch gap remains documented. Keep one-time sign-in links private. The existing happytohelp.com and app.happytohelp.com services are unchanged.
- **Migrations and toolchain:** no new or modified SQL migrations since v0.4.28. The inventory remains 200 files, highest prefix 336; migration 326 remains absent. Node 22.20.0, pnpm 10.12.4 and rer 0.2.117 are unchanged. No contract status or provider-readiness claim changes.

Update from v0.4.28 without resetting. Back up D1, R2, Durable Object state, private settings and installation encryption custody before updating. Stop the old Worker and retain native owners, memberships, permissions, support history, files, erasure fences and every applied migration identity. Use Node 22.20.0, pnpm 10.12.4 and the unchanged pinned rer 0.2.117. There are no new migrations from v0.4.28: the inventory remains 200 SQL files, ending at 336_solved_time_rule_reads.sql, with no migration 326. Older installations must first apply every missing published migration once in filename order before this Worker serves HTTP or queue traffic. From v0.4.26, apply 333_report_cohorts.sql, 334_media_message_reads.sql, 335_socket_replay_projection.sql and 336_solved_time_rule_reads.sql; from v0.4.25 or v0.4.24, first apply the missing 330_identity_recovery.sql even when 331 and 332 are already recorded. Retain prior release buyer steps, including 332's conditional cleanup, the report and replay backfills, and report projection reconstruction after portable restore. Keep the durable recovery revocation watermark on rollback; portable restore requires fresh Managed recovery and custody binding. Build and run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. The dry run needs no provider credentials and makes no provider requests; it does not qualify remote readiness. Legacy v1 remains cleanup-only and incomplete cleanup remains pending. Updating starts no import, repairs no earlier imported assignment, activates no mail provider and grants no historical user access. No reset, production import, recovery adoption, cutover or production deployment is authorized by this preparation.


## 0.4.28 — 2026-11-14

This release includes the content of the tagged but unreleased v0.4.27. Credential-shaped notification test fixtures blocked source scanning for that tag; they now use short example markers. The local size documentation also reflects the qualified rer 0.2.117 results. v0.4.26 remains the previous public release.

- **Reports:** summary and team reports read indexed, message-bearing date cohorts, with separate timing distributions and SLA breakdowns. Workload reads the selected cohort and older active backlog while a maintained inventory preserves historical empty buckets. Overlapping handle sessions still include older tickets worked in the interval. Report evidence, labels and permissions remain live reads; these projections are not cached report totals.
- **Conversations and knowledge:** transcript assembly reuses article references within a response and skips article-free source arrays. Socket replay reads bounded pages of raw message and ordered attachment projections, then renders current knowledge and rechecks authority before sending. Message corrections, attachment changes and erasure update the replay data while retaining event identities. An attachment index narrows message reads, and a solved-time index narrows the scheduler’s due cohort without changing rule eligibility or cursor order.
- **Backup and restore:** derived report projections are excluded from portable archives and rebuilt after source rows and current write triggers are restored. Historical archive handling skips these derived backfills when the original inventory lacks their source subsystems. Keep normal backups and the installation’s existing custody and recovery requirements.
- **Installer and mail settings:** the managed integration recipe now carries the complete native migration inventory and current binding declarations. Public mail validation covers native SendGrid and Mailgun as well as Resend, Cloudflare and the managed relay. Explicit off, none or disabled selections normalize to mail off and remove stale public provider settings from emitted plans; private bindings remain separately selected and checked. This does not activate mail or establish provider readiness.
- **Local size tooling:** the pinned rer installer advances from 0.2.112 to 0.2.117. A seed-owned declaration exercises the built application with disposable synthetic local installations, exports SQL statement artifacts and supports a deliberate unbounded-read rejection exercise. Selected source and migration changes and daily scheduled verification use the shared build with queue consumers disabled for size measurement. This local tooling does not qualify live-provider limits or real-customer scale; synthetic text and attachment distributions and scheduled-consumer completion remain limitations.
- **Fresh hosted installs:** after the full migration inventory and this Worker are installed, normal writes maintain the new report and replay projections and existing reads use the new indexes. On an empty database there is no historical cohort or replay data to backfill. Managed recovery still requires compatible platform custody and a verified assertion; SQL alone enables no recovery authority. Legacy import and adoption remain inert until a package is imported through the approved flow. Updating starts no import and activates no mail provider; live hosted delivery and provider qualification remain separate.
- **Migrations:** four since v0.4.26, bringing the inventory from 196 to 200 files. `333_report_cohorts.sql` is additive: it creates report tables, a view, indexes and maintenance triggers and immediately backfills derived membership, workload and bucket-presence rows without rewriting business rows. `334_media_message_reads.sql` adds only the media-message read index. `335_socket_replay_projection.sql` is additive to the outbox schema: it adds nullable raw-message and media columns, immediately fills existing outbox rows from retained native data, and installs synchronization triggers. It therefore writes derived data on upgrade. `336_solved_time_rule_reads.sql` adds only the solved-time expression index. Apply missing migrations once in filename order before the new Worker serves HTTP or queue traffic. Migration 326 remains absent.

Update from v0.4.26 without resetting; v0.4.25 and v0.4.24 are also upgrade baselines. Back up D1, R2, Durable Object state, private settings and installation encryption custody, then stop the old Worker. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.117. Retain native owners, permissions, support history, files, erasure fences and every applied migration identity. On v0.4.26 apply 333_report_cohorts.sql, 334_media_message_reads.sql, 335_socket_replay_projection.sql and 336_solved_time_rule_reads.sql once in that order. On v0.4.25 or v0.4.24 first apply the missing 330_identity_recovery.sql once even though 331 and 332 are already recorded, then apply 333 through 336 in filename order. Retain earlier published buyer steps, including 332’s conditional cleanup; older installations first apply every other missing published migration in filename order. Finish all missing migrations BEFORE the new Worker serves HTTP or queue traffic. Report and replay backfills run during migration; report projections are rebuilt after portable restore. There is no migration 326. Keep the durable recovery revocation watermark on rollback, and require fresh Managed custody binding after portable restore. Run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. Legacy v1 remains cleanup-only and incomplete cleanup remains pending. No reset, mail activation, recovery adoption, production import, cutover or production deployment is authorized by this preparation.

## 0.4.26 — 2026-11-14

- **Release identity on health:** `/health` now includes `release: {version, sourceCommit}` on both healthy and unavailable responses, baked into the Worker at build time. Managed source copies use the upstream release commit recorded in `rer-upstream.json`; publisher checkouts use Git HEAD. An archive without provenance or its own Git history reports a null source commit, and malformed upstream provenance refuses the build. The existing deployment identity `{sourceSha, fingerprint, versionId}` and deployment health comparison remain unchanged. Release identity alone does not prove healthy storage or provider readiness.
- **Original installation owner recovery:** a compatible Managed installation can recover only its unambiguous original installation owner, with current platform custody and a verified, installation-scoped platform assertion after recovery-passkey proof. A remembered platform session or email alone is insufficient. Independently controlled installations retain the native-password plus one-time installation-key route under the same first-owner restriction. Both routes require proving a replacement authenticator or passkey before any new session; a newly registered passkey must also prove possession. Completion replaces factors and recovery codes, revokes old sessions and outstanding sign-in/reset links, and retains memberships and roles. Ambiguous older owner anchors require separately authorized binding; lost native and platform proof has no automatic bypass.
- **Shared-account recovery:** a fresh native password or emailed sign-in proof starts a request, then one current, recently factor-confirmed owner of every affected workspace must consent. Installation custody and platform roles cannot supply that consent; the installation first owner and platform administrators cannot use this generic route. Requests expire within 15 minutes, authority changes invalidate stale requests and approvals, and limits and neutral refusals constrain the recovery doors. Recovery audit records contain IDs and fixed reasons, never credentials or recovery secrets. Replacement-factor proof precedes admission here too.
- **Recovery backup and restore:** portable archives exclude live requests, approvals, nonces, pending factors and capabilities. Restore clears Managed custody acknowledgement and requires fresh recovery and custody binding; spent manual-key history and the durable revocation watermark remain. Keep that watermark on code rollback. Recovery completion and member erasure use the existing guarded authority boundaries.
- **Fresh hosted installs:** native setup, ordinary support and release identity on health are active after building this release. Managed owner recovery is active only on a compatible Managed install with configured and acknowledged platform custody and the verified platform assertion; installing SQL alone does not enable it. The independent manual route needs its private installation key, and shared-account recovery needs native proof and every affected workspace consent. Legacy import and adoption stay inert until a legacy package is imported through the approved flow; cleanup continues for registered packages. Updating starts no import, sends no mail and grants no historical-user access. Live platform/provider qualification, real-customer remote importer use and signed migration-before-Worker delivery remain separate.
- **Migrations:** one since v0.4.25: `330_identity_recovery.sql`, for 196 migration files in total. It adds recovery tables, indexes, credential/membership invalidation triggers and the initial authority row; it is additive and does not rewrite existing accounts, factors, memberships or spent-key history. On v0.4.25 or v0.4.24, apply this missing filename once even though 331 and 332 are already recorded. A v0.4.23 installation applies 328, 329, 330, 331 and 332 once in filename order, retaining earlier buyer steps and 332's conditional cleanup of an untouched empty inventory marker. Stop the old Worker and complete missing migrations BEFORE the new Worker serves HTTP or queue traffic. Migration 326 remains absent. The generated deployment declaration now includes 330; its resource, secret and native-setup declarations otherwise remain as on main.

Update from v0.4.25 without resetting; v0.4.24 and v0.4.23 are also upgrade baselines. Back up D1, R2, Durable Object state, private settings and installation encryption custody, then stop the old Worker. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.112. Retain native owners, permissions, support history, files, erasure fences and every applied migration identity. On v0.4.25 or v0.4.24, apply 330_identity_recovery.sql once even though 331 and 332 are already recorded. On v0.4.23, apply 328_legacy_workspace_adoption.sql, 329_legacy_package_custody.sql, 330_identity_recovery.sql, 331_legacy_cleanup_seeding.sql and 332_legacy_cleanup_inventory_lazy.sql once in that order. Finish every missing migration BEFORE the new Worker serves HTTP or queue traffic. Retain earlier published buyer steps, including 332's conditional cleanup; older installations first apply all other missing published migrations in filename order. There is no migration 326. Keep the durable recovery revocation watermark on rollback. Portable restores discard live recovery authority and require fresh Managed custody binding. Run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. Legacy v1 remains cleanup-only and incomplete cleanup remains pending. No reset, mail activation, recovery adoption, production import, cutover or production deployment is authorized by this preparation.

## 0.4.25 — 2026-11-13

- **Managed installation verification:** includes the generator-recorded portable contract anchor. A managed source copy with only its own two installation commits can now run the existing contract check without the publisher's Git history. Setup, build, verification and artifact creation keep their declared checks; this fixes the `contract_anchor_missing` failure after copying v0.4.24.
- **Unused legacy reservations and attachment custody:** the original installation owner can approve a different package fingerprint after an unused adoption reservation expires, is discarded or pauses with an error, provided no destination workspace was created and no erasure or deletion fence applies. Created provenance remains permanent, and the old fingerprint stays closed. Canonical attachment custody transfers with the unused reservation, including already cleaned coordinates; old cleanup jobs cannot delete a replacement package's live attachments or stop its import wakeups. A cleanup already deleting objects must finish its claim before that handoff.
- **Clearer imported history and results:** historical staff display as Former staff, while historical contact, AI and system authors retain their distinctions; none gains native membership or assignment authority. Move in shows the actual pause code and a matching explanation, distinguishes historical verification from current source availability, and labels historical memberships as granting no access. Reconciliation tables can be reached and scrolled with the keyboard, including on phones. Imported AI profiles remain disabled and imported workflows stay draft.
- **Tickets and mailbox setup:** a ticket starting with an internal note can be created before a mailbox is connected, without sending email. Email-first tickets still require a connected mailbox. Email settings explain missing installation prerequisites and local-trial limits, with hosted Google, Microsoft, IMAP/SMTP and forwarding instructions. A local trial sends and receives no email; use website chat to try conversations. Connecting a mailbox does not configure sign-in or invitation mail. Live mailbox/provider qualification remains separate.
- **Fresh hosted installs:** native setup, ordinary support and the ticket/mailbox guidance above are active. The importer runner and adoption remain inert until a legacy package is imported through the approved flow; cleanup continues for already registered packages. Updating alone starts no import, sends no mail and grants no historical-user access. The corrected mail declaration and rer 0.2.112 are retained. Real-customer remote importer use, signed migration-before-Worker delivery and live-provider qualification remain separate; this preparation authorizes no production import or cutover.
- **Migrations:** no migrations since v0.4.24. The inventory remains 195 files, byte-identical to v0.4.24, so its applied migration ledger stays unchanged. A v0.4.23 installation applies 328, 329, 331 and 332 once in filename order BEFORE the new Worker serves HTTP or queue traffic; v0.4.22 first applies 327, retaining the published buyer steps. There is no migration 326 or 330.

Update from v0.4.24 without resetting; v0.4.23 and v0.4.22 are also upgrade baselines. Back up D1, R2, Durable Object state and private settings first. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.112. Retain native owners, permissions, support history, files, erasure fences and every applied migration identity. A v0.4.24 installation applies no migration. Stop the old Worker before applying any missing migrations on older installations: v0.4.23 applies 328_legacy_workspace_adoption.sql, 329_legacy_package_custody.sql, 331_legacy_cleanup_seeding.sql and 332_legacy_cleanup_inventory_lazy.sql once in that order BEFORE the new Worker serves HTTP or queue traffic; v0.4.22 first applies 327_legacy_import_worker.sql. Retain those releases' published buyer steps, including 332's conditional cleanup of only an untouched empty inventory marker. Earlier installations first apply every other missing published migration in filename order. There is no migration 326 or 330 in this release. Run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. V1 source stays cleanup-only and must never be relabeled v2; incomplete cleanup remains pending. No reset, mail activation, recovery adoption, production import, cutover or production deployment is part of this preparation.

## 0.4.24 — 2026-11-13

- **Delta import lease lapses:** every lease-guarded batch now reports a lost workspace lease, including run initialization, replay bookkeeping and completion. A lapse stops the import; already committed progress stays journaled and replay can complete without duplicating it. Unrelated batch failures retain their original error. This fixes the slow-tier legacy-export failure that prevented v0.4.23 from being pinned by the platform.
- **First-owner legacy adoption:** Move in now uses importer v2 for new original HappyToHelp packages. The original native installation owner reviews the setup and source workspace IDs and explicitly approves the exact package fingerprint with a recent sign-in proof. Bounded preflight then creates the source ID as a separate historical workspace; the setup workspace, native accounts and Business link stay intact. Only the approving owner gains membership. Missing original-owner binding refuses adoption; an older installation cannot infer that authority from matching account details. Imported AI profiles remain disabled and system workflows stay draft. Historical source people, matching email addresses and old roles grant no sign-in, membership or assignment authority. An existing destination without this package's adoption provenance conflicts. Upload alone starts no import; Stop and Resume retain committed history.
- **Private source custody and erasure:** v2 registers source originals and scratch privately with bounded retention: upload, paused, stopped and completed-source windows are at most 24 hours, with progress bounded by seven days from first admission. Polling does not extend retention. Contact erasure or workspace deletion fences the whole package across its setup, source and destination scopes, including before start; cleanup continues without the importing session or an active workspace. Failed cleanup remains pending, closure of the same fingerprint is terminal, and erasure blocks fresh packages in that scope. Canonical history for other contacts remains. Results distinguish historical verification from current source availability; source originals confer no download entitlement.
- **Historical readers and old synthetic packages:** imported note buckets, assignment attribution and macro creator snapshots display as history; historical people stay out of native member and assignment lists. Existing v1 artifacts remain synthetic and cannot become v2 adoption by updating the Worker. Bounded old-prefix discovery and cleanup seeding register coordinates before purging source and scratch; native erasure stays pending until discovery, seeding and purge finish. The original installation owner can explicitly close a known v1 package through the protected cleanup API. Missing or unreadable inventory is pending cleanup. New native setup records a private counts-only installation baseline; an older installation keeps an unavailable baseline rather than inventing one. Installation-wide diagnostics remain restricted to the original owner.
- **Fresh hosted installs and retained delivery:** native setup and ordinary support remain active. The importer runner and adoption are inert until a legacy package is imported through the approved flow; installing these tables starts no import, sends no mail and grants no historical user access. This release retains v0.4.23's corrected mail declaration and rer 0.2.112, including native off / own / rer mail choices and explicit MAIL_PROVIDER=none/disabled taking precedence. It does not newly introduce those mail changes. Real customer remote importer use still requires separate combined ordering, restart and browser qualification plus signed migration-before-Worker delivery. Hosted live-provider qualification and importer follow-up refinements remain separate; this release does not authorize a production import or cutover.
- **Migrations:** four since v0.4.23, applied once in filename order BEFORE the new Worker serves HTTP or queue traffic: `328_legacy_workspace_adoption.sql`, `329_legacy_package_custody.sql`, `331_legacy_cleanup_seeding.sql`, then `332_legacy_cleanup_inventory_lazy.sql`. Stop the old Worker and back up D1, R2, Durable Object state and private settings first. 328 adds adoption, mapping and actor-origin tables plus a nullable note bucket column; 329 adds private custody, key-ledger and scope-fence tables/indexes; 331 adds cleanup columns, seed/inventory/baseline tables and an index, and inserts an inventory marker. These are additive schema changes. 332 is a conditional data cleanup, not additive-only: it deletes just the unstarted empty inventory marker when no package custody or import run exists, preserving existing cursors and package/run inventory. No source history, account or permission is rewritten. There is no 330 file (reserved for platform recovery); 326 is also absent. The complete inventory is 195 migration files. Upgrade order is v0.4.23 -> v0.4.24; v0.4.22 first applies 327 and v0.4.21 first applies 324 and 325, retaining their published buyer steps.

Update from v0.4.23 without resetting; v0.4.22 and v0.4.21 are also upgrade baselines. Back up D1, R2, Durable Object state and private settings, then stop the old Worker. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.112. Retain native owners, permissions, support history, files, erasure fences and every applied migration identity. Apply 328_legacy_workspace_adoption.sql, 329_legacy_package_custody.sql, 331_legacy_cleanup_seeding.sql and 332_legacy_cleanup_inventory_lazy.sql once in that order BEFORE the new Worker serves HTTP or queue traffic. A v0.4.22 installation first applies 327_legacy_import_worker.sql; a v0.4.21 installation first applies 324_scheduler_outbox_reads.sql, then 325_knowledge_documents_version_url.sql, then 327, with their published buyer steps. Earlier installations first apply every other missing published migration in filename order. There is no migration 326 or 330 in this release. Run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. V1 source is cleanup-only and must never be relabeled v2; missing or incomplete cleanup remains pending. No reset, mail activation, recovery adoption, production import, cutover or production deployment is part of this preparation.

## 0.4.23 — 2026-11-12

- **Mail choices and deployment declaration:** installation setup now offers email off, your own provider, or Run Edit Run managed email (`MAIL_MODE=off`, `own`, or `rer`). The release carries the corrected mail declaration: the credential names are `EMAIL_API_KEY`, `EMAIL_FROM`, `MAILGUN_SENDING_KEY` and `MAILGUN_WEBHOOK_SIGNING_KEY`; `MAIL_MODE` is public configuration, as are the provider, key-selector, Mailgun domain and region. Native setup now includes Mailgun, using its domain sending key; receiving needs its separate webhook signing key. An explicit `MAIL_PROVIDER=none` or `disabled` wins over a saved `MAIL_MODE=own`. Mail off withholds sending and webhook credentials, stops connected-mailbox sends and refuses Mailgun forwards; move any live forwarding route before switching off. Saving a key or changing a workspace sender does not enable mail. These native choices are active; managed App settings adoption and live hosted Mailgun deployment/delivery qualification remain separate.
- **rer 0.2.112:** updates the pinned installer from 0.2.110 and uses its deployment-policy hook to validate the selected mail configuration before mail-secret updates or rotations reach provider work. Cleanup and unrelated secret changes remain possible. Offline deployment previews list proposed public and secret binding names without reading existing remote bindings. No new recovery flow is adopted in this release.
- **Legacy packages and bounded import:** Move in now accepts a chunked original HappyToHelp export folder, uploads immutable files privately, and runs an explicitly approved, resumable background import with Stop, Resume and reconciliation results. Upload alone imports no history and starts no job. AI usage history is omitted by default. Intake and the runner are active, but source and destination workspace IDs must match: adoption into an arbitrary fresh workspace and ID remapping are not implemented. Real customer remote use remains unqualified because staged-package retention and contact-erasure coverage are incomplete. Work exceeding an indivisible slice limit pauses; stopping preserves already committed history. Imported credentials, pending operations and financial custody keep their existing revoked, held or inert treatment.
- **Knowledge planning and pending index work:** the background legacy importer now plans copied-text references without writing during planning, then commits references with the admitted imported rows. A pending knowledge index drains one source per continuation while keeping the import cursor, rather than blocking the same slice repeatedly. Imported message and private-note content stays literal; other eligible copied fields match destination knowledge only. This processing is active in the Worker importer; the command-line importer keeps its existing indexing path, and this adds no general backlog drain to ordinary native writes.
- **Import diagnostics:** authorized owners and admins can read bounded Zendesk ticket/article census pages showing imported-to-native links, missing native records, duplicate mappings and linked message counts. Separate restricted mail diagnostics return counts and categories for a fixed set of synthetic acceptance scenarios. These APIs are active, read-only and permission-controlled; they expose no transcript or article content, request no provider work and add no dashboard screen. The mail diagnostics do not establish live delivery.
- **Move in after sign-in:** the Business Move in link now continues through password sign-in and required two-factor verification to the original-service export section in the selected workspace. Without a selected workspace it opens Projects; choose or create a workspace and reopen the Business link. This active continuation grants no membership or import permission.
- **Migrations:** one since v0.4.22: `327_legacy_import_worker.sql`, applied once BEFORE the new Worker serves traffic. Upgrade order is v0.4.22 -> v0.4.23. It is additive: seven private run, part, context, message, media, identity and count tables plus their indexes; no existing rows, identities, permissions or work are rewritten. Applying it starts no import, sends no mail and queues no work. Back up first. A v0.4.21 installation first applies 324 and 325 with their published buyer steps, then 327; 326 remains reserved and has no file in this release. The complete migration inventory is 191 files.

Update from v0.4.22 without resetting. Back up D1, R2, Durable Object state and private settings first. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.112. Retain native owners, permissions, support history, files, erasure fences and every applied migration identity. Apply 327_legacy_import_worker.sql once BEFORE the new Worker serves traffic, in upgrade order v0.4.22 -> v0.4.23. A v0.4.21 installation applies 324_scheduler_outbox_reads.sql, then 325_knowledge_documents_version_url.sql, then 327, once each, retaining their published buyer steps; earlier installations first apply every other missing published migration in filename order. There is no migration 326 in this release. Run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. No reset, cutover or production deployment is part of this release. Fresh-workspace importer adoption, recovery adoption and live-provider qualification remain separate.

## 0.4.22 — 2026-11-11

- **Fixes — the every-minute scheduler, outbox delivery and message sends read only the work that is due:** on a large imported workspace with a growing outbox (every mail and chat message adds a row and none is ever removed), a backlog of workflow events waiting for a retry and tagged conversations, the scheduler's due-event pass and its refresh of rule and automation events, outbox delivery, a new conversation's live connection and each message's workflow and tag reads walked every outbox row, pending workflow event or tag link of the database: about 36,000 rows in a minute with nothing due, over a million once 20 events were due, and about 27,000 for each new chat's connection. They now search indexes of the undelivered outbox rows, the due and leased workflow events and each conversation's own tags, so this work reads about 15 rows in a minute with nothing due, under 50 for a message send and a handful for a new chat's connection, whatever the size of the outbox. The same events are claimed in the same order, the same messages are delivered in the same ticks, and every rule matches as before. One read is unchanged: the hourly pass of a time rule (such as closing solved tickets after four days) still reads the rule's whole status set, imported history included. The read of one conversation's pending workflow events and the bulk ticket workflow update read only the selected conversations' own events, in the same order as before, and the same rows are returned and updated.
- **Fixes — a re-crawled help site no longer makes conversations that cite its older pages walk the site:** deciding whether a cited page of an older crawl version is still current looks for a page of the published version at the same URL, and with no index holding that URL it read every page of the published version for each cited page whose URL is no longer published (about 2.6 million rows to open a conversation with 16 copied passages of 255 such pages on a large imported workspace). An index on a page's version and URL makes that lookup read only the pages at that URL. The decisions are unchanged. The same index would have made three lists that carry no explicit order come back in URL order instead of the order the pages were crawled: a dataset's pages list, which pages lexical search and the AI knowledge tool return among pages tied on score, and which 12 pages the customer-context catalog holds. They now state the crawl order (dataset, then the order its pages were stored) and read the same rows as before.
- **Fixes — opening a conversation no longer writes reference blocks:** until now every read of a conversation, thread or list also ran the copied-text check on the text it returned: it looked each passage of 12 or more words up in the knowledge index, refreshed that index when a help article had changed, and stored a reference block for each passage that matched a help article. On a large imported workspace that cost about 45 database statements and 27,000 rows read for one open, the stored blocks grew with reads alone, and the busy-database answer (503) showed up under load. A read now writes nothing and renders the references the stored text already holds, for each reader's current access, as before; the training-run artifact read and a live chat connection's replay of the messages it missed behave the same. Copied passages still become references when text is written (messages, notes, replies, saved replies, imports, pulls, mail), and the knowledge upgrade still does it for stored text. A Move in import step or a Zendesk pull step that lands articles now also brings the copied-text index current itself (up to 100 sources a step), which opening a conversation used to do as a side effect. What differs: text that was stored as plain words because it matched no help article when it was written, and matches one only now (an article published or edited later, for example a reply later turned into an article), is shown as stored to everyone who can read that conversation, instead of being replaced by "[Knowledge unavailable]" for a reader without access to that article; nothing stored changes. No migration.
- **Fixes — a conversation that holds references no longer reads every article of the workspace for each one, and a reference is found by its unique index:** when a teammate opens a conversation whose messages carry references (stored copies of help articles), the editor view looks up which articles each reference came from, and that lookup visited every article of the workspace (on a test workspace of 4,204 articles and 5,004 stored references, one open of a conversation with four references read about 36,000 rows). It now finds each article by its key (the same open reads about 2,400 rows; the lookup alone fell from 8,481 rows to 74). The lookup that stores a reference when text is written (messages, notes, replies, imports, answers) found its stored block by walking every block of the workspace and rescanning the request for each one; it now searches the unique workspace-and-fingerprint index once per block (35,312 rows read for six references among 5,004 blocks, now 14; a customer message that copies a help article reads about 3,800 rows instead of about 13,800). The rows returned, their order and every access check are unchanged, and a test runs the old and the new statements against the same data to prove it. What is not in this release: the conversation's attachment read still scans the attachment table, because no index covers the message it names; that needs a migration and waits for the next release. No migration.
- **rer 0.2.110 — the roster corner for a teammate erased by an older release is closed where HappyToHelp holds their hashed form, the managed-copy build issue REPORTS-001 is fixed, and the local key page changed:** the team adapter now names the older-release form of a roster address (`erased:` plus the SHA-256 of the lower-cased address, which v0.4.14 through v0.4.19 renamed an erased teammate's roster row to, and which v0.4.19 also stored as an inactive fence row at invite 0 for a teammate who was never on the roster), so a Business revision that lists a teammate erased by one of those releases by real address without a member id applies as retired (no fresh account, no invitation, no roster row) instead of the re-creation that the v0.4.20 and v0.4.21 notes describe as a known limit. What this does not cover: (1) a teammate erased before v0.4.14, which includes every teammate erased on production's v0.4.13 line, left no hashed form (the roster table first shipped in v0.4.14), so nothing recognises them from their address and a Business that lists them by address without a member id still creates a fresh account and an invitation; a Business that sends member ids fences them; (2) a teammate who was never on the roster and was erased by v0.4.19 is fenced only at invite 0, so a Business listing at invite 1 or higher admits them as a new person, as a larger invite number always does; (3) a person is recognised only under the address v0.4.19 stored for their roster row. The pin also fixes the managed-copy build (`rer check` no longer fails a managed copy of a published release for `.github/workflows` contract evidence it does not carry, REPORTS-001 on `.github/workflows/installer-journeys.yml`; proven on a synthetic managed copy with the platform's `rer-upstream.json`, not through a real platform build, and an install of an untagged commit keeps the check). The local key page (`/__dev/key`) now names the exact `rer dev` command to run, and the wording about the `/run` PATH changed; one known limit of that page: it tells a local owner who invited a teammate to run `rer dev --as <email>`, which HappyToHelp does not accept, because its local personas are the owner and signed-out only. Pins rer 0.2.110 and its Base copy. No migration.
- **Known limit — recovering an account that belongs to more than one workspace (still true in this release):** since v0.4.21 an owner changes a teammate's password or two-factor sign-in only where that workspace holds the account's sole membership. With outbound mail off (`MAIL_PROVIDER=none`), `/forgot-password` answers `503` for every account and sends nothing, so such an account cannot ask for a reset link by email, and the owner of either of its workspaces is refused with `409`; the deployer's hosted sign-in selects only an owner or an admin, so it does not help an operator-role teammate. An operator-role teammate in more than one workspace who has lost every second factor and recovery code has the same dead end with mail on or off, because `/forgot-password` changes only the password and an owner's two-factor reset is refused with `409` for such an account. The way out uses ordinary doors and keeps all support history (the removal drops the teammate's conversation follows and custom roles in that workspace, which its owner sets again): an owner of one of the account's workspaces removes it there (`DELETE /api/management/projects/<workspace id>/agents/<user id>`), the owner of the other workspace then issues the password-reset link or resets the two-factor sign-in, and the first workspace invites the teammate again. This release does not change the rule.
- **Correction to the v0.4.20 note on `rer deploy` and the mail secrets:** the v0.4.20 note said an offline `rer deploy --dry-run` lists the seven bound mail secret names and says the bound secrets were not read. That is what the dry-run prints with outbound mail off (`MAIL_PROVIDER=none`). Without any mail input (a new installation with `OWNER_EMAIL` only) it prints instead the production sign-in mail inputs a real deploy needs (`MAIL_PROVIDER`, `MAIL_FROM`, `EMAIL_API_KEY`) and still completes offline. Both shapes were run against this release's pinned rer 0.2.110: with `OWNER_EMAIL` only it printed that production sign-in mail line, and with `MAIL_PROVIDER=none` it printed "Outbound email is off (MAIL_PROVIDER=none) … The bound secrets were not read: if one of EMAIL_PROVIDER, EMAIL_FROM, EMAIL_API_KEY_NAME, MAILGUN_DOMAIN, MAILGUN_REGION, MAILGUN_SENDING_KEY, MAILGUN_WEBHOOK_SIGNING_KEY is bound on the Worker, outbound email is configured by it" (the seven names); both completed offline with exit 0, and neither needed Cloudflare credentials, although the README's deploy section still says the dry-run refuses without them.
- **Documentation — owner resets and the sole-workspace rule:** `OPERATIONS.md`, `docs/UI-PARITY.md` and `docs/account-security.md` now say what v0.4.21 enforces and left out: an owner's password-reset link and two-factor reset for a teammate work only while that owner's workspace holds the account's sole membership and the account does not administer the installation, otherwise the owner gets `409` until an owner of the other workspace removes the account there; with `MAIL_PROVIDER=none` `/forgot-password` answers `503` for such an account; hosted sign-in by the deployer works only for an owner or an admin. A regression test now covers the `409` and the reset that succeeds once the other workspace's owner removes the membership.
- **Migrations:** two since v0.4.21, applied once each, in this order, BEFORE the new Worker serves traffic: `324_scheduler_outbox_reads.sql`, then `325_knowledge_documents_version_url.sql`. Upgrade order is v0.4.21 -> v0.4.22: a v0.4.21 installation applies exactly these two (a v0.4.20 installation too, since v0.4.21 added none), and earlier installations first apply every missing published migration. Both are additive and index-only, with no row changes and nothing read, sent or queued: 324 creates seven indexes on conversation tags, the conversation outbox and workflow events (each builds in under a second on a large imported workspace), and 325 creates one index on `knowledge_documents (version_id, url)`. What an upgrading install should expect from 325: in the knowledge-index round, applying it to a real D1 database holding 3,154 documents read 7,721 rows, wrote 3,806 and took 109 ms; a far larger knowledge table (an installation that keeps many large crawl versions) was not measured, and the build cost grows with the number of documents, so back up D1 first and apply it before the Worker. After it, each crawled document writes one more row (6 written rows instead of 5 per document, 2,000 documents in 143 ms instead of 132 ms), and reads are unchanged.

Update from v0.4.21 without resetting. Back up D1, R2, Durable Object state and private settings first. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.110. Retain native owners, permissions, support history, files, erasure fences and every applied migration identity. v0.4.22 adds two migrations, so upgrade in order from v0.4.21 to v0.4.22: a v0.4.21 installation applies exactly 324_scheduler_outbox_reads.sql, then 325_knowledge_documents_version_url.sql, once each, BEFORE the new Worker serves traffic. Earlier installations apply every missing published migration once, in filename order, BEFORE the new Worker serves traffic (a v0.4.20 installation applies exactly 324, then 325; a v0.4.19 or v0.4.18 installation applies exactly 322_contact_address_lookup.sql, 323_business_retired.sql, 324, then 325; v0.4.17 also needs 321_legacy_import_files.sql, then `node scripts/legacy-import/upgrade.mjs --project <legacy project id>` once per workspace imported from legacy, as the v0.4.18 notes describe; v0.4.16 also needs 320_legacy_import_work_repair.sql); retain each migration's buyer steps. Run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. No reset, cutover or production deployment is part of this release. Live-provider qualification and owner cutover remain separate.

## 0.4.21 — 2026-11-11

- **Access hardening — an owner changes a teammate's sign-in only where that workspace is the account's only one:** a teammate's password, second factors and recovery codes belong to the account, not to one workspace, but before this release an owner of any workspace the account belonged to could issue it a password-reset link or reset its two-factor sign-in, which changed how the account signs in for its other workspaces too. Now: (1) an owner's password-reset link for a teammate is issued only while that workspace holds the account's sole membership and the account does not administer the installation, otherwise it is refused with `409`, and the link names that workspace; (2) accepting such a link checks the same rule again in the write itself, so a link whose account has since joined another workspace is refused (`409`, "This reset link no longer applies") and spends nothing; (3) an owner's two-factor reset for a teammate (their factors and recovery codes removed, their sessions ended) is refused with `409` for an account that also belongs to another workspace or administers the installation, and its three deletions carry the same condition; (4) the reset link an account holder requests by email (`forgot-password`) now belongs to the account and names no workspace, so it is not tied to this rule. An account that also belongs to another workspace changes its own sign-in. Invitation links are unchanged: the shared token check that invitation acceptance uses carries the reset rule for reset links only. An unused reset link issued by v0.4.20 or earlier for an account that belongs to more than one workspace, or administers the installation, is refused after the upgrade: request a new one by email. No migration and no data step: deploy the new Worker.
- **Known limit — the roster corner for teammates erased by v0.4.19 or earlier is wider than the v0.4.20 notes said:** a Business that keeps listing an erased teammate by real address without a member id gets the same re-creation one revision later, and the first such revision keeps their name and address in the stored Business settings; the code fix is a Base round (gr-base-roster-corner-1). A Business that sends member ids is fenced.
- **Migrations:** No migrations since v0.4.20. v0.4.21 adds no migration file, so a v0.4.20 installation's migration ledger stays unchanged.

Update from v0.4.20 without resetting. Back up D1, R2, Durable Object state and private settings first. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.107. Retain native owners, permissions, support history, files, erasure fences and every applied migration identity. v0.4.21 adds no migration, so a v0.4.20 installation applies nothing before the new Worker serves traffic. Earlier installations apply every missing published migration once, in filename order, BEFORE the new Worker serves traffic (a v0.4.19 or v0.4.18 installation applies exactly 322_contact_address_lookup.sql, then 323_business_retired.sql; v0.4.17 also needs 321_legacy_import_files.sql, then `node scripts/legacy-import/upgrade.mjs --project <legacy project id>` once per workspace imported from legacy, as the v0.4.18 notes describe; v0.4.16 also needs 320_legacy_import_work_repair.sql); retain each migration's buyer steps. Run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. No reset, cutover or production deployment is part of this release. Live-provider qualification and owner cutover remain separate.

## 0.4.20 — 2026-11-11

- **Inbound mail contact lookups at scale:** an inbound mail's contact lookups by address (the blocked-sender check, the sender's and each Cc's contact, the new-contact guard, and a reply's sender through a reply address or from a preferred notification address) search an index of the address instead of walking every contact of a large imported workspace, and a member reply's send issues each recipient's reply address by reading the conversation's own contact and participants by key. An ordinary inbound mail on a workspace of about 160,000 contacts reads about 1,400 rows instead of about 490,000, and the send of a reply about 180 instead of about 320,000. Every lookup matches exactly the contacts it matched before. Apply `322_contact_address_lookup.sql` after 321.
- **Fixes — conversations whose text repeats help-site passages no longer overload D1:** in a large imported workspace whose crawled help site shares boilerplate across hundreds of pages, a conversation open, thread read, inbox list or search, inbound mail or member reply whose text repeats such passages evaluated the knowledge reference policy once per (passage, reader, page) occurrence, and looked up each page's current version by walking the whole published version: over a million D1 rows per evaluation, several evaluations per open, and `503` once opens came in a row. The policy now decides each passage for each reader with one search that stops at the first page that decides it, and a page of the published version is its own current page, so a 16-passage open reads over a hundred times fewer rows. What each reader is shown, and what admission and outbound mail allow, is unchanged. One limit remains: on a very large imported desk whose older crawl version's documents no longer have their URLs, one evaluation can still read many rows until the planned index for older crawl versions exists, and this release does not remove that. Our recommendation to operators: keep mail off on a host with imported help documents until further notice.
- **Fixes — the help-article `500` reached back to v0.4.15:** the knowledge reference policy code that real D1 refuses was byte-identical in v0.4.15, v0.4.16 and v0.4.17 and unchanged in v0.4.18, so an installation of any of them with published help articles answered `500` when a member opened, or searched the inbox for, a conversation whose text overlaps an article, and on inbound mail that quotes one. v0.4.19 fixed it and this release keeps that fix; the v0.4.19 notes named only v0.4.17 and v0.4.18.
- **Erasing a teammate retires them from the Business roster:** erasing a teammate account now also removes them from the roster their Business signed: their team row and their entry in the stored Business settings document are removed in the same transaction as the erasure, their policy references in local agent policy are retired the same way, and only a value-free tombstone (digests of the roster address and Business member id with the invite number they had) is kept. The Business's next signed revision that still lists an erased teammate applies as retired: every other value and teammate applies, and the erased person gets no account, no invitation and no row until the Business sends a larger invite number. Before, a signed revision listing an erased teammate was refused with `member_erased` and the person's hash-named roster row and renamed document entry stayed. A teammate erased by an earlier release leaves the roster at the Business's next revision, listed or not. Adopts rer 0.2.107 and its Base copy. One corner remains, in Base's `retireGone` handling: a teammate erased by v0.4.19 or an earlier release and left unlisted by the Business, then listed by a later revision at the same invite number with their real address and no member id, can get a fresh account and an invitation where the earlier release refused with `member_erased`; a Business that sends member ids is fully fenced, and Base tracks this as a follow-up.
- **Fixes — `rer deploy` names the mail secrets:** the deployment declaration now lists the seven outbound-mail secret names (`EMAIL_PROVIDER`, `EMAIL_FROM`, `EMAIL_API_KEY_NAME`, `MAILGUN_DOMAIN`, `MAILGUN_REGION`, `MAILGUN_SENDING_KEY`, `MAILGUN_WEBHOOK_SIGNING_KEY`), so `rer deploy` prints one line naming the mail secrets bound on the Worker instead of the false "Outbound email is off"; an offline `rer deploy --dry-run` lists the seven names and says the bound secrets were not read. No behaviour change for mail itself.
- **Migrations:** `322_contact_address_lookup.sql`, `323_business_retired.sql`. Apply once, in this order, after `321_legacy_import_files.sql` and BEFORE the new Worker serves traffic. `322_contact_address_lookup.sql` is additive and creates two indexes on contacts. `323_business_retired.sql` is additive and creates one empty table, `bs_retired`; without it, erasing a teammate refuses with `business_roster_missing_table:bs_retired`.

Update from v0.4.19 without resetting. Back up D1, R2, Durable Object state and private settings first. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.107. Retain native owners, permissions, support history, files, erasure fences and every applied migration identity. Apply the missing migrations once, in filename order, BEFORE the new Worker serves traffic: 322_contact_address_lookup.sql, then 323_business_retired.sql (a v0.4.19 or v0.4.18 installation applies exactly those two; v0.4.18 has migrations through 321). Earlier installations apply every missing published migration in filename order first (v0.4.17 needs 321_legacy_import_files.sql, then `node scripts/legacy-import/upgrade.mjs --project <legacy project id>` once per workspace imported from legacy, as the v0.4.18 notes describe; v0.4.16 also needs 320_legacy_import_work_repair.sql); retain each migration's buyer steps. Run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. No reset, cutover or production deployment is part of this release. Live-provider qualification and owner cutover remain separate.

## 0.4.19 — 2026-11-11

- **Fixes — help articles no longer make conversations answer 500:** on v0.4.17 and v0.4.18, an installation with published help articles answered `500` when a member opened, or searched the inbox for, a conversation whose text overlaps an article, and on inbound mail that quotes one (the message was refused and no message was stored); a reply that quotes an article could not be saved either. Real D1 refuses the knowledge reference policy statement because, with every CTE reference expanded in place, it reaches about 100 FROM items. This release compiles the policy as one pipeline in which each relation is read once, with the same decisions: a copy needs one visible occurrence per reader, any other block its full source set, an author sees its own copy, no readers means nothing visible, and a statement that cannot be evaluated fails. Opening a restricted-article conversation now reads only the request's own readers and documents instead of every contact of the workspace (about 324,000 rows in a large imported workspace). Recording a generation's sources admits the blocks first, then records each source only while it stays visible, in two statements each within D1's limits. No data step is needed: deploy the new Worker. No migration.
- **Migrations:** No migrations since v0.4.18. v0.4.19 adds no migration file, so a v0.4.18 installation's migration ledger stays unchanged.

Update from v0.4.18 without resetting. Back up D1, R2, Durable Object state and private settings first. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.105. Retain native owners, permissions, support history, files, erasure fences and every applied migration identity. v0.4.19 adds no migration, so a v0.4.18 installation applies nothing before the new Worker serves traffic. Earlier installations apply every missing published migration once, in filename order, BEFORE the new Worker serves traffic (v0.4.17 needs 321_legacy_import_files.sql, then `node scripts/legacy-import/upgrade.mjs --project <legacy project id>` once per workspace imported from legacy, as the v0.4.18 notes describe; v0.4.16 also needs 320_legacy_import_work_repair.sql); retain each migration's buyer steps. Run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. No reset, cutover or production deployment is part of this release. Live-provider qualification and owner cutover remain separate.

## 0.4.18 — 2026-11-11

- **Legacy media and widget fidelity:** a legacy import now rewrites legacy storage URLs in imported message text, article bodies, the workspace logo, the widget background and teammate and assistant avatars to native URLs that serve the same bytes under native access rules: a conversation's file through its conversation, a logo, avatar or background to anyone (so the widget shows it on the customer's site), an article image to whoever may read an article that holds it. A URL whose file the package does not carry is left as written and counted (`mediaUrls` in the summary). The imported widget keeps legacy's look and behaviour: legacy's default colours under the saved overrides (the dashboard colour no longer recolours the launcher or send button), the schedule's days as numbers the dashboard reads and saves, no presence-based away, and the workspace shown as the team to an unassigned visitor; legacy keys the native widget does not read are listed (`widgetNotReproduced`). Apply `321_legacy_import_files.sql` after 320, then run `node scripts/legacy-import/upgrade.mjs --project <id>` once per workspace imported before this change. Documented in docs/LEGACY-EXPORT.md.
- **Fixes — Cloudflare Email Sending account binding:** the deploy declaration (`deploy.json`, and `management/integration/managed-deploy.json` generated from it) now binds `EMAIL_ACCOUNT_ID`, the name the Worker reads, as an optional secret beside `MAIL_ACCOUNT_ID`, so a normal deploy can enable Cloudflare Email Sending. Before, a deploy sent only `MAIL_ACCOUNT_ID` and never delivered `EMAIL_ACCOUNT_ID` to the Worker: an installation of v0.4.12 to v0.4.17 that set `EMAIL_PROVIDER=cloudflare` got outbound mail unavailable, so sign-in links could not be sent. The binding is optional, so installations on Resend or SendGrid, or without mail, are unaffected. `scripts/delivery/secret-declarations.mjs`, run by `verify:build`, now also fails when an `EMAIL_*` name the Worker reads is not bound in the declaration. Existing installations keep their bindings; set `EMAIL_ACCOUNT_ID` privately and redeploy to enable Cloudflare mail. No migration.
- **Fixes — setup and email-link sign-in during a knowledge upgrade:** an upgraded installation with imported history no longer answers `503` on `/api/identity/setup`, `/api/identity/setup-status`, `/api/identity/auth-options`, `/api/identity/sign-in-options`, `POST /api/identity/magic-link` and `POST /api/identity/magic-link/consume` while a workspace's knowledge conversion is unfinished (days on an installation with millions of imported rows). Those routes read no knowledge data, so password-less imported owners can request and use an emailed sign-in link at once, as password login and an existing session already could. The fence is otherwise unchanged: public knowledge pages and every other anonymous `/api/*` route (the customer widget, the portal, the public articles API) still answer `503` until every workspace's conversion finishes, and so do `forgot-password`, `link-status`, `accept-token`, `register` and `verify-email`. Member sessions are unaffected. No migration.
- **Migrations:** `321_legacy_import_files.sql`. Apply once after `320_legacy_import_work_repair.sql` and before serving the updated Worker; it is additive and creates one empty table.

Update from v0.4.17 without resetting. Back up D1, R2, Durable Object state and private settings first. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.105. Retain native owners, permissions, support history, files, erasure fences and every applied migration identity. Apply the missing migrations once, in filename order, BEFORE the new Worker serves traffic: 321_legacy_import_files.sql. Earlier installations, including v0.4.16, also apply every intervening missing published migration in order (v0.4.16 also needs 320_legacy_import_work_repair.sql); retain each migration's buyer steps. After migration 321, run `node scripts/legacy-import/upgrade.mjs --project <legacy project id>` once per workspace imported from legacy, as the migration's buyer steps in RELEASE.json describe. To enable Cloudflare Email Sending, set `EMAIL_ACCOUNT_ID` privately and redeploy. Run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. No reset, cutover or production deployment is part of this release. Live-provider qualification and owner cutover remain separate.

## 0.4.17 — 2026-11-10

- **Notification recipients and bulk reads at scale:** notification recipients are read by contact id through two seekable arms, for the conversation contact and its participants, instead of walking every contact in a large imported workspace. Bulk preparation and version refresh also seek conversations by id. Recipient columns, aliases, workspace checks and results are unchanged. No migration.
- **Fixes — Mailgun webhook signing key declaration:** the packaging recipe and the emitted deployment spec now declare `MAILGUN_WEBHOOK_SIGNING_KEY` as an optional secret, as `scripts/deployment/environment.mjs` already did, so the platform's release check no longer reports a secret-name mismatch. Installs without Mailgun are unaffected, and the build and `verify:build` now fail when packaging omits any runtime secret name. No migration.
- **Legacy import fidelity:** a full legacy import no longer leaves trigger-written rows in the integration-event and workflow journals (so `check.mjs work` counts, now including `workflow_events`, stay unchanged) and leaves each imported workspace's default "Close solved tickets after 4 days" rule a draft instead of published (`--publish-default-rules` keeps it published); legacy messages with no author import as role `system` instead of an operator reply, with `message_authorship` written where the kind is known; and imported conversations open read for the workspace's members (`--leave-unread` keeps them unread). Documented in docs/LEGACY-EXPORT.md.
- **Sign out under load:** `/auth/*` (sign out, bootstrap, owner claim) is reserved from the public site, so a busy database no longer makes a sign out wait on, or fail at, the Help Center alias lookup before the application answers it. A Help Center alias can no longer be named `auth`.
- **Erasure follow-ups:** an erased person's files no longer outlive a stalled legacy import (an import whose lease lapsed keeps no file it uploaded, and an erased contact's leftover files are removed on the next run); a full legacy package import respects erasures as a delta does and imports nothing of an erased contact; an import keeps another customer's shared file in every order; an erasure request that waited for a running erasure of the same contact answers the completed record, while any other repeat erases what arrived since; and a contact whose erasure failed shows it as pending on its page, with the erase action to complete it. This change adds no migration.
- **Legacy import repair:** an installation whose full legacy import ran before the fidelity round keeps the trigger-written rows that import left (`native_integration_events` `contact.created`, `conversation.status_changed` and `article.published`, and `workflow_events`, which `check.mjs work` counts). Migration 320 removes exactly those: it reads the import's own journal (`legacy_import_rows`, `legacy_import_runs`) for the contacts, conversations and articles a full import wrote and deletes only the events of those entities stamped inside that import's run window, plus the waiting-visitor rows only the import's own visitor authorship derived (the delete re-derives the inbox entry's flags). Whatever a member or customer did afterwards, an event an integration intent already names, a delta sweep's rows and any package with an unfinished run stay. It touches no workflow rule: the default "Close solved tickets after 4 days" rule stays as the workspace has it, and the scheduler never acts on imported conversations either way. Idempotent; an installation that never imported is untouched. See docs/LEGACY-EXPORT.md.
- **Migrations:** `320_legacy_import_work_repair.sql`. Apply once after `319_inbox_filter_shapes.sql` and before serving the updated Worker; it only deletes the import's trigger-written event rows and leaves no table behind.

Update from v0.4.16 without resetting. Back up D1, R2, Durable Object state and private settings first. Use Node 22.20.0, pnpm 10.12.4 and pinned rer 0.2.105. Retain native owners, permissions, support history, files, erasure fences and every applied migration identity. Apply the missing migrations once, in filename order, BEFORE the new Worker serves traffic: 320_legacy_import_work_repair.sql. Earlier installations, including v0.4.13, also apply every intervening missing published migration in order; retain each migration's buyer steps. Run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. No reset, cutover or production deployment is part of this release. Live-provider qualification and owner cutover remain separate.

## 0.4.16 — 2026-11-10

v0.4.14 and v0.4.15 were prepared and tagged but not published. Their changes ship in v0.4.16, which supersedes both tags. The last published release and upgrade baseline remains v0.4.13.

- **Archive round trip:** `rer export` no longer carries the inbox's derived entries, tallies, unread and waiting rows and their facets and counts (migrations 313, 314, 319), the contacts' tally or the Cutover sets (318). Import already rebuilt all of them from the restored rows; carrying them made a restored installation's export differ from its source, because tallies and entries order by write history. No migration. Archives are made from published releases (v0.4.13 and earlier) or from this change on; an archive exported by an unreleased main build between migration 313 and this change carries those tables and is not a supported source.

- **Legacy Business approvals:** apply `317_agent_door_legacy_principals.sql` after 316 and before the updated Worker. It tags only pending MCP principals with saved Business consent and no source. With pinned rer 0.2.105, held tool executions for Business-sponsored approvals saved before rer 0.2.96 also refuse with `sponsor_unavailable` after the Business stops or its stop state is unreadable, even when the saved principal has no source tag. Reading held approvals and resolving sponsor references are not covered by this execution stop guard. Audits, other saved fields and other rows are preserved; migration 317 remains idempotent. Back up D1 first.

- **Business relay privacy:** pinned `@runeditrun/rer` 0.2.105. Business tokens, references, held calls and signed relay pulls require durable running state; stopped or missing state refuses access. Apply `316_agent_door_relay_privacy.sql` once after `315_erasure_leases.sql` and before serving the updated Worker. It replaces relay triggers, removes only provable cross-Business memberships and preserves audits. Native owner access remains available after stopping.
- **Overload recovery:** a dashboard read that fails at the transport level waits as busy and recovers, a dashboard document cut mid-stream recovers by itself, busy public pages are HTML pages, a native form post refused by an overload keeps its input (same-origin posts only), and a read's side effects happen once. No migration.

- **Contacts, companies and Cutover at scale:** the contacts page, its pickers and the contacts API page by the boundary contact and read per page, not per workspace, including a broad search wherever its matches fall in the order; the company page reads in proportion to the company; the Cutover counts read derived tallies. While D1 is busy, these pages say so and read again by themselves instead of showing an error.

- **Move in:** connect Zendesk over OAuth, review delta sweeps and import supplied or fetched attachment bytes into private storage. The apply replay measured 4.74x fewer round trips (130,525 to 27,533); bounded-capacity qualification uses synthetic data, not a live-customer import guarantee.
- **AI and widget:** each workspace selects auto, draft (prepare replies for a teammate) or off; the follow-ups preserve concurrent settings saves, human Send and answers when the assistant cannot reply. Widget sessions stay with their visitor and support an explicit identity switch and `h2h('shutdown')`.
- **Mail and cutover:** optional Mailgun inbound routing and SES S3 intake, a private initial note on a new email ticket, and Settings > Cutover for an owner or admin to record readiness. This release performs no cutover or production deployment.
- **Search and erasure:** indexed contact and message search avoids whole-inbox scans; overloaded D1 returns 503. Person and teammate erasure covers retained legacy journal copies, reader receipts, delegation/note files and search terms. Retired agent-door references join the declared erasure inventory.
- **Knowledge and earlier accepted work:** imported-only help stays noindex until a member publishes. Includes knowledge entitlement, publication history and restore rescan boundaries; procedures and attribution reviews; follow-up obligations; support-channel consent, voice and mobile notices; the shared agent door/relay and personal Slack/Teams notices. Existing partial and live-provider qualification boundaries remain.
- **Inbox view shapes at scale (K17d):** every view shape the Zendesk view import writes (subject contains, custom field, tag any, all or none of up to four, created or updated before or after a moment, a group-scoped teammate's tag views, alone or with status, assignee, priority, channel and group), the counts, the bootstrap and mark-as-read give the same answers and read far fewer D1 rows on a large imported workspace; ticket writes seek their count rows. Known limit: a page of a large view sorted by id, priority or status can still read more than 5,000 rows (at most 18,678 in the probe, always fewer than before).
- **Installer:** pinned `@runeditrun/rer` 0.2.105, with the project descriptor bound to the exact current setup-manifest bytes.

- **Dashboard and inbox reads at scale:** dashboard lists, counts and filters use derived inbox tables maintained by triggers, so reads follow page size rather than the size of a large imported workspace. An overloaded D1 returns 503 busy instead of timing out.
- **Restored native sign-in:** session admission and password login remain available while restored Knowledge content is being upgraded; the native checkout gate still applies.
- **AI reply modes:** draft mode completes before the widget card, held replies are never auto-sent after a lost process, and AI-assigned conversations remain visible in draft and off modes.
- **Erasure under concurrency (K15c):** a per-contact lease prevents overlapping erasures; legacy delta writes are blocked during an erasure, and object collection uses bounded batches. Apply `315_erasure_leases.sql` before the new Worker.

- **Migrations:** `263_followup_obligations.sql`, `264_procedure_versions.sql`, `265_reviewed_knowledge_proposals.sql`, `266_procedure_regression_stop.sql`, `267_translated_ai_publications.sql`, `268_help_domain_publication.sql`, `269_ai_tool_trace.sql`, `270_procedure_attribution_reviews.sql`, `271_support_channels.sql`, `272_support_channel_media.sql`, `273_shared_channel_actions.sql`, `274_channel_consent.sql`, `275_voice.sql`, `276_voice_media.sql`, `277_agent_door.sql`, `278_business_settings.sql`, `279_business_people.sql`, `280_agent_native.sql`, `281_managed_connectors.sql`, `282_messaging_surveys.sql`, `283_mobile_devices.sql`, `290_native_reply_drafts.sql`, `291_native_ticket_scope.sql`, `292_knowledge_entitlements.sql`, `293_knowledge_references.sql`, `294_knowledge_publication_history.sql`, `295_knowledge_source_identity.sql`, `296_knowledge_upgrade_progress.sql`, `297_knowledge_indexable_sources.sql`, `298_agent_door_relay.sql`, `299_outbound_channel_tickets.sql`, `300_teammate_slack.sql`, `301_import_door.sql`, `302_move_in_zendesk_pull.sql`, `303_teammate_teams.sql`, `304_knowledge_import_origins.sql`, `305_mailgun_inbound_tokens.sql`, `306_cutover_steps.sql`, `307_legacy_import_delta.sql`, `308_legacy_mail_s3.sql`, `309_move_in_zendesk_attachments.sql`, `310_inbox_contact_search.sql`, `311_inbox_message_secure_delete.sql`, `312_agent_door_retired_refs.sql`, `313_inbox_entries.sql`, `314_inbox_visitor_waiting.sql`, `315_erasure_leases.sql`, `316_agent_door_relay_privacy.sql`, `317_agent_door_legacy_principals.sql`, `318_contacts_cutover_bounds.sql`, `319_inbox_filter_shapes.sql`.
- **Upgrade:** Update from v0.4.13 without resetting. Back up D1, R2, Durable Object state and private settings first. Use Node 22.20.0, pnpm 10.12.4 and locked @runeditrun/rer 0.2.105. Retain native owners, permissions, support history, files, erasure fences and every applied migration identity; never edit, delete or reorder ledger rows. Apply all 51 migration files (263–319, with gaps) added since v0.4.13 once, in filename order, through pinned rer before the updated Worker serves traffic, using the filenames listed above.

Apply migrations 304–319 before the new Worker. `319_inbox_filter_shapes.sql` applies once after `318_contacts_cutover_bounds.sql` and before serving the updated Worker; it is additive and fills its derived tables and indexes from existing rows. `318_contacts_cutover_bounds.sql` applies once after `317_agent_door_legacy_principals.sql` and before serving the updated Worker; it is additive and fills its indexes, tallies, search index and derived sets from existing rows. While the migrations apply, a v0.4.13 Worker refuses teammate erasure with 503 "Member erasure schema requires review", and person erasure continues through the new erasure triggers. An installation already running the agent door (an unreleased main build) refuses person and teammate erasure with agent_erasure_undeclared_table once table 312 exists; this is fail-closed. Retry succeeds after the new Worker serves traffic.

Earlier installations also apply their other missing published migrations. Keep each migration's additional buyer steps, including restored-connection reauthorization and knowledge rescan requirements.

Run `rer deploy --dry-run` against the retained installation before any separately authorized deployment. Held secrets remain private; Mailgun intake requires MAILGUN_WEBHOOK_SIGNING_KEY. Unset the retired ZENDESK_EMAIL and ZENDESK_TOKEN inputs; connect Zendesk through Move in. No migration starts a pull, sends a message, enables consent or replays an uncertain external action. The v0.4.12 Platform multiple-ledger recovery caveat remains: stop before writes and use a separately scoped recovery procedure, never delete either ledger. Live-provider qualification, independent stranger review and owner cutover remain separate.

## 0.4.13 — 2026-10-28

No breaking change.

- **Contract evidence:** shared contract generation retains the cleanup format through the legacy command entry point. Coverage and clause maps now follow the current source reference, and carried completion claims are partial where the consolidated public journeys no longer assert every required outcome. Product requirements and existing qualification boundaries are retained.

- **Setup manifest binding:** rer-project.json now declares `setup` {`rer-setup.json`, sha256 of that file}, so a Platform install of this release reads the setup manifest at the approved commit; the drift-guard script added with it is removed again and the binding stays.
- **App pass (H6 to H20, UI-001):** inbox views in the rail, ticket actions in the reply card's "+" start menu, the right panel as the ticket's record and the system UI face in place of Inter (H6/H7/H8/H9/H12/H13/H14); the assigned agent's initial at 13px (H11); condensed inbox rows (H16); daily work in the left menu and configuration under Settings (H18); one shared tooltip on every icon-only control (H19); a one-step local trial in Setup (H20); comfortable, scoped Settings click and focus targets with one focus ring, and reply attachment upload failures shown with recoverable drafts kept (UI-001); the installer theme kept to rer's grammar.
- **Widget:** presence-based away: with no teammate online the widget shows the away message, which is not a teammate's reply for automations or outcomes (WIDGET-001, migrations 240 and 241); opening hours from applicable SLA calendars with away replies and the reply estimate kept; proactive widget campaigns with consented attribution, a daily-cap fence and consent-revocation cleanup (migration 243).
- **Workflows, forms and SLAs:** request forms and typed answers in routing and SLA policies, On-hold policy choices, signed workflow webhooks executed once, field history and current field permissions; account lookup fields (FORMS-001, migration 259); SLA Slack escalations with explicit destination consent and durable outcomes (migration 257_sla_slack); reviewed Zendesk first-response SLA policies imported as inactive.
- **Customers and identity:** operator-reviewed identity links (CUSTOMER-001, migration 242) with "possibly the same customer" links on the customer page and ticket, and kept link and unlink history (migration 252); inherited workspace and inbox names are refused.
- **Mail:** Managed conversation mail v1 with route observation (migrations 249 and 250), authentication holds and settled held scheduled replies; mailbox protocol and operator ticket doors, proven form CCs, requester notice batches with preview, rate limits and durable notice commands (migration 255); bounded inbound receipt and API hold lookups (migration 256).
- **Move-in and portability:** reviewed Zendesk, Freshdesk and Help Scout configuration as native drafts, preserved imported ticket lifecycle (246), signed survey response surfaces and widget survey cycles (244, 245), causal AI handoff receipts (247), optional customer recovery (248), complete native restore and hosted archive export coverage; explicitly supplied Freshdesk attachment bytes (MOVE-IN-002, migration 257_move_in_attachment_bytes); the move-in journeys folded within the test budget.
- **Knowledge:** internal knowledge reads limited to each role's selected articles (migration 251), with the compatibility and selection-revocation repair.
- **API and connections:** the machine support request API with credential entities, shared admission, quotas and erasure inventory (API-002, migrations 253 and 254); the read-only HubSpot customer context API, its owner and admin connection interface and stable HubSpot panels (CRM-001, migration 257_hubspot_context), with operator first-message sends recovered through the queue; Teams escalation handoffs from a ticket (ESCALATION-001, partial, migration 258_teams_escalations).
- **Procedures, agents, feedback and reports:** immutable procedure versions with isolated synthetic simulation (PROCEDURE-001, migration 258_procedure_versions), saved procedure comparison and revision lineage and more readable saved procedures; redacted conversation execution traces joined to their resolution cycles (AGENT-002); human-confirmed incident suggestions (CONV-003); conservative native AI containment reports (REPORTS-002); source-linked feedback with signed release updates and a Penny handoff (FEEDBACK-001), and regulated-deployment qualification records (ASSURANCE-001) (migrations 260, 261 and 262).
- **Dependencies:** Zod 3.24.2 to 4.6.6 with public validation responses preserved, postal-mime 3.0.0 to 4.0.8, the undici override 7.29.1 to 7.30.1 and Vite 8.2.2 to 8.2.4; react-tooltip and zod-to-json-schema are removed.
- **Tests, CI and documentation:** duplicate browser journeys run once with a phone smoke, within the test budget; Verify in eight balanced shards with reusable proven runs, rerun artifacts, 30-minute browser jobs and timer-polled plugin-frame waits; contract re-judgements and text rulings, the API-002 clause, SOURCE-001 status, the no-Node installation guide and AGENTS.md landing and conflict-resolution guidance.
- **Migrations:** `240_operator_presence.sql`, `241_away_reply_not_a_reply.sql`, `242_customer_identity_links.sql`, `243_widget_campaigns.sql`, `244_csat_response_surface.sql`, `245_widget_survey_cycles.sql`, `246_imported_ticket_lifecycle.sql`, `247_ai_handoff_receipts.sql`, `248_customer_recovery.sql`, `249_rer_conversation_mail.sql`, `250_rer_mail_route_observation.sql`, `251_knowledge_read_selection.sql`, `252_customer_identity_link_history.sql`, `253_api_requests.sql`, `254_api_erasure_inventory.sql`, `255_outbound_notice_commands.sql`, `256_inbound_lookup_indexes.sql`, `257_hubspot_context.sql`, `257_move_in_attachment_bytes.sql`, `257_sla_slack.sql`, `258_procedure_versions.sql`, `258_teams_escalations.sql`, `259_account_lookup_fields.sql`, `260_feedback.sql`, `261_assurance.sql`, `262_feedback_penny.sql`. Apply once, in this order and by file name, through pinned rer before the updated Worker serves traffic.
- **Upgrade:** Update from v0.4.12, or any earlier line, to v0.4.13 without resetting. Back up D1, R2, Durable Object state and private settings first. Install frozen dependencies with Node 22.20.0, pnpm 10.12.4 and pinned @runeditrun/rer 0.2.77. Retain private settings, owners, imported support history, permissions, files, erasure fences and migration history; never delete, reorder or edit ledger rows. Run rer deploy --dry-run against the retained installation first. Apply the following twenty-six migrations once, in listed order and by file name, through pinned rer before the updated Worker serves traffic: 240_operator_presence.sql, 241_away_reply_not_a_reply.sql, 242_customer_identity_links.sql, 243_widget_campaigns.sql, 244_csat_response_surface.sql, 245_widget_survey_cycles.sql, 246_imported_ticket_lifecycle.sql, 247_ai_handoff_receipts.sql, 248_customer_recovery.sql, 249_rer_conversation_mail.sql, 250_rer_mail_route_observation.sql, 251_knowledge_read_selection.sql, 252_customer_identity_link_history.sql, 253_api_requests.sql, 254_api_erasure_inventory.sql, 255_outbound_notice_commands.sql, 256_inbound_lookup_indexes.sql, 257_hubspot_context.sql, 257_move_in_attachment_bytes.sql, 257_sla_slack.sql, 258_procedure_versions.sql, 258_teams_escalations.sql, 259_account_lookup_fields.sql, 260_feedback.sql, 261_assurance.sql, 262_feedback_penny.sql. An earlier installation also applies its other missing published migrations by name through pinned rer. Held secrets inherit; the seven Google, Microsoft and IMAP mailbox settings stay optional, and the new Managed email inputs are optional and unused by a native installation, whose MAIL_PROVIDER stays direct. Connection credentials for Slack, Teams, HubSpot and Penny never enter exports; reconnect them after a restore. Escalation connections keep no provider credentials in exports; retain human Send and unconfirmed recovery. The v0.4.12 recovery note for Platform-applied installs still applies. No breaking change.

## 0.4.12 — 2026-10-21

No breaking change.

- **Hono security patch:** the Worker runtime dependency Hono moves from 4.13.7 to 4.13.11, which fixes Hono's static path decoding vulnerability.
- **H5/H10/H11 app pass:** stylesheets only. Selected navigation and the open inbox row show selection with a wash or a complete hairline ring, never a border on one side of a rounded rectangle; the active rail item has an accessible aqua highlight; the in-app Setup page uses up to 1100px; small app text is raised one step.
- **AUTOMATION-002/QUEUE-002 proof:** tests and documentation only. Journeys prove time-based automations, including the seeded rule that closes solved tickets after four days, and structured queue work; both clauses now read done.
- **Platform migration-ledger guard with rer 0.2.77:** export and leave backups now work on Platform-applied installs without re-running their database migrations. Incomplete or conflicting migration history (a `rer_migrations` ledger that is missing rows, sits beside a second ledger or does not match the migration files) is refused with exit 4 before data changes, and an empty legacy `d1_migrations` is never dropped automatically; native installs retain their usual migration path. The installer pins rer 0.2.77, including migration-ledger checks and the narrowed GitHub-reference rule; restore journeys run in their own CI shard.
- **Migrations:** No migrations. v0.4.12 adds no migration file, so a v0.4.11 installation's migration ledger stays unchanged.
- **Upgrade:** Update from v0.4.11, or any earlier line, to v0.4.12 without resetting. Back up D1, R2, Durable Object state and private settings first. Install frozen dependencies with Node 22.20.0, pnpm 10.12.4 and pinned @runeditrun/rer 0.2.77. Retain private settings, owners, imported support history, permissions, files, erasure fences and migration history; never delete, reorder or edit ledger rows. Run rer deploy --dry-run against the retained installation first. v0.4.12 adds no migration, so a v0.4.11 installation's migration ledger stays unchanged and nothing is applied. An earlier installation applies its missing published migrations once, in order and by file name, through pinned rer before the updated Worker serves traffic. Held secrets inherit and the seven Google, Microsoft and IMAP mailbox settings stay optional. Escalation connections keep no provider credentials in exports; retain human Send and unconfirmed recovery. No breaking change.
- **Recovery note (Platform-applied installs):** if an export made with v0.4.11 or earlier failed, it may have left an empty `d1_migrations` table beside the complete `rer_migrations` ledger. v0.4.12 refuses that state as multiple migration histories (exit 4) before any write and never drops either table. Do not delete or edit either table by hand. Recovery is a separate, verified operator procedure for that one installation, taken only after a fresh snapshot and with an explicit source scope; this release performs no cleanup. Native installs, whose history is `d1_migrations` alone, are unaffected.

## 0.4.11 — 2026-10-20

No breaking change.

- **R9a companies and customer CSV:** company records, domains, membership, reversible merge and mapped CSV preview, apply and undo with import-local fences.
- **R10a reports, handle timers, problems and incidents:** permission-scoped team reports and scheduled CSV, adjustable handle timers with named lead stops, reviewed incident updates and delivery history.
- **R12a escalations:** encrypted engineering connections, reciprocal issue links, selected attachment grants, idempotent webhook state, approved customer drafts and Slack handoff. Exports keep no provider credentials; human Send stays.
- **Native signout and rer 0.2.74:** audited POST /auth/signout retires only the current session; the pinned installer retains existing deployment resources and private state.
- **H1 homepage hero:** one drawing tells both moments, with Pay now clear of the offer card at narrow phone and desktop widths.
- **H3 Ink rail app theme:** the accepted rail, form and identity styling reaches the installed application.
- **Scanner fixture correction:** the synthetic Slack escalation token is assembled from parts with identical runtime bytes; every assertion and product behavior is retained.
- **TRIAGE-001:** asynchronous intent, sentiment and language predictions, operator correction labels and explicitly approved intent routing; other rules act at admission and default placement never overrides a teammate.
- **Migrations:** `192_companies.sql`, `193_customer_csv.sql`, `194_csv_run_fences.sql`, `195_restore_trigger_boundaries.sql`, `196_csv_touched_fences.sql`, `201_report_timers_schedules.sql`, `202_problem_incidents.sql`, `203_problem_delivery_history.sql`, `204_problem_preview_audit.sql`, `205_handle_timer_lead_stop.sql`, `220_ticket_triage.sql`, `230_escalations.sql`. Apply by name through pinned rer before the updated Worker serves traffic.
- **Upgrade:** Update from v0.4.10, or any earlier line, to v0.4.11 without resetting. Back up D1, R2, Durable Object state and private settings first. Install frozen dependencies with Node 22.20.0, pnpm 10.12.4 and pinned @runeditrun/rer 0.2.74. Retain private settings, owners, imported support history, permissions, files, erasure fences and migration history; never delete, reorder or edit ledger rows. Run rer deploy --dry-run against the retained installation first. Apply the following twelve migrations once, in listed order and by file name, through pinned rer before the updated Worker serves traffic: 192_companies.sql, 193_customer_csv.sql, 194_csv_run_fences.sql, 195_restore_trigger_boundaries.sql, 196_csv_touched_fences.sql, 201_report_timers_schedules.sql, 202_problem_incidents.sql, 203_problem_delivery_history.sql, 204_problem_preview_audit.sql, 205_handle_timer_lead_stop.sql, 220_ticket_triage.sql, 230_escalations.sql. An earlier installation also applies its other missing published migrations by name through pinned rer. Held secrets inherit and the seven Google, Microsoft and IMAP mailbox settings stay optional. Escalation connections keep no provider credentials in exports; retain human Send and unconfirmed recovery. No breaking change.

## 0.4.10 — 2026-10-20

- **Synthetic fixture credential.** Rename the cron-backlog signing token and its matching inbound request to an explicitly synthetic value so RER's hosted source scanner accepts the published archive. The existing test still verifies the same mail, scheduling and backlog behavior.
- **Ticket collaboration markup.** The follow and live-collaboration area of a conversation is now a labelled group, so its label is valid ARIA in every state, including while the follow controls are still loading. It looks the same.
- **Deterministic account-security journey.** The emitted-runtime test helper opens a Worker inspector only when a port for it is given, instead of implying one on the next port that might be taken; workerd could then hang without reporting ready. The readiness wait is a named wall-clock bound sized from measured starts. Every assertion of the journey is unchanged.
- **Upgrade from 0.4.9.** No new migrations. Keep rer 0.2.68, back up and retain private settings and the migration ledger without resetting. The seven mailbox settings remain optional. Production deployment is separate.

## 0.4.9 — 2026-10-20

- **RER queue recipe.** Match the JOBS consumer's three retries to the deployment specification and Wrangler so fresh Managed installs and upgrades approve matching resource plans.
- **Declaration drift check.** The existing installer journey compares all queue-consumer and schedule fields across the recipe, deployment specification and Wrangler's declared settings. CI fails on differences without pinning their values.
- **Upgrade from 0.4.8.** No new migrations. Keep rer 0.2.68, back up and retain private settings and the migration ledger without resetting. Existing owners, support history and files remain; the seven mailbox settings stay optional. Production deployment is separate.

## 0.4.8 — 2026-10-19

- **Support workflows (R5).** Business hours and holiday calendars, first/next response and resolution SLAs, event and time rules, routing, follow-ups, snoozes and scheduled replies. Preview before publishing; existing SLA and default-close previews remain inert.
- **One budget for the whole cron invocation.** Workflow recovery, operator-mail dispatch and audit work share a single database statement budget within D1's invocation limit.
- **Durable bulk work.** Bulk assignments and macros deliver teammate notices during the request when its budget permits. Queued work resumes after interruptions; exhausted batches record each ticket's outcome. Cron recovery completes notices within its remaining budget, and interrupted attempts retain visible uncertainty without replay.
- **Installer and deployment.** Pin rer 0.2.68, including blob-less release reads and safe temporary cleanup (#313), declared mail-provider keys and migration-sized provider budgets (#314), missing-secret dry-run refusal, large-seed publication scanning and portability that skips rer-owned ledgers.
- **Upgrade from 0.4.7.** Back up D1, R2, Durable Object state and private settings. Apply exactly `150_workflow_journal.sql` through `156_ticket_batch_jobs.sql` with the pinned rer before serving traffic. Missing migrations are planned by name and bytes, including below already applied rows, with final readback. Preserve owners, imported history, permissions, files and erasure fences; never reset or edit the ledger. The seven mailbox settings remain optional.

## 0.4.7 — 2026-10-18

- **Optional mailbox setup.** Deployments can omit the seven Google, Microsoft and IMAP configuration values. Held secrets keep their existing bindings; every other deployment binding is unchanged. Email settings explains unavailable connections and disables their connect actions until configured.
- **Upgrade from 0.4.6.** No new migrations. Back up, retain private settings and deploy with pinned rer 0.2.51. Existing owners, support history and files remain. An installation on 0.4.5 still receives exactly 0.4.6's fifteen missing migrations by name; never reset or edit the ledger.

## 0.4.6 — 2026-10-18

- **Macros and private collaboration (R4).** Versioned action macros preview changes and editable reply text before Send. Private notes, mentions, followers, collision indicators, reversible merges and partner collaboration retain permissions and private history.
- **Notices to proven recipients.** Editable received and solved notices, Cc relay and AI replies reach independently proven addresses only. Frozen delivery claims preserve uncertainty without replay; Cc headers alone grant no recipient authority.
- **Complete email (R6).** Connect Gmail, Microsoft 365 or IMAP; manage aliases and signatures, CC/BCC, threading, operator-created tickets and vendor matching. Refused and unreadable mail goes to Suspended; bounded per-message failures keep healthy intake moving. Receiving proof remains separate from sender and recipient authority.
- **Customer portal and request forms (R7b).** Configurable request forms create native tickets with typed fields and idempotent submissions. Independently verified customers can use the portal to follow their permitted tickets and reply, with private team history protected.
- **Installer qualification.** Exact upgrade expectations include participant provenance; historical archive policies deduplicate exclusions so README restore and native portability complete.
- **Dropdown carets.** Include the shared select-caret styling.
- **Upgrade from 0.4.5.** Back up and apply `140_macros.sql` through `146_participant_provenance.sql` and `160_mailboxes.sql` through `164_mailbox_message_attempts.sql`, plus `172_request_forms.sql`, `173_customer_portal.sql` and `174_portal_mailbox_requester.sql`, through pinned rer 0.2.51 before serving traffic. These fifteen migrations sort below already applied production rows and are planned by name, with bytes and final readback checked. Retain credentials, history, imports, files and private settings; never reset or edit the ledger. Existing participants remain unproven until independently verified. R5 is not included.

## 0.4.5 — 2026-10-18

- **Hosted migration history.** Pin `@runeditrun/rer` 0.2.51. Deployments from gated migration subsets can apply missing migrations that sort below already applied rows. Rer checks applied names and recorded bytes, refuses unknown names, changed bytes and uncertain history, and verifies the final set by name and bytes.
- **Upgrade from 0.4.4.** No new migrations or product changes. Back up and deploy with the pinned rer without resetting or editing migration history. Existing credentials, support history and file bytes remain. Earlier releases receive every migration they lack in filename order before traffic resumes.
- **Test harness.** Includes main's `5f7c1f3` queue-consumer isolation for test runtimes; product behavior is unchanged.

## 0.4.4 — 2026-10-18

- **Replies to Closed tickets.** A customer's emailed reply to a Closed ticket is recognized as on an open ticket, including a widget visitor answering through the reply address, and always opens a new ticket for that customer instead of a separate contact or another open ticket of theirs. A teammate's emailed reply to a Closed ticket is refused with a bounce or an email notice, never stored as a customer message.
- **Capacity check.** The 1,000-conversation import journey asserts live isolate memory after a forced garbage collection, below 64 MiB, instead of an uncollected heap figure that moved with GC timing.
- **Upgrade from 0.4.3.** No new migrations. Back up, then replace the Worker; existing credentials, support history and file bytes remain.

## 0.4.3 — 2026-10-18

- **Release qualification.** Fresh-clone journeys retain the complete local owner entry, invoke the pinned pnpm consistently and compare restore against the exported Durable Object snapshot. Upgrades preserve every original value except the exact documented email-proof and owner-alert migrations. New migrations 124 and 126 bracket the 125 email-proof backfill so a contact erasure interrupted under 0.4.1 cannot rewrite integration history recorded since; the identical erasure guard is restored before traffic.
- **Ticket work.** Native statuses, priorities, groups, custom fields, saved views and previewed bulk updates retain the existing conversation history and permissions. Closed tickets are final: a customer reply to a Closed ticket, by email or widget, opens a new ticket for the same customer, and required fields are enforced when they change or on the move into Solved or Closed. Migration 191 indexes ticket history by conversation, so new conversations and large imports no longer scan the whole history.
- **Documentation.** The docs gain the standard Run and Contract pages built by `@runeditrun/rer` 0.2.45, now the pinned command package.
- **Recovery.** A failing satisfaction-survey dispatch no longer blocks other scheduled recovery work, surveys wait until survey signing is configured, and the help center offers reader sign-in only when it has restricted collections.
- **Upgrade from 0.4.2.** Back up and apply the migrations listed in RELEASE.json before serving traffic. Existing credentials, support history and file bytes remain.

## 0.4.2 — 2026-10-17

- **Mailbox confirmation.** Owners claimed by email and moved-in teammates without a second factor confirm sensitive actions by a single-use, 15-minute email sign-in link. Requests are limited atomically and audited. Email is also offered beside existing passwords. After mailbox proof, Profile lets an owner replace an unknown password without the old one; deliberately set passwords keep working. Merely requesting email grants no proof.
- **Conversation history export.** Reports downloads full workspace JSON with messages, private notes and attachment names. Empty widget drafts no longer inflate Reports or its analytics CSVs.
- **Honest mail status.** A reply whose visitor address matches the sender explains why no email was sent.
- **Deployable tag.** The install guide covers PATH and names v0.4.2, using rer 0.2.42.

- **Two-factor sign-in.** Add an authenticator app or a passkey (security key, Touch ID, Windows Hello) on your profile, with ten single-use recovery codes. Owners can require it by role from Settings → Security; teammates set it up at their next sign-in before they see anything, and sessions without it end. Wrong, reused and spent codes are refused, limited and logged. An owner can reset a teammate's factors, and a locked-out owner recovers with an installation key set through `rer`, never by email alone.
- **Confirm it's you.** Exports, contact erasure, role changes, installing integrations and credentials, and deleting a workspace ask for the second factor (or the password, without one) again after 15 minutes.
- **Collaborator and custom roles.** Invite a collaborator who can read conversations, add internal notes and follow them, but never reply to customers. Settings → Roles creates roles that narrow Agent, Collaborator or Admin, for example an agent who cannot publish articles or export data.
- **Security log.** Settings → Security log lists sign-ins, two-factor and role changes, imports, exports, erasure, assignments and approvals with who, where, when and the result; export it as CSV or JSON, set retention and place legal holds. Entries cannot be edited.
- **Erasure reaches connected services.** Erasing a contact sends every webhook a signed `contact.erased` request and shows, per store and provider, what was removed, what was asked and what cannot be recalled.
- **Backups carry Durable Object storage.** `rer export` records every Durable Object's stored records with a schema and digest, and `rer import` checks them before restoring.

- Mark source fixtures as synthetic so hosted changes can admit the public source without changing test coverage.
- **Freshdesk Move in.** Tickets with every reply and private note, contacts, agents (as authors only), canned responses and attachment names come across from a script on the Move in page. Signed attachment links are never kept.
- **Move in review you can act on.** The plan shows right after upload, in plain words: what will import, what needs fixing (file, line, reason) and what stays in your original file. Approve appears only when something can import. A rejected record no longer holds its source ID, so a corrected file imports it; imported records are linked by subject or name.
- **Imported history lands as it was.** Solved and closed conversations from Zendesk, Intercom, Help Scout and Freshdesk land closed, and imported messages never count as unread.
- **Pages a newcomer can finish.** API tokens, Webhooks, Slack and Local computers explain each value and where it comes from, with copyable commands and a webhook signature check. A published article no longer offers Publish again. A local trial's workspace is no longer named after its checkout folder; Setup asks for your business name instead.

### Included since 0.4.1

### Added

- **Hosted native owner claim.** Rer can claim the configured installation owner once through `/auth/bootstrap`, then retire its private token. The claim uses the native account, workspace and session transaction without installing an unknown password; concurrent or repeated claims preserve the existing owner. Local password setup remains available.

- **Help Scout Move in.** Review and import supported Inbox v2 and Docs v1 API response bodies as native history and knowledge. JSON, JSONL and ZIP groupings are packaging conventions, not Help Scout exports. Saved replies and attachment bytes are omitted; real-account compatibility remains unverified.
- **Deliberate uncertain webhook resend.** Owners/admins can inspect the receiver and approve the original delivery ID/body again from Connections → Delivery log. Only 429 retries automatically within the existing four-attempt budget; 5xx, 408, timeouts and redirects remain uncertain. Each approval beyond the budget permits one audited attempt. A resend can duplicate an effect.
- **Guided local-agent fixes.** Investigation, explicitly approved Resolve, separate observation and an operator-reviewed reply retain human Send. A Resolve report does not prove the customer system changed. The documented journey uses a scripted provider boundary and disposable target.
- **Provisioned new workspaces.** Non-demo workspaces gain a default starter assistant, reply mailbox when configured and the installation sender until their own domain is verified. Explicit creation may send one welcome email; uncertain mail is never replayed. A bounded initial website read keeps private knowledge without publishing articles. Without an AI key, conversations stay with the team.

### Fixed

- **Re-import keeps native edits.** Unchanged source records retain edited native targets while new records can be imported; changed sources or conflicting ancestry remain review conflicts. Category insertion no longer invalidates unrelated articles; deletion updates only affected ancestry.
- **Runtime and documentation consistency.** Preview declares generated core migrations, documentation edits reach the development watcher, and bounded hydration recovery retains explicit failure reporting.

### Changed

- **First run and Setup.** The one-screen form derives optional names and colours. Setup separates Needs you from What we've set, observes applicable checks automatically with freshness bounds and permits durable owner/admin skips. A skip never counts as confirmation; rejected keys remain Needs you. Empty inboxes show one next action and a link to Setup.
- **Workspace appearance and navigation.** A neutral light canvas, lighter fields and softer menus accompany the revised inbox and settings navigation. Dark-theme tokens remain.
- **Package commands and automatic local setup.** Checkout commands pin published `@runeditrun/rer` **0.2.25**. Rer dev v2 enters as the real native owner through `RER_OPEN`; local visitor and teammate email is suppressed without storage or external sending. The README path is `npm install -g @runeditrun/rer`, clone, then `rer dev`: the command provisions pinned tools, installs dependencies and sets up a local origin and private owner password without private answers or external mail/AI credentials. The `v0.4.1` tag predates package conversion, so updating requires current source and frozen dependency installation.

### Updating from 0.4.1

Back up and apply `120_activation_observations.sql` then `121_move_in_categories.sql` **before starting the updated Worker**. Migration 120 adds nullable observation data without backfill; 121 replaces category revision triggers without rewriting existing rows. Never reset to upgrade. See [Updates and recovery](docs/INDEPENDENT-RELEASE.md).

These notes claim no hosted installation, real vendor-account compatibility, paid-provider execution, import capacity or operating-cost qualification. Synthetic fixture boundaries, accessibility HOLD and D1/R2-only backup limits remain; see [Acceptance](ACCEPTANCE.md).

## 0.4.1 — 2026-10-13

### Fixed

- **Worker memory while applying or undoing a large import.** Undoing a
  1,000-conversation import could peak above 128 MiB of sampled Worker heap in
  verification. A reviewed import is now split into children of at most 10
  records (was 20), each invocation applies or reverses up to 20 journal rows
  (was 10), and the D1 request meter counts UTF-8 bytes without copying every
  bound value. Reviews and imports created by 0.4.0 keep their recorded children
  and stay resumable and undoable.
- **Move in reviews of up to 5,000 records.** Preparing a review read the
  database twice for every child, so the smaller children pushed imports of
  roughly 2,500 records or more (and every 5,000-record import, in 0.4.0 too)
  past the Worker's 1,000-query limit. They stayed in "Preparing review" with no
  error. Authority is now checked once before and once after all child plans are
  written. A review's decisions and diagnostics, which passed D1's 2 MB row limit
  for 5,000 Intercom records, are kept as a private object under the import's
  storage prefix; the import row keeps the summary and the object's hash. Reviews
  prepared by 0.4.0 are read unchanged. A background step that still runs out of
  queries records the error on the import, which the page shows with
  **Resume import**.
- **Delivery build.** The delivery workflow allows 90 minutes, enough for the
  full verification, frees the runner disk space Verify already frees, and uses
  Node.js 22.20.0 like the rest of the project.

No migration. A 0.4.0 installation merges `v0.4.1`; a 0.3 installation follows
[Upgrading from 0.3.x](OPERATIONS.md#upgrading-from-03x).

## 0.4.0 — 2026-10-12

### Added

- **Move in.** Owners and admins import support history (conversations,
  contacts, tags, saved replies and articles) from supported Zendesk and
  Intercom exports. Each import shows its plan, rejections and conflicts before
  you approve it, keeps original source IDs, timestamps and publication state,
  resumes after a stop and can be undone. Applying or undoing an import sends no
  mail and starts no model work, assignment or notification.
- **Resolution feedback and Reports.** A visitor can rate the answer to their
  resolved conversation with thumbs up or down and an optional comment. Each
  resolution records how it was reached (AI, assisted, human or unknown). Reports
  show volume, median and p90 first-response and resolution times, AI resolution
  and satisfaction for a workspace-calendar range, with a daily series and
  formula-safe CSV exports. Imported history is excluded.
- **Connections.** Scoped workspace API tokens (seven scopes, shown once, stored
  hashed, revocable), thirteen Bearer API operations, four signed webhook events
  with delivery logs, and Slack delivery. Explicit HTTP 5xx and 429 answers are
  retried a bounded number of times; timeouts and redirects are reported as
  uncertain and never replayed.
- **The rer local path.** `pnpm exec rer install`, `setup` and `dev`
  replace `scripts/install.mjs`, `scripts/setup.mjs` and `scripts/operations.mjs`.
  Native password sign-in is kept. `export`,
  `import` and `reset` move or clear local data.
- Installation archives are refused in build output and are never served by the
  local app.

### Changed

- Use **Node.js 22.20.0** and pnpm 10.12.4. (0.3 used Node.js 26.8.1 or newer.)
- Apply the ten additive migrations `0110_move_in.sql` to
  `119_local_portability.sql`, in order, before the updated Worker serves
  traffic. They leave earlier migrations and existing rows unchanged.

### Upgrading from 0.3.x

Back up first: locally `.wrangler/state` and `.dev.vars`; on Cloudflare the D1
database, every R2 object and your secrets, including `INTEGRATION_ENCRYPTION_KEY`.
Update your checkout, switch to Node.js 22.20.0 and run `pnpm exec rer setup`
with your existing owner email. It applies the migrations and keeps your owner,
password, data and saved settings. Never use `reset` to upgrade.
[Upgrading from 0.3.x](OPERATIONS.md#upgrading-from-03x) lists every step.

### Known limits

- Accessibility is on a confirmed owner **HOLD**: an automated checker wrongly
  accepted four contrast cases. No WCAG conformance is claimed.
- Backups and archives cover D1 and R2 only. **Durable Object** storage is not
  included, and full portable-storage fidelity (including resizable ArrayBuffer
  preservation) is not established.
- Hosted operating costs are **unmeasured**. Timed activation and paid-provider
  (model and mail) execution are not qualified.
- Move in and the connection protocols are qualified with **synthetic fixtures**
  only; real vendor exports and live Slack were not supplied.
- No hosted installation, compliance or FedRAMP qualification is claimed.
- The hosted service at **app.happytohelp.com** is separate legacy production. It
  is not part of this release and is not upgraded by it.

## 0.3.0 — 2026-10-10

- Hand assistant replies and attachments to the editable composer, close compact
  panels and focus the draft; keep desktop columns open and Send explicit.
- Adopt completed local reply attachments as the current operator's
  native media before filling the composer. Repeated Use keeps one file; revoked
  authority, changed conversations and incomplete copies leave a visible error.
  Ordinary Send preserves the copied bytes through the native message path.

- Make delegated Codex structured output strict at every object, including unused
  reply and attachment fields, while preserving authorized legacy reply delivery.
- Keep native model-provider HTTP status and a bounded, redacted error excerpt
  on failed delegations so operators can inspect the failure after reload.
  Provider failures remain terminal and never send a reply or replay work.

- Persist shared public appearance through native settings, with widget/Help Center
  parity and visible loading, error, offline and recovery states. Long public
  names, multiline greetings and unbroken article text wrap within their surfaces;
  wide article code and semantic tables scroll within named, keyboard-focusable
  regions with visible focus rings inside the content column.
- Let keyboard users focus and scroll the chat transcript, including long welcome
  greetings, with a visible focus ring and a tab path back to the composer.
- Add explicit, scanner-safe native email sign-in with hashed short-lived one-use
  tokens, current authority checks and safe native return destinations.
- Exercise the real paired connector through native repair, a reviewed draft and
  operator Send, including visitor socket delivery and stable reload identity.
- Adopt the unchanged Base delivery producer pinned at
  `d6a1bd83ee80ec3d603ded2c067d4c504d8a2bf5`; builds emit schema-2 manifests and raw
  payloads. Preserve exact candidate payload bytes and deployment policy.

Real provider and hosted acceptance remain separate; the historical
accessibility checker HOLD remains in force.

## 0.2.2

### Added

- AI answers carry publication-bound citations. Retrieval excludes unpublished or
  withdrawn sources, and stored citations retain the source version used for the answer.
- The empty inbox and Setup page share an observed, project-scoped eight-step
  activation checklist. Saved settings alone do not count as delivery, DNS, model,
  inbound-mail or widget proof; unknown provider outcomes are never replayed.
- Knowledge authoring exposes article publication, retrieval eligibility and
  source navigation. Conversation AI controls share one state, demo workspaces
  retain their context, and the spend card explains effective runtime ceilings.
- Migration `0107_activation_receipts.sql` adds activation observations;
  `0108_public_answer_citations.sql` adds publication identities, retained
  citation sources and customer-context mutation fences. The upgrade also includes
  `0105_edition_delegation.sql` and
  `0106_project_verification_secret.sql` after public v0.2.1.
- Pending invitations on Agents can be copied, resent (when email is configured) and revoked by
  owners and by admins for agent invitations. The routes re-check the caller's role. New public
  helpers `GET /api/identity/auth-options` and `POST /api/identity/link-status`, with
  `pnpm run test:identity-browser`, `tests/identity-links.mjs` and `tests/management-invitations.mjs`.

### Qualification boundary

- Cited answers and the activation checklist are implemented. The real timed
  activation recording is still missing; recorder preparation is not a pass.
- Accessibility remains **FAIL / confirmed owner HOLD** because the retained
  checker has false accepts and timing/background limitations. No complete WCAG
  conformance is claimed. Further checker correction remains held.
- Local tests and a version number do not establish hosted, live-provider,
  production-import or portable-storage fidelity acceptance. Exact release
  receipts remain in maintainer custody outside the public source.

### Fixed

- Widget settings (Theme, Texts, Settings) now show what the widget actually renders:
  default colors, default copy and default toggles, with the default copy also shown as
  each text field's placeholder. Editing one field changes only that value in the form
  and the live preview, and Save stores only edited fields, so saving without edits no
  longer blanks the widget copy, turns defaults off or paints colors black. Clearing a
  text field or restoring a default removes its override. Saving widget settings no longer
  discards the theme and text when the form includes a `settings` section.
- Every project now has a server secret (`H2H_SECRET`) for signed-in-user verification.
  It is generated when a project is created (setup, registration, project creation, demo
  inbox) and migration `0106_project_verification_secret.sql` backfills existing projects
  that had none. Owners and admins can reveal and copy it from Widget > Code; other roles
  see an explanation instead of disabled buttons.
- `GET /api/identity/projects/:id` returns only the project's id, name, widget key, allowed
  origin and creation time; the server secret reaches owners and admins only through widget settings.
- The delegation consent page and Connected applications are served under a strict
  Content-Security-Policy (same-origin sources, no plugins, `base-uri 'self'`, no framing) and
  `form-action` limited to this origin plus, on the consent page, the callback registered for
  the request's client. The consent page keeps `X-Frame-Options: DENY` and `no-store`; the
  application header layer no longer replaces that `X-Frame-Options` with `SAMEORIGIN`.
- Every destructive delete in the management and library screens (saved reply,
  contact, AI assistant, plugin, agent/member, article, category and website
  dataset) now asks through one shared, accessible confirmation dialog instead
  of deleting at once or using a native browser prompt; Tab and Shift+Tab stay
  inside it. Contact erasure uses the
  same dialog with its exact typed `ERASE` confirmation. The last owner cannot
  be removed, and removing yourself is called out before it is confirmed.
- List tables on phones (saved replies, agents, contacts, plugins, websites,
  articles) stack each row as a captioned card, so no column or row action is
  hidden behind an unnoticed sideways scroll; row actions that sit in a ⋮ menu on
  wide screens are shown as visible controls on the card.
- The evaluation-run form shows field-level messages in place of the browser's
  JSON parser text, has an empty state, one consistent name (“Evaluation runs”)
  and explains its limits (a maximum cost of 0 is not accepted; 1 to 32,000
  tokens).
- Website datasets refuse crawl depths outside 0 to 100 and page limits outside
  1 to 10,000 in the form, the API and the crawler start; contacts created from
  the dashboard or API must have a name, an email or an external ID.

### Changed

- The owner-approved “Customer Support, Solved.” homepage clarity pass (owner direction 2026-10-02) keeps the 1, 2, 3 story and cuts everything
  that stood between a reader and it. The hero drawing is one column: Maya cannot turn on the Spanish
  version of her store, Codex has fixed it (a cyan note card with a check), and the reply is in the
  composer with Send circled, with callouts 1, 2, 3 and the caption steps; the subhead is “Your Codex
  or Claude fixes the problem and writes the reply. You press Send.” and the line under the actions
  is “100% free and open source.” “Not just better. Free.” now says it plainly (100% free and open
  source, free as in code and free as in cost, MIT licensed, “No seats. No plans. No fees.”) beside a
  drawing of the MIT licence. “Help before they ask”, “The rest of your support desk” and “Try it
  beside what you have” are trimmed to one short line each with smaller drawings, and a short
  “Ready when you are.” band replaces “Yours to run”. The page no longer mentions prices, hosting,
  providers or Run Edit Run, and the examples strip, the signals list, the bill, installer and Local
  panel drawings, and the costs and hosted-options links are removed. The page meta description is
  updated.
- Historical pre-clarity homepage state: the page then led with the local-agent handoff; its hero drew a conversation whose
  task Codex or Claude on the team's own computer had already completed, with the Local panel,
  internal note and drafted reply the team reviewed, and a subhead that said who ran it and who
  approved sending. “Help before they ask” then followed the hero, followed by the four product parts. The
  “Your own agent can investigate” section was replaced by a short “How the handoff works” detail
  built from the New task form. All drawings mirrored the real interface wording.
- Historical initial homepage approval (owner approval 2026-10-01; superseded by the 2026-10-02 clarity pass): the page at that point was described as the “Customer Support, Solved.” page with a drawn inbox hero, the four product parts, “Help before they ask”, “Your own agent can investigate” and “Yours to run”, set in Outfit on warm paper with colour only inside labelled HTML/SVG drawings. Outfit was self-hosted from public/fonts/outfit/ under the SIL Open Font License 1.1, so the page made no third-party request. This preserves the initial approved state; the current page is described by the clarity-pass entry above.

- The public identity pages (`/login`, `/register`, `/forgot-password`, `/reset-password`,
  `/verify-email`, `/accept-invitation` and the completed-setup state of `/setup`) use the
  homepage's paper, ink and Outfit with the HappyToHelp wordmark, a link home and links to
  one another, instead of the dashboard-styled form. Invitation, verification and reset links are
  checked on load and report a missing, invalid, expired or used link with a way forward. A
  signed-out invitee sees the workspace and email and either creates an account or signs in and
  returns to the link. Every new-password field states and enforces the 12 to 1024 character rule.
  `/login` points to `/setup` while no owner exists; sign-up is offered only when it can work and
  stays closed until setup is done; forgot-password without an email provider still fails closed
  and says the workspace owner must reset the password.

- Local computers and delegation use the workspace design system. The Connect
  computer dialog is styled outside the inbox; authorizing a computer shows
  “Computer approved” or “Request denied” and clears the code; Connected
  applications and the connection consent screen render in the application
  shell instead of bare server HTML, cancelling a connection returns to
  Connected applications, and missing, invalid, unavailable or signed-out
  requests show friendly pages. The consent form and revocation rules are
  unchanged. Registering a client whose identifier already exists now answers
  409 `CLIENT_EXISTS` instead of a server error. URLs keep text that reads as a
  number (an OAuth `state`, a device code) exactly as written.

### Removed

- The previous illustrated homepage: its components, styles, scroll-parallax
  hook, its artwork under `public/homepage` and their provenance entries.

## 0.2.1 — 2026-09-27

### Fixed

- Hosted Assisted and Managed builds (the hosted options from Run Edit Run) no
  longer fail with `pnpm: not found`. Run Edit Run's trusted project build
  provides Node but no global pnpm, and the package scripts that `build` and
  `verify` run call `pnpm`. The `rer-project.json` build and verify commands now
  put the pnpm 10.12.4 that `scripts/independent/setup-build.mjs` installs in
  `.rer-tools` first on `PATH`. Standalone installation and the `pnpm run`
  scripts are unchanged.
- The `rer-project.json` artifact check no longer fails with `97 !== 94`.
  `tests/independent-runtime.mjs` still requires an exact table count, now 97:
  migrations `0102_public_abuse_limits` (`abuse_counters`) and
  `0103_contact_erasure` (`contact_erasures`, `contact_erasure_objects`) in
  0.2.0 added three tables that the expected count had not been updated for.

## 0.2.0 — 2026-09-25

First public source release of the self-hosted edition: the version of
HappyToHelp you install and run yourself.

### Added

- Native TypeScript rewrite on Cloudflare Workers: TanStack Start/React pages,
  Hono API, D1 records, R2 files, Queues for background work and a Durable
  Object for live conversation delivery, replacing the original PHP/Laravel and
  AWS services.
- The original dashboard, customer widget, AI assistance and suggestions,
  knowledge base with published help centers, customer context, local-agent
  delegation, training/evaluation runs and integrations (email, GitHub, help
  center imports, brand images and website preview), ported to the new
  Cloudflare runtime.
- Village public homepage with layered, reduced-motion-aware artwork. (Replaced
  on 2026-10-01 by the “Customer Support, Solved.” homepage; see
  [0.2.2](#022).)
- Standalone browser installer (`node scripts/install.mjs`) for local or
  Cloudflare installation, with agent-assisted prefill.
- Fictional demo inbox for trying the workspace without real customer data.
- Local importer for exports from the original HappyToHelp service.
- Contact erasure for owners and admins, from the dashboard (**Erase personal
  data…**) or `POST /api/management/projects/:projectId/contacts/:contactId/erase`.
  It removes the contact's identity, messages' content, attachments (including
  R2 objects), customer context, AI and delegated-work text, inbound email
  evidence and legacy import copies, keeps transcript order, and records a
  non-identifying `contact_erasures` tombstone. [docs/PRIVACY.md](docs/PRIVACY.md)
  describes what is stored, what goes to which provider, and what erasure cannot
  reach.

### Security

- First-owner setup fails closed. Only loopback development may create the first
  owner without a private `H2H_SETUP_TOKEN`. A remote deploy of a fresh
  installation refuses to publish without a token of at least 32 characters,
  and a Worker reached any other way answers owner setup with HTTP 503 until one
  is configured.
- Operator pages and API responses send `Content-Security-Policy:
  frame-ancestors`, `X-Content-Type-Options: nosniff` and
  `Referrer-Policy: strict-origin-when-cross-origin`; published Help Center
  pages stay embeddable.
- The dashboard parses user agents with `ua-parser-js` 1.0.41 directly,
  replacing a wrapper that pinned a release affected by a high-severity ReDoS
  advisory (GHSA-fhg7-m89q-25r3).
- Automatic inbound mail (autoresponders, bounces, list mail) is labelled and
  never triggers an AI reply or a notification. Notifications sent through
  Resend or SendGrid carry `Auto-Submitted` and `X-Auto-Response-Suppress`
  headers so that other systems do not answer them automatically.
- Public widget, registration and project-creation requests are rate limited
  per visitor, conversation, client address and account, with counters in D1
  (`RATE_LIMITS`). Per-project ceilings on widget sessions, conversations and
  attachments bound what rotating client addresses can create. A refused
  request gets HTTP 429 with `Retry-After`.
- Automatic AI work that visitors can trigger has daily ceilings per project
  (replies, estimated spend, context runs) and across the installation
  (`AI_DAILY_CEILINGS`). Past a ceiling, visitor messages still reach operators,
  the skipped reply is shown in the transcript, a visitor's explicit reply
  request gets HTTP 429 until 00:00 UTC without the operator-only reason or
  spend, and `GET /api/dashboard/projects/:projectId/ai-usage` reports the day's
  usage. See [docs/PUBLIC-LIMITS.md](docs/PUBLIC-LIMITS.md).
- A reply request's `requestId` (widget `request` command, dashboard `request`
  action) must be a UUID, or the request gets HTTP 400, so no caller-chosen text
  becomes a generation ID that contact erasure keeps.

### Fixed

- The scheduled outbox replay no longer leaves a conversation undelivered after
  a failed, queued or uncertain AI generation for an email message.
- Revoking a paired computer or its grant withdraws authority without claiming
  that the local run stopped: started work ends as revoked with an unconfirmed
  local outcome, and the conversation can be delegated again at once.

### Changed

- Licensed under MIT for the whole repository, including artwork.
- Dashboard styles are first-party, built on Bootstrap 5.3 (MIT) with icons from
  the `feather-icons` package (MIT); no commercial theme, font or image is used.
- The delivery artifact is byte-reproducible from a commit with the declared
  Node and pnpm versions (`pnpm run test:reproducible-build`).
- `pnpm run verify` includes a first-release journey test against a Worker
  built from the source and run locally, and continuous integration runs it with
  every browser suite and the homepage and public-site checks on pushes to
  `main` and on pull requests.

#### Contract source before 37d807e8cf269f85484e4af19558f1460b7345eb

### HappyToHelp product contract

Target edition · 17 October 2026 · US-first, USD. HappyToHelp is a complete customer service help desk and AI support agent for a US SMB support lead switching from Zendesk, Intercom (with Fin), Help Scout or Freshdesk. It owns the job from customer intake through a shared operational queue, self-service and live business context to an authorized resolution and continued customer recovery. Decagon, Sierra and Pylon set the agent/procedure and B2B-channel baseline; the target goes further with verified repair and obligations that survive handoffs.

This is the product we are building towards. Required behavior is not a claim of current implementation, provider acceptance or compliance. The final table records current code/test coverage as done, partial or missing; each clause names the public journey that will prove it. The matching evidence map is [ACCEPTANCE.md](ACCEPTANCE.md). A cited test is implementation evidence, not a claim that it was executed for this document change.

Keep the owner-approved homepage, UI and behavior intact. The retained owner decisions of 8 October (native passwords), 9 October (import equality and bounded ordinary HTTPS transport) and the detailed PUBLIC-001 specification remain in force. This contract expansion authorizes future build rounds against the missing work; it does not silently change today's marketing claims. The product remains editable source on Cloudflare Workers with a separately authorized local connector, run through `rer`.

#### Product target

HappyToHelp is the complete help desk and AI support agent a US SMB support lead buys instead of Zendesk, Intercom (with Fin), Help Scout or Freshdesk; Decagon, Sierra and Pylon set the agent and procedure baseline it must also meet.

| | |
| --- | --- |
| Category | Customer service help desks and AI support agents |
| Incumbents a buyer switches from | Zendesk, Intercom (with Fin), Help Scout, Freshdesk (agent baseline: Decagon, Sierra, Pylon) |
| First buyer | A US SMB support lead, costs in USD, moving a Zendesk, Intercom, Help Scout or Freshdesk help desk |

#### Retained product and operating guarantees

- **NATIVE-001 — Native owner installation.** A clean owner can inspect the
  operating description before installing dependencies, install locked source,
  prepare local or selected remote bindings/migrations, build, verify and deploy
  through `rer`. Local setup exits with no app running; dev
  prints a private `RER_OPEN` address that enters as the real local owner through
  the rer dev v2 boundary, preserving native sessions, roles and passwords.
  Reset is explicitly confirmed and local;
  export/import preserve supported native data with documented exclusions.
  Deployment dry-run makes zero outbound requests and explicitly reports that fact. A separately and explicitly started read-only provider preflight uses the owner's scoped Cloudflare token with owner consent to read the account's Workers subdomain and the Worker's settings and secret names (three GETs for an existing Worker); it sends no mail and changes no resources. Dry-run and preflight are independent steps, neither a mock of the other. The delivered runtime requires no original checkout or PHP service.

  **Acceptance evidence:** Use a clean checkout through rer describe/check, locked installation, setup, dev, verify, reset and export/import; preserve owner/data/settings and refuse unconfirmed destructive work. For deployment dry-run, assert zero outbound requests and an explicit no-outbound report without provider credentials. As a separate acceptance point, explicitly start the read-only provider preflight with owner consent and the owner's scoped token; assert only the three expected Cloudflare GETs for an existing Worker, no mail and no mutations, and refuse missing credentials or consent. Prove the runtime works independently of the original checkout; separately qualify remote provisioning.

- **IDENTITY-002 — Retained native password identity (owner decision 2026-10-08).** Preserve native password sign-in, first-owner setup, the accepted owner
  experience and prior account/workspace data with the maintained Base command mechanisms. Retain this edition's authentication and native owner setup. Existing tenant and permission checks
  continue to govern every session. A second factor for these native accounts is required by IDENTITY-003; it adds to native passwords and never replaces them.

  **Acceptance evidence:** Complete native password setup, login, recovery and workspace re-entry, then upgrade with prior owner credentials and data intact; configured providers must not replace native identity.

- **IDENTITY-001 — Scoped authority.** Owner setup, registration, login/recovery,
  project switching, membership and widget admission establish native identity.
  Every private read/write enforces the current actor/project/role; blocked or
  deleted projects and revoked credentials lose access. Provider configuration
  never substitutes for user authority. The public widget key and origin are not
  a secret: visitor, registration and project-creation requests are bounded by
  D1-backed limits (`RATE_LIMITS`) and refused with HTTP 429 and `Retry-After`.

  **Acceptance evidence:** Through native session and widget routes, deny cross-tenant, blocked/deleted and revoked access; prove public admission returns 429 with Retry-After when limited and provider configuration conveys no actor authority.

- **FIRST-RUN-001 — A useful first workspace.** First-run setup is one screen: the
  owner's email, a password, the website and, only where the server requires one,
  the private setup token. Missing names and colors are derived and every derived
  value can be changed. A completed installation leads the owner to a workspace that
  is already set up, whose Setup page lists only what cannot be done for them (an
  AI service key, the widget on their website and, with a hosted email provider, a
  verified sending domain), leads with the widget, lets the owner skip any of
  them for now, and shows everything else under "What we've set". Every workspace created by first-owner setup, signed-in
  workspace creation or email-verified registration, and never a demo workspace,
  is provisioned in one step: a starter
  assistant as its default visitor assistant, a reply-by-email mailbox when the
  installation holds `INBOUND_EMAIL_TOKEN`, and mail sent from the installation
  sender until the workspace's own domain is verified. The starter assistant answers
  visitors by itself once a provider key exists, within the daily AI ceilings; with
  no key no assistant is assigned to a new conversation, it stays with the team and
  the AI page and Setup say a key is missing. The first-run Create workspace action
  may send one welcome email to the owner; an uncertain send is never replayed.
  Ordinary workspace creation leads with the widget snippet; Advanced retains the
  server secret and verification examples. Empty inboxes offer installation, a link to
  Setup and a demo. Workspace headers follow workspace switching.
  Visitor headers retain the operator's display name.

  **Acceptance evidence:** Run fresh first-owner setup and signed-in workspace creation to Setup and an installable widget; inspect derived editable name/color, starter assistant, mailbox/sender, skip/Advanced controls and mobile headers. With no model key a new visitor stays with the team; with a configured provider exercise the capped starter. A workers.dev hostname must not become a business name.

- **LOCAL-MAIL-001 — Rer dev mail.** Trusted local development configuration
  uses the rer dev v2 development transport: it validates and suppresses visitor
  and teammate mail, reports `development`, stores no messages and exposes no mail viewer.
  It sends no external email and never claims delivery. The local
  owner enters automatically through the dev boundary; native password identity,
  ordinary hosted email-link confirmation and prior stored data are retained.
  Production has no local dev surface. Missing credentials or failed remote
  delivery never select a local substitute.

  **Acceptance evidence:** Enter through rer dev v2; send visitor and teammate mail and prove development suppression without storage, viewer or external send; refuse forged and production dev entry and never substitute suppression for a failed hosted provider.

- **CONVERSATION-001 — Durable transcript.** Customer, operator, generation,
  import and administrative writers preserve stable message/command identity,
  revision/frontier, attachment ownership and final-reply admission atomically.
  Competing or repeated writes cannot admit two incompatible final replies.
  Owner/admin contact erasure removes message content while keeping identity,
  revision and frontier, so erased transcripts stay coherent.

  **Acceptance evidence:** Race visitor, operator, model and import writers through conversation routes with duplicate and lost responses; admit only compatible final replies. Erase a contact through the owner door and verify coherent identity/revision/frontier with content removed.

- **DELIVERY-001 — Live delivery and recovery.** Persist before broadcast;
  reconnect/outbox replay and socket authorization recover committed messages
  after reload, disconnection or process wake. Provisional AI deltas never become
  durable final answers until guarded admission succeeds.

  **Acceptance evidence:** Disconnect/reconnect widget and operator sockets after persisted writes, restart the runtime and recover the same committed messages/attachments; unauthorized replay is denied and superseded AI deltas never become final replies.

- **UI-001 — Existing editable experience.** Reuse the original React dashboard,
  transcripts/drafts/suggestions, settings and Shadow DOM widget; preserve useful
  desktop/mobile flows, attachment display, collector/privacy controls and errors.
  Native routing and transport use the configured application origin.

  **Acceptance evidence:** Use the native dashboard and separately installed widget at 1440 and 390 pixels with realistic conversations, attachments, drafts, errors and workspace switching; retain the approved desktop/mobile navigation and configured-origin transport.

- **MOVE-IN-001 — Reviewed history import.** Current workspace owner/admin
  reviewers privately upload, inspect per-kind plans, source-located omissions,
  rejections, conflicts and publication changes, then explicitly apply bounded,
  resumable imports of conversations, contacts, tags, saved replies and articles.
  Preserve source identities, timestamps, private notes and publication state;
  reject unsupported meaning rather than inventing it. Recheck current role and
  workspace authority for apply, resume and whole-import undo. Retain immutable
  source custody and conflict-safe reversal journals. Imports and undo send no
  mail, widget messages, model requests, assignment or connection notifications;
  imports are excluded from Reports. Native tag controls enforce workspace scope.
  Owner decision 2026-10-09 requires exact business-state repeat/undo equality,
  including contacts, conversations, messages, private notes, tags, source links
  and every other imported business table. Only platform counters/sequences,
  audit history and import journals are excluded. Synthetic 1,000-conversation
  datasets for Zendesk and Help Scout qualify this local flow.

  **Acceptance evidence:** Through Move in, exercise all five kinds, source custody, per-row omissions/rejections/conflicts, current-role denials, inert apply/resume/repeat/undo and exact business-state equality for synthetic 1,000-conversation Zendesk and Help Scout datasets; counters/sequences, audit and journals are the only named exclusions.

- **OUTCOMES-001 — Resolution feedback and provenance.** Current original visitor
  sessions may rate a closed resolution with thumbs up/down and an optional
  comment up to 1,000 characters. Changes retain history; reopened cycles cannot
  receive the previous resolution's rating. Operators retain access to each past
  resolution's latest feedback after reopening; visitor eligibility and report
  denominators remain tied to the current cycle. Erasure removes rating comments.
  Confirmed operator-sent drafts establish assisted outcomes, otherwise confirmed
  human replies establish human outcomes. AI requires a complete visible answer
  history without a person handoff; missing evidence remains unknown. Status,
  assignment and cancellation transitions recheck current authority atomically.

  **Acceptance evidence:** Close, rate, rerate, reopen and close again via widget/operator routes; prevent previous-session/cycle feedback, retain old-cycle operator visibility, redact erased comments and verify human/assisted/AI/unknown attribution from actual visible answers.

- **REPORTS-001 — Workspace calendar reports.** Native conversations created in
  the workspace IANA calendar range with at least one persisted message form the cohort; Move in and legacy imports
  are excluded. First visitor-to-visible-answer response and creation-to-first
  known-resolution durations use median and nearest-rank p90. Each conversation
  contributes its latest closed cycle once to outcome and satisfaction rates.
  Reopened conversations leave those denominators. Aggregate queries return
  bounded data; CSV streams every matching conversation with formula-safe cells.
  Empty widget conversations stay durable but are excluded from Reports and its
  analytics CSVs. A separate step-up guarded JSON export includes all workspace
  conversations, messages, private notes and attachment names across dates and imports;
  attachment bytes stay in the portable backup.

  **Acceptance evidence:** Compare Reports and formula-safe CSV to hand-calculated response/resolution median and p90, latest-cycle outcome and satisfaction cohorts across DST and tenants, including more than 10,000 rows and excluded imports/reopened cycles.

- **CONNECTIONS-001 — Workspace integrations.** Owner/admin tokens have explicit
  scopes, optional expiry, one-time display, hashed storage and durable audit.
  Bearer-only API calls have no CORS, per-token limits and native guarded writes.
  Contact erasure fences API identity restoration and pending event payloads.
  Native events commit tenant-bound webhook and Slack intents; historical import
  apply and undo do not emit them. Slack projects bounded native visitor text
  through Base escaping. Base owns signing, durable attempts and retry policy.
  HTTP 500 stays uncertain and is not replayed; 429 retains bounded retries.
  **Scoped edition override, owner decision 2026-10-09:** this consumer uses
  ordinary platform HTTPS fetch through the unchanged Base wire interface. It
  refuses every 3xx with manual redirect handling, enforces a 10-second timeout,
  a 1 MiB request limit and 64 KiB streamed-response limit. Destination syntax
  and literal IP validation remain enforced. This expressly overrides Base's
  transport DNS-pinning requirement for this edition; it does not claim DNS
  pinning or change copied Base contracts. Local synthetic protocol checks do
  not establish a live Slack connection or hosted installation.

  **Acceptance evidence:** Issue, use, expire and revoke each scoped show-once token; exercise native API operations, erasure fences, signed events and Slack escaping. Refuse redirects/unsafe literal destinations and over-limit traffic; preserve timeout, streamed bounds, uncertain 500 without replay and bounded 429 behavior under the recorded HTTPS override.

- **ACTIVATION-001 — Observed owner setup.** An owner sees the durable,
  project-scoped eight-step list on the Setup page; the genuinely empty inbox
  shows one next action and a link to it, and loads none of it. A
  step is confirmed only by an observation, never by a saved configuration, an
  installer default or a preset, so a workspace with nothing observed yet is zero
  of its applicable steps. The system runs its own checks: while an owner is signed
  in the page asks the server to observe, bounded by freshness windows. These
  checks are non-generative metadata, domain and DNS reads and never send mail.
  They distinguish saved configuration from observed sender DNS, authenticated
  model metadata, an inbound receipt, effective runtime ceilings, allowed origin
  and an authenticated widget ping; whether an article is published is not one of
  them (that step stays among the eight ids but is hidden and never counted). Mail to the owner
  is confirmed by a used emailed sign-in link, or by the provider's reported outcome
  for the welcome or test email; local development mail is suppressed and never
  confirms delivery, and provider acceptance or queueing is pending. `GET` performs no
  provider work and writes nothing. Only an explicit owner action (Create
  workspace, or Send me a test) may send mail, to that owner's mailbox, with
  durable identity; ambiguous work is never replayed. Missing provider permissions
  and unsupported status APIs remain unavailable. Configuration changes invalidate
  observations; model and DNS validation expire after 15 minutes and every
  observation shows its time. The owner can skip an owner-only step (the widget,
  the AI service, the sending domain) for now, and undo it. A skip is stored on the
  server for the workspace, can be made by an owner or admin only, makes no provider
  request, and moves the step out of Needs you and out of the confirmed count and its
  total; a skipped step is never shown as confirmed. An observation always wins: a
  skipped step that is later observed is confirmed and counted, and a rejected
  provider key stays under Needs you whether or not it was skipped. Provider keys and
  their fingerprints never enter API responses or browser storage.

  **Acceptance evidence:** Read Setup without side effects, observe fresh/expired/rejected configuration and explicit provider outcomes, skip/undo owner steps and reload. A skip or preset never counts as confirmation; local suppression never proves delivery; keys/fingerprints remain server-only and uncertain explicit test/welcome mail is never replayed.

- **AI-001 — Configured model execution.** Retain Ensemble model selection,
  context/tools, streamed events, normalization, raw per-round provider usage,
  attribution, bounded suggestions and reply lifecycle. Missing providers fail
  explicitly when AI is asked for, and a default assistant whose provider has no
  key is simply not assigned to new conversations; uncertain provider attempts
  remain uncertain and are not replayed automatically. Usage is diagnostic/provider accounting data, not an active
  payment, balance or debit system. Visitor-caused automatic AI work is capped per
  UTC day per project and installation (`AI_DAILY_CEILINGS`); a skipped reply is
  recorded as terminal and never replayed.

  **Acceptance evidence:** Request configured suggestions/replies through native routes; inspect normalized streaming events, per-round usage, context/tool and budget bounds, explicit missing-provider errors and durable daily-cap skips; crash/ambiguous attempts must not automatically replay.

- **KNOWLEDGE-001 — Published knowledge.** Dataset ingestion/crawl, retained
  corpus, lexical/selected semantic retrieval, citations and article/category
  authoring maintain project scope and publication state. A failed refresh cannot
  replace the last usable published corpus. Public pages exclude drafts/deleted
  projects and preserve original canonical article/search routes.

  **Acceptance evidence:** Publish and search articles/categories through authoring and public help-center doors; deny draft/deleted/cross-project access, verify citations and canonical links and retain the last usable published corpus after a failed refresh.

- **CONTEXT-001 — Attributed customer context.** Profiles, monitoring, insights
  and context packets preserve evidence attribution, source bounds, consent and
  project ownership. Provider output must satisfy the selected schemas before
  becoming usable customer context.

  **Acceptance evidence:** Generate/read profile, monitoring, insight and context packets through native routes; reject ungrounded/schema-invalid or cross-project content, preserve attributed evidence and respect consent/source bounds.

- **DELEGATION-001 — Explicit local authority.** Pairing, devices/grants,
  revocation, tool context and work/result states preserve investigation, resolve
  and advance-authorized resolve-and-reply distinctions. Revocation withdraws
  authority and never asserts that a local process stopped: started work becomes
  terminal with an unconfirmed outcome, and only the device may report cancellation.
  Local processes remain in the optional connector, never an implicit Worker capability.

  **Acceptance evidence:** Pair the packaged connector, investigate, separately authorize a child fix, obtain a distinct read-only observation and use human Send with exact-request replay. Refuse stale/revoked/offline/unverified/uncertain work and distinguish resolve from advance-authorized resolve-and-reply; revocation cannot assert process cancellation.

- **TRAINING-001 — Durable evaluation.** Training and evaluation preserve run/case
  state, model/budget selection, raw provider usage and cancellation/recovery.
  Synthetic data admission is explicitly local/test-only. Historical pending
  attempts require reconciliation; a fixture pass is not live-provider quality
  acceptance.

  **Acceptance evidence:** Create, run, cancel and recover persisted evaluations through training routes with model/budget selection and raw usage; reconcile historical pending/uncertain attempts and keep synthetic admission local/test-only, with live quality qualification separate.

- **INTEGRATION-001 — Honest external effects.** Email/inbound mail, GitHub,
  branding and knowledge imports use configured native adapters, tenant-scoped
  credentials, durable identity and ambiguous-outcome handling. Website previews
  use a separate origin, scoped expiring grants and public-network restrictions.
  Machine-generated inbound mail never triggers autonomous AI replies,
  notifications or outbound email; its classification is recorded before
  admission and survives recovery and redelivery. The `email:` message local-id
  prefix is reserved for inbound claims and refused by the message API.
  Shopify, Stripe and CRM support actions are required by COMMERCE-001, BILLING-001 and CRM-001. HappyToHelp never holds funds or becomes a payment processor; historical imported balances remain custody records, not executable authority.

  **Acceptance evidence:** Use configured email, inbound mail, GitHub and knowledge-import public doors; test idempotency, machine-generated-mail suppression, separate-origin preview grants and network denial. An operator reply emails the visitor even with an online/unverified widget; a visitor address matching the reply sender is intentionally excluded and the message status explains that cause. Test accepted, failed and uncertain outcomes without invented delivery; business-action evidence is also required by COMMERCE-001, BILLING-001 and CRM-001.

- **PUBLIC-001 — Public product source.** The approved
  homepage (owner approval 2026-10-01, clarity pass 2026-10-02, hero redesign
  2026-10-08, hero leading with help before they ask 2026-10-20) is the real public `/` experience, in
  this order: the hero, whose headline “Knows what your customer needs before they do.” stands left-aligned beside one
  hand-drawn picture of both moments on a pale aqua blob, joined by an aqua pen arrow: 1, a checkout page in its window
  with the widget's offer card (signed with the speech-bubble mark) floating over its corner; 2, a conversation already
  solved (a customer, Maya, cannot turn on the Spanish version of her store; the agent's fix, beside a code glyph, says
  it is fixed; the reply to Maya carries Send inside it, the only step left), each numbered on a filled aqua disc; with
  the subhead “Some customers who get stuck never write in. They just leave.”, the line
  “100% free, open source alternative to Zendesk, Intercom, Help Scout and Freshdesk”, an aqua pen-stroke flourish under the calls to
  action that draws itself in once, and under the picture the captions “Before they ask” (“When someone seems stuck,
  the widget offers a hand.”) and “When they ask” (“Your Codex or Claude fixes the problem and writes the reply. You
  press Send.”) on filled aqua number discs; “Not just better. Free.” (100% free and
  open source, free as in code and free as in cost, MIT licensed, “No seats. No
  plans. No fees.”, each promise after a line icon in a pale aqua circle, with the MIT license drawn as an ink card
  over a wordless code editor, “free of charge” and the rights highlighted in aqua);
  “The rest of your support desk” (chat widget, shared inbox, help center, suggested
  replies, as frameless ink cards numbered on filled aqua discs); “Try it beside what you have” (install, bring the
  help center from Zendesk, Intercom or Freshdesk, add the chat widget, on filled aqua discs, beside the finished
  import in its window); “Ready when you are.”, a big closing headline with an aqua pen line drawn under it;
  and the footer, signed with the header's lockup. Below the hero the drawings carry the hero's language: each
  floats on a pale aqua blob, the mark's three aqua sparks spring from the corner of four of its cards, a window
  frame stays only for the code editor, the checkout and the import, the text links carry the hero's aqua
  underline, and a full-width aqua pen line with one loop divides Free from the desk and the desk
  from Try it beside what you have. The page carries no price, hosting or provider line and no plug for any other service.
  The drawings mirror the real interface and make no claim the product cannot
  back; conversation, ticket-history and automation import, reporting and
  compliance claims are deliberately absent. It is a warm off-white page in one geometric sans-serif
  (Outfit, self-hosted from `public/fonts/outfit/`, so the page makes no
  third-party request, over a metric-matched local fallback, so no text moves
  when it loads) with near-black ink and black pill buttons; color
  appears only inside the drawings, which are labeled HTML/SVG rather than raster images,
  and in aqua accents outside them (the hero's and the desk's number discs, the promises' circles, link underlines, the
  hero flourish, the dividers, the closing line) and in the sparks of the speech-bubble mark beside the header and
  footer wordmark. The wordmark is not set in Outfit: it is drawn by hand as round-capped SVG strokes following
  Nunito's letter shapes (SIL OFL), with no font data embedded, and the link it sits in is named HappyToHelp by
  visually hidden text. The page's text
  and real links, derived from `package.json` `repository.url`, are ordinary DOM
  content; the hero flourish draws in once as the page appears, and each moment below the hero (a drawing, the
  promises, the steps, a desk card, a divider, the closing line) plays once, in under 1.8s, as it scrolls into view
  (an IntersectionObserver), moving only opacity, transforms, clipping and strokes, so nothing shifts; reduced-motion
  preferences remove all animation, transitions and smooth scrolling without
  changing layout, leaving every drawing in its final state and every stroke fully drawn. `/docs` renders, at build
  time, the Markdown files listed in `docs/site.json`, in the homepage's paper,
  ink and Outfit, with section navigation, page contents and GitHub links for
  everything unpublished; an unknown page gets the branded 404. Every build
  renders the current files, and an unlisted Markdown file fails verification. Dynamic published
  help centers retain project scope, canonical links, search and draft/deleted denial. The customer widget
  remains available through owner-configured installation; broader marketing
  routes, pricing, legal, referrer, waitlist and public auto-widget behavior
  are outside this edition.

  **Acceptance evidence:** Exercise the approved homepage and /docs requirements retained in this clause and the detailed acceptance specification at desktop/mobile, including keyboard/reduced motion, published Markdown manifest/link validation and draft/deleted help-center denial; target requirements do not authorize changed marketing claims.

- **MIGRATION-001 — Prior-data custody.** Explicit legacy artifacts preserve IDs,
  exact historical financial values, transcripts, object hashes, publication and
  permissions through resumable guarded D1/R2 import. Historical financial SQL,
  imported rows and reconciliation holds remain immutable archive custody; they
  never become active payments, balances or provider work. The one exception is an
  explicit owner/admin contact erasure: it takes precedence over archive custody for
  that contact's personal data and redacts the imported rows and their verbatim
  archive copies (row digests are kept, so replaying the bundle does not restore
  them), leaving a `contact_erasures` audit tombstone. Old credentials do not
  become trusted native authority.

  **Acceptance evidence:** Import representative legacy IDs, permissions, exact historical financial values and media hashes through local D1/R2; resume safely and refuse conflicts without external work. Erase an imported contact and prove archive redaction plus tombstone/digest fencing prevents restoration of erased personal data.

- **SOURCE-001 — Author-owned capability graph.** The edition selects maintained
  source with inspect/check/lock/release commands. Shared capabilities include
  substantial implementation, migrations and meaningful tests; a second consumer
  preserves its own policy. Release excludes credentials/private fixtures and
  retains asset provenance/licensing obligations. Original work is preserved.

  **Acceptance evidence:** Run inspect/lock/check and offline Base-copy verification on staged intentional source, exercise origin/drift/mode refusals and release only the selected licensed tree without credentials or private fixtures; source custody alone is not product acceptance.

  **Gap:** The authoring CLI and source-integrity checks exist and the capability graph is maintained. `tests/helpers/installer/edition-authoring.mjs`, editionAuthoringJourney, runs inside the existing release-artifact test in `tests/journeys/installer.mjs` (Verify runtime-and-identity shard). It exercises CLI origin, local drift and executable-mode refusals, selected licensed release, excluded local credentials/private fixtures, clean-source refusal and receipt verification. Source integrity does not assert a product build or deployment; exact-SHA Verify remains required.


#### Target clauses

##### Complete support operations

- **DESK-001 — The shared support desk.** A visitor starts website live chat, identifies themselves under the workspace policy, sends files and returns to their history. Humans see one durable shared inbox with customer history, scoped retained-history search with words, quoted phrases and literal customer-identity matching, open/closed/mine/unassigned/AI/tag filters and saved replies that insert into the composer without silently sending. Ticket status follows the STATUS-001 lifecycle and saved replies extend to MACRO-001 action macros. Replies, attachment downloads and errors are visible on both sides; privacy/collector controls remain effective.

  **Acceptance evidence:** Through the installed widget and operator inbox, exchange messages and real attachment bytes, search/filter the resulting queue, insert and edit a saved reply, reload both sides and deny another tenant the same records.

- **WIDGET-001 — Availability-aware messenger and proactive messages.** The messenger shows team availability from business-hour schedules (SLA-001) and live agent presence. When no human or permitted AI assistant is available it says so with the expected reply time, captures the visitor's email (or, where consented, SMS/WhatsApp under CHANNELS-001) so the answer reaches them, and creates the ticket instead of leaving the visitor waiting. Leads configure proactive messages triggered by page URL, time on page, scroll depth, exit intent, visitor attributes, returning visit or cart value, with audience, brand, frequency caps and quiet hours. Each proactive message shows a clear sender identity and an easy dismiss, respects consent and collector settings, and never starts a conversation that sends personal data on the visitor's behalf. Impressions, opens, dismissals and resulting conversations and resolutions are reported. This clause backs the homepage hero's "Before they ask".

  **Acceptance evidence:** Outside configured hours, open the installed widget, see the offline message and expected reply time, leave an email and verify the ticket and the emailed answer. During hours with no agent online verify the same; with an available AI assistant verify it answers and discloses itself. Configure a proactive message on a checkout URL after 20 seconds with a once-per-day cap; verify it appears once, dismisses, stays silent under a declined collector setting and appears in reports with its impressions and conversations.

- **MAIL-001 — Complete support email.** Connect inbound forwarding, an IMAP/SMTP mailbox, Gmail/Google Workspace or Microsoft 365/Outlook using scoped credentials/OAuth. New mail creates tickets and replies thread by stable Message-ID/In-Reply-To/References with deliberate handling of changed subject, aliases and multiple recipients. Operators manage CC/BCC, attachments, signatures and branded sender/reply addresses. Duplicate/redelivered mail, bounces, spam and auto-responders cannot create loops or send twice, and mail classified as spam or failing sender checks goes to the reviewable Suspended view of MAIL-002; reconnect/backfill has a visible cursor and errors, and removal stops new intake without deleting history.

  **Acceptance evidence:** For each of forwarding, IMAP, Gmail and Microsoft 365, use the connection UI and real provider test accounts to receive a new thread, reply from the inbox, receive its follow-up and attachment, disconnect/reconnect with redelivery and observe bounce/permission failure. Verify no duplicate ticket/reply or machine-mail AI loop; keep provider-protocol tests separate from live acceptance. Spam and failing-sender mail reaches the MAIL-002 Suspended view, not a ticket.

- **MAIL-002 — Reviewable suspended and spam mail.** Inbound mail that is spam-scored, fails DMARC/SPF/DKIM or alignment, comes from a blocked sender or domain, forges a verified customer's address, exceeds size limits or is a detected mail loop is never silently dropped. It lands in a Suspended view with its reason, authentication results, headers and safely previewed attachments, and creates no ticket, AI work, acknowledgment or notification. Permitted operators recover a false positive into a normal ticket that threads correctly (into the existing ticket when its references match) without retroactively triggering acknowledgments or AI unless they choose to; delete true spam; and block or allow a sender or domain. Recovery, deletion and list changes are audited. Suspended mail is kept for a stated retention period (default 14 days) and then explicitly deleted with an audit record; the view shows counts and the oldest age so nothing ages out unseen. Allow/block lists and suspension reasons are reportable.

  **Acceptance evidence:** Through real inbound doors deliver a spam-scored message, a DMARC-failing message, mail from a blocked sender and a forged From of a known customer; verify each appears in Suspended with its reason and creates no ticket, AI request or outbound mail. Recover the DMARC-failing message into a new ticket and another into its existing thread, delete the spam, allow-list a sender and redeliver. Advance the clock past retention at the runtime edge and verify explicit, audited deletion; refuse every action to a role without permission.

- **OUTBOUND-001 — Agent-created and proactive tickets.** From the inbox an operator creates a ticket for an existing or new contact: search by name, email or phone or create the contact inline under CUSTOMER-001 identity rules; choose brand, sender address, channel, form, fields, assignee and group; and make the first comment public or an internal note. A public first comment is sent as an outbound email, or, where the customer consented, as an approved SMS/WhatsApp template under CHANNELS-001. The customer is recorded as requester and the operator as submitter, and the customer's reply threads into the same ticket. Logging a phone call or walk-in creates a ticket without contacting the customer. Proactive service notices to several customers (for example a delayed order) create one ticket per requester with a preview, consent checks and rate limits, never send twice on retry and remain distinct from marketing campaigns, which belong to Mango.

  **Acceptance evidence:** From the inbox create a ticket for an existing contact and one for a new contact, send the first public email, reply as each customer from a real mailbox and confirm the reply threads into the created ticket with requester and submitter attribution. Create an internal-only ticket (no send), a WhatsApp-template ticket to an opted-in number and one to an opted-out number (refused), and a proactive notice to three contacts with one failed send; verify no duplicate send on retry and refusal for an operator without create authority.

- **CHANNELS-001 — Messaging and social support.** Connect US SMS through Twilio and WhatsApp Business, Instagram Direct and Facebook Messenger through authorized Meta business accounts. Inbound messages, supported media, delivery states and channel identity enter the shared inbox; replies return in the original channel. Respect consent, opt-out, A2P 10DLC registration, approved WhatsApp templates and channel reply windows; an expired window becomes an actionable blocker with an approved continuation, never silent loss or unauthorized cross-channel contact.

  **Acceptance evidence:** Using each connected provider account, exchange a customer message/media and operator reply in one mapped conversation, redeliver a signed event, revoke the connection and exercise opt-out and expired-window/template refusal with visible delivery failure and no duplicate send.

- **CHANNELS-002 — B2B shared-channel support.** Slack Connect and Microsoft Teams customer channels become authorized support intake, with thread replies, attachments, requester/account mapping and internal/private separation. The team can acknowledge, assign and hand off from Slack/Teams while the canonical support record retains the thread and current status. Installed-channel permissions, edited/deleted events, duplicates and disconnected channels have explicit behavior; Slack notifications alone do not satisfy this clause.

  **Acceptance evidence:** Install scoped Slack and Teams apps, open support threads from allowed customer channels, reply and assign from both surfaces and observe bidirectional updates/reconnect. A private note, disallowed channel or revoked workspace must never leak into customer channels.

- **VOICE-001 — Telephone service and unified voice agent.** Connect Aircall and Twilio Voice numbers for inbound/outbound customer support, business-hours routing, IVR, queues, transfers, voicemail and missed-call follow-up. Calls, consented recordings/transcripts and summaries attach to the customer conversation. The same governed AI procedures can serve voice, email and chat, with immediate human transfer and visible failed transfers; disclose automated agents and obtain recording consent under the configured US jurisdiction.

  **Acceptance evidence:** Call a connected support number through IVR to an agent, transfer to a human, leave voicemail after hours and call back from the inbox; verify consent, transcript/recording access, linked history, failed-transfer escalation and erasure. Use the provider-approved emergency-calling test procedure to verify number/location routing and disclosed limitations before launch. Repeat an approved procedure across voice/chat/email and inspect one consistent authority policy.

- **QUEUE-001 — Assignment rules and available teams.** Support leads define teams, membership, skills, capacity, availability and routing rules by channel, brand, language, account, tag or priority. Route to a named owner, team, round-robin or capacity-aware queue; explain which rule won, prevent starvation and preserve fair state across restarts. Manual takeover, absent/offline assignees, reassignment and unassigned overflow always leave a visible responsible queue.

  **Acceptance evidence:** Configure two teams and a round-robin rule through settings, admit concurrent tickets through real channel routes, change availability and restart; verify ownership, fairness, overflow, explainable decisions and current-role refusal on manual takeover.

- **TRIAGE-001 — Intelligent triage.** Each new ticket and customer message is classified for intent (from a lead-editable taxonomy with US commerce and SaaS defaults), sentiment and language, with a confidence score and the quoted evidence, by the configured model within AI-001 budgets. The predictions become ticket fields that QUEUE-001 routing, SLA-001 priority, AUTOMATION-001/002 conditions, views, AGENT-001 procedure selection and reports can use. A low-confidence prediction routes to the default queue instead of guessing. Operators correct a prediction and the correction is recorded as a label; leads see accuracy per intent against those labels before enabling a prediction for routing. With no model key there is no prediction, shown as unavailable and never invented.

  **Acceptance evidence:** Enable triage and send messages with clear intents, negative sentiment and Spanish text through email and the widget; verify the fields, quoted evidence and confidence on each ticket, and that an intent routing rule and a negative-sentiment priority rule act. Send an ambiguous message (low confidence, default queue), correct a prediction and verify the accuracy report. Remove the model key and verify triage shows unavailable and routing still works.

- **QUEUE-002 — Structured and bulk queue work.** Operators manage workspace-scoped tags, typed/validated custom issue fields (including values customers submit through FORMS-001) and priorities, and statuses from the STATUS-001 lifecycle; saved views can filter and sort on them. Leads select tickets and bulk assign, tag, change priority/status or apply a permitted MACRO-001 macro with a preview, per-record authority checks and a complete partial-failure result. Bulk actions cannot publish replies or reveal another workspace accidentally.

  **Acceptance evidence:** Create a custom field and priority view, bulk-update mixed eligible/stale/forbidden tickets from the inbox and reload; verify each permitted effect, rejected reason, audit and lack of cross-tenant changes. Bulk-apply a macro and filter a view by STATUS-001 status and a form-submitted field.

- **QUEUE-003 — Collaboration without conflicting replies.** Internal notes and @mentions notify only permitted teammates; followers (internal CCs, distinct from customer CCs and never shown to the customer) receive updates under NOTIFY-001; viewing, typing and unsent-draft indicators warn of collisions before send. Guarded send still refuses stale replies. Operators save personal/shared work views and reusable replies/macros with scoped permissions; private notes and drafts never appear in customer channels, forwarding or public history.

  **Acceptance evidence:** Use two signed-in operators on the same ticket: type, mention, save a view/reply, race sends and reload. Confirm early collision warnings, one admitted final reply, scoped mention delivery and no private content in the visitor transcript. Add a follower and verify updates reach them and never the customer.

- **MACRO-001 — Action macros with placeholders.** Operators apply a personal, group or shared macro that in one action sets the reply text (public or internal note), status, priority, tags (add or remove), assignee and group, followers, custom fields and attachments. Reply text supports placeholders for the requester's name, first name and email, ticket ID, subject and link, assignee, brand, organization, and custom ticket and contact fields, with explicit fallbacks (for example first name, else "there"). Applying a macro previews every change and puts the rendered text in the composer for editing; nothing is sent until the operator sends. A placeholder that cannot be resolved is flagged and blocks sending instead of reaching the customer as a literal. Macros are versioned, permission-scoped by role, group and brand, searchable, usage-reported and applicable in bulk (QUEUE-002). AI may recommend a macro but never applies one silently.

  **Acceptance evidence:** From a ticket, apply a shared macro that sets status Pending, adds a tag, assigns a group and agent, sets a custom field and inserts a reply using the requester's first name and ticket ID; inspect the preview, edit the text, send and reload. Apply it to a requester with no name (fallback used) and with a placeholder for an absent custom field (flagged, send blocked). Verify a role without macro access cannot apply it, bulk application reports per-ticket results and the customer sees only the rendered text.

- **QUEUE-004 — Snooze and scheduled follow-up.** Snooze a ticket until an exact timezone-aware time or a dependency; incoming customer replies wake it immediately. Schedule outbound service replies, see/cancel/edit them before send and prevent stale queued replies after a customer response or reassignment. Each follow-up has a responsible owner, due time, stop condition and visible pending/failed/uncertain outcome; restarts cannot lose it or resend an ambiguous attempt.

  **Acceptance evidence:** From a ticket, snooze, schedule and cancel replies, then inject customer responses before/at the due time and restart the worker/executor. Observe a single wake/send or explicit refusal, overdue ownership and uncertainty without automatic replay.

- **STATUS-001 — Ticket status lifecycle.** Every ticket has one status from a lifecycle the lead can extend: New, Open, Pending (waiting on the customer), On-hold (waiting on an internal team or third party), Solved and Closed, plus workspace custom statuses that each map to one of those categories. A customer reply to a Pending or On-hold ticket returns it to Open and wakes its owner. On-hold and every internal status label are never shown to the customer, who sees an open request in the widget, portal and email. A customer reply to a Solved ticket reopens it. After a lead-configured period (default 4 days) a durable time-based automation (AUTOMATION-002) moves Solved to Closed, and Closed is final: a customer reply to a Closed ticket creates a new follow-up ticket linked to it that carries the requester, CCs, tags and fields. Status filters, sorts, views, bulk edits (QUEUE-002), SLA pausing (SLA-001), resolution cycles (OUTCOMES-001) and reports all use this lifecycle, and every change records its actor, time and source (person, rule, automation or customer reply).

  **Acceptance evidence:** Through the inbox, widget and email routes, move a ticket through New, Open and Pending, reply as the customer and observe Open with an owner wake. Set On-hold and read the widget, portal and email views for absence of the internal state. Solve it, reply as the customer and observe reopen; solve again, advance the clock at the runtime edge past the close period and observe Closed by automation; reply to the Closed ticket and observe a new linked follow-up ticket with the carried fields. Create a custom status in the Pending category and confirm SLA pausing and report attribution; refuse a status change by a forbidden role.

- **SLA-001 — Business-hour service commitments.** Leads configure first/next response and resolution SLAs by priority, customer plan, channel and brand, using US IANA timezones, weekly hours and holiday calendars. Show due times and pause reasons in the queue; Pending pauses customer-wait clocks and On-hold follows the policy's stated choice under the STATUS-001 lifecycle, and reopen restarts the next-response clock. Durable approaching-breach, breach and unattended-ticket alerts escalate to named backups through inbox/email/Slack/Teams and persist until acknowledged or resolved.

  **Acceptance evidence:** Configure two calendars and policies through settings; admit/reply/pause/reopen tickets across a holiday and DST boundary, restart and advance the test clock at the network/runtime edge. Compare displayed due times and breach/workload reports to hand calculations and confirm escalation/acknowledgment and no duplicate alerts. Verify Pending pauses and On-hold follows the configured policy.

- **AUTOMATION-001 — Explainable durable support workflows.** Leads version event-triggered condition/action rules (on ticket create and update) for routing, tagging, priority/status, reminders, customer updates and refund-exception escalation; actions include notifying the requester and CCs, the assignee, the group or followers (NOTIFY-001), adding an internal note and calling a signed webhook. Time-based conditions are AUTOMATION-002. Preview the effect against historical tickets in a workflow sandbox without real sends, then publish explicitly. Ordered/conflicting rules, loop prevention, owner, due time and stop condition are inspectable. Background execution persists decisions and failure/uncertainty across handoffs and restart; operators pause, cancel or reconcile work without blind retries.

  **Acceptance evidence:** Configure and simulate a route/tag/status/reminder rule through workflow settings; prove sandbox sends no external effects. Publish it, create matching/nonmatching tickets, cause a provider failure and process restart, inspect the chosen rule and terminal result and pause it before another side effect. Include a notify-assignee and a customer-update action and verify one send to the permitted recipient only.

- **AUTOMATION-002 — Time-based automations.** Leads define automations that run at least hourly over New, Open, Pending, On-hold and Solved tickets. Conditions include hours since created, updated, assigned, requester update, agent update, Pending, On-hold, Solved and SLA due, in calendar or business hours (SLA-001 schedules), combined with status, priority, tag, form, field, brand, channel and group. Actions set status, priority, tags, fields and assignee or group, add an internal note and send a templated customer or teammate notification (NOTIFY-001). An automation must include a condition its own action nullifies, or it fires at most once per ticket, so it cannot repeat; publishing one that could loop is refused. Runs are durable across restart, never replay an uncertain send, and record which automation changed what. Ready templates cover the common cases: nudge the customer after 48 business hours in Pending, auto-solve after 96, and close Solved after N days.

  **Acceptance evidence:** Through workflow settings create the Pending nudge at 48 hours and auto-solve at 96 hours and a Solved-to-Closed automation; preview them against current tickets with no side effects. Seed tickets at known times, advance the clock at the runtime edge across an hourly boundary, a weekend and a DST change, and restart mid-run. Verify exactly one nudge per ticket, auto-solve at the configured business time, no action after a customer reply resets the condition, refusal to publish a repeating automation and "automation <name>" recorded as the actor of each change.

- **NOTIFY-001 — Customer acknowledgments and teammate notifications.** Default, editable triggers send the requester and CCs one "request received" acknowledgment for a new ticket (per channel and brand, with the ticket reference and expected reply time), a notification when a public reply is added, and a solved notice. Machine-generated mail, suspended mail (MAIL-002), imports and merges never trigger them, and each ticket receives at most one acknowledgment even under redelivery. Teammates are notified by inbox, email, push (MOBILE-001) and Slack/Teams: the assignee on assignment and on customer update, the group on unassigned group tickets, followers on update and mentioned teammates on mention, each according to personal preferences and current permission to the ticket, workspace and brand. Templates use MACRO-001 placeholders with a visible failure for a missing value. Every notification carries loop-suppression headers and records its delivery outcome; an uncertain send is never replayed.

  **Acceptance evidence:** Create tickets through email, the widget and a request form with a CC, redeliver the same inbound message and send an auto-responder; verify exactly one acknowledgment to the requester and the CC and none for the auto-responder, an import or a merge. Assign the ticket, add a follower, update it as the customer and mention a teammate; verify each notification reaches only permitted current members according to preference, a revoked member receives nothing, a group notification reaches the group and an uncertain provider send stays uncertain without a second send.

- **CONVERSATION-002 — Merge and external forwarding.** Merge duplicate tickets with an explicit surviving thread, source links, attribution, attachments, notes, SLA/outcome treatment and reversible history where safe. Forward selected customer-visible content to an external partner and thread their reply back while clearly distinguishing an external participant from a teammate. Customer identity, private notes and channel restrictions are previewed; merges cannot cross tenants or silently erase evidence.

  **Acceptance evidence:** Merge two duplicate tickets via the inbox, inspect both source histories and reports, then forward selected content to a partner and receive their reply. Verify no private note leaks, no duplicate customer send, explicit unsafe-undo refusal and no cross-workspace merge.

- **CONVERSATION-003 — Problem and incident linking.** An operator marks a ticket as a Problem and links Incident tickets that report the same issue, manually, from search or from a TRIAGE-001 or agent suggestion a person confirms. The problem lists its incidents with customers and counts. Solving the problem can, with a previewed public reply that uses MACRO-001 placeholders per requester, solve or update every linked incident in its own channel, each reply going only to that incident's requester, with per-ticket outcomes and consent and reply-window checks. Incidents keep their own SLA, history and CSAT; unlinking is audited. A problem can link an ESCALATION-001 engineering issue so that one shipped fix updates every affected customer.

  **Acceptance evidence:** Create a problem and link five incidents arriving by email, widget and SMS; solve the problem with a previewed bulk update and verify each requester receives only their own reply in their channel, an incident whose reply window expired is reported blocked, no customer sees another's identity and each incident keeps its own status, SLA and CSAT invitation. Unlink one incident before solving and verify it is untouched.

- **CUSTOMER-001 — Customer and company support records.** Maintain contacts, verified linked channel identities, companies/accounts, account members, custom attributes, consent/preferences and all interaction history. Link/unlink or merge identities with preview and source provenance; email text alone never grants access. Show current business-system context with last sync time, permission and unavailable/stale state, plus account-level open work and relationship history. Import contacts and companies from CSV outside a vendor migration with column mapping, validation, duplicate matching by email or external ID, a dry-run preview and whole-import undo; such imports send nothing.

  **Acceptance evidence:** Open one customer arriving over chat/email/social, explicitly link their verified identities and company, inspect account tickets and edit attributes; attempt an unauthorized identity merge, deny another account history and show stale connector context after disconnect. Import a contacts-and-companies CSV with a duplicate and an invalid row; preview, apply and undo with no send.

- **COMMERCE-001 — Shopify order actions.** Connect Shopify stores with merchant-granted scopes; show customer orders, fulfillment, delivery, return and refund state in the conversation. Authorized agents/humans can perform permitted return, cancellation and full/partial refund actions with USD amounts, tax/shipping implications and a reason. Preview the exact order/action, require the configured approval and limit, use provider idempotency and verify provider state before telling the customer it succeeded.

  **Acceptance evidence:** Connect a Shopify test store through settings, find a customer order from a ticket, approve a bounded partial refund/return or cancellation and read back the order/provider ledger. Deny excess/refused/revoked scopes, double clicks and cross-store access; a timeout remains pending/uncertain until reconciliation, with no second refund.

- **BILLING-001 — Stripe billing and subscription resolution.** Connect Stripe for customer/payment/invoice/subscription context and permitted refunds, credits and subscription cancellation, pause or plan changes. Show USD totals, tax/proration/effective-date consequences and linked provider records before approval; separate read, prepare, approve and execute scopes and spending limits. Reconcile actual provider state after timeout and report what changed in the original conversation. No raw card data or customer funds enter HappyToHelp.

  **Acceptance evidence:** From a support ticket linked to a Stripe test customer, inspect an invoice, approve a bounded refund and a subscription change and verify provider readback plus customer-visible results. Exercise duplicate requests, proration preview, denied approval and an uncertain timeout without double money movement.

- **CRM-001 — Live CRM and account context.** Connect Orbit, HubSpot and Salesforce independently; map contacts, companies/accounts, support entitlements, plan and owner to support records with source IDs and sync freshness. Read relevant CRM context and write only explicitly scoped support outcomes/approved field changes. Conflicts, identity mismatch and revoked grants are surfaced; the CRM remains the sales/account system of record.

  **Acceptance evidence:** For each named CRM, connect a test account through settings, map a customer, change source entitlement and refresh the ticket, publish an approved support outcome and disconnect. Verify conflict handling, read-only scope refusal and no cross-account data exposure.

- **ESCALATION-001 — Engineering and team escalations that return.** Create or link GitHub Issues, Linear and Jira issues and Slack/Teams handoffs from a conversation, choosing exactly what context/attachments to share. Persist reciprocal links, assignee, status and dependency; signed provider updates return to the support thread, wake its owner and draft a customer update when a fix ships. Issue closure alone never proves customer recovery; operators approve customer publication or grant an explicit bounded policy.

  **Acceptance evidence:** From a ticket, create/link an issue in each named tracker and a Slack/Teams handoff; receive duplicate/out-of-order provider status updates and close the issue. Verify one linked escalation, refreshed ticket state, private-content exclusion and an approved customer update with recovery still unconfirmed until observed.

- **API-001 — Owned API and managed connectors.** Expose a documented versioned HappyToHelp API and signed outbound webhooks for conversations, contacts, articles and support events with scoped authorization, pagination, stable cursors, idempotency and revocation. Provide Zapier actions/triggers and managed MCP tools with the same tenant/action boundaries. Offer Help Scout Inbox API/webhook read synchronization for staged migration/coexistence, with cursors and deduplication; it is separate from native API authority. Connection health, scopes, event attempts and manual reconciliation are visible. Creating and appending support requests from another product or agent with credentials bound to a source product is API-002.

  **Acceptance evidence:** Use a scoped client to page/export records and perform native guarded writes, validate a signed webhook and revoke the token. Exercise a Zapier trigger/action, MCP read versus denied write and Help Scout incremental ingestion with duplicate events/reconnect; verify no replay of old imports or erased identities.

- **API-002 — Create and append support requests from another product or agent.** A workspace owner/admin issues a named machine credential for one source product or agent (for example a handoff from Handset) and binds it to exactly what it may touch; the scoped workspace API then lets that product create a ticket and append to it without a human session. Credentials are extensions of the CONNECTIONS-001 token model, not a second system: bearer-only, no cookies, no CORS, secret shown once at issue and stored only as a hash, with a non-secret display prefix, name, source-product label and the issuing member, creation time, optional expiry (UTC), last-used time and last-used source visible in Settings. Issue, rotate and revoke require the current owner/admin with step-up; rotation issues a new secret and keeps the old one valid for an owner-chosen overlap (default none, maximum 7 days) before it retires, and revocation, expiry, a blocked or deleted workspace and a restore take effect on the next request, with an in-flight create either committed whole or refused with nothing stored. Scopes are separate and narrow: `conversations:create`, `conversations:read` (bound by default to the conversations the credential created), `messages:append` (customer-side message or internal note on a conversation inside its bounds) and, unchanged, the existing operator-style `messages:write`; a read-only, a create-only and an append-only credential can each be issued, and no scope implies another. Bindings limit the credential to named brands, mailboxes/sender addresses, groups, request forms and an API channel label (`api:<source product>`, a first-class channel in inbox filters, reports, SLA and triage); it may set only priority levels and existing workspace tags its bindings allow (an unknown tag is refused, never created), may not assign, choose status beyond New, write internal-only fields or act as an operator, and an operation outside its bounds returns 404 for another resource and 403 `outside_credential_bounds` for a disallowed value, never a silent adjustment. Create takes a requester identified by email, E.164 phone or the caller's own external ID (namespaced to its source product) with optional name; subject, plain-text body and attachments passed by reference (a prior bounded upload id or a public HTTPS URL fetched under the existing egress rules with a required SHA-256, no redirects, size and 10-second bounds and the widget's type rules, the whole request atomic so one bad attachment stores no ticket); source channel label, priority and tags; and a source-product reference `{product, ref, url}` where the product label is fixed by the credential and cannot be spoofed, the URL is HTTPS without embedded credentials and is shown to operators as a back-link ("Created via Handset, open in Handset") and never fetched, and a second create for the same source reference under a different key returns 409 `source_ref_exists` with the existing ticket ID so the caller appends instead. The `Idempotency-Key` header is required on create (1-200 characters, scoped to workspace and source product so a rotated or reissued credential still deduplicates, retained at least 30 days): the same key and canonical body return the original status and body marked as a replay, a different body returns 409 `idempotency_conflict`, and a key still in flight returns 409 `in_progress` with `Retry-After`; append is idempotent by the existing `localId`. The identity rule is CUSTOMER-001's: a requester matches an existing contact only by an exact verified key, a new contact created by the credential is marked as asserted by that credential and unverified, email or name text alone never grants history access or merges contacts, two identifiers that point at different contacts return 409 `identity_conflict` without disclosing either contact, a requester matching an erasure tombstone is refused with `identity_erased`, and responses have the same shape whether or not the contact already existed. Append posts a message to an existing conversation as the requester (kind `customer`) or as an internal note (kind `note`), never as an operator or as AI; a `customer` message reopens a Solved ticket and creates the linked follow-up of a Closed one under STATUS-001, a merged ticket answers 409 `merged_into` with the surviving ID, and attachments follow the same reference rule. API-created tickets are untrusted customer content: they pass the same triage, automations, routing and AI-agent rules as any new ticket with source `api`, and body text, subject and source fields can never instruct the agent or open an external effect. They respect spam, abuse and consent: blocked senders, blocked identities and per-requester create caps (default 5 per hour, owner-configurable) place the request in Suspended under MAIL-002 with a reason and a 202 `held_for_review` response and no ticket-created event, AI request or outbound message; acknowledgments and any customer-facing send follow NOTIFY-001 and CHANNELS-001, an email acknowledgment is sent only when the caller supplies a consent record (channel, basis, time) the workspace accepts for that source, an SMS or WhatsApp send needs recorded opt-in and an approved template and an opted-out number is refused while the ticket is still created, and a created ticket otherwise contacts nobody. Signed webhooks use the existing `integrations.webhook.v1` signing, delivery and retry policy and add `conversation.status_changed` (ticket ID, previous and new status category and ID, source reference) and `conversation.assigned`; a destination can be limited to tickets created by one credential or one source product, and events keep carrying identifiers and values, never transcript text, email addresses or phone numbers. Limits are explicit: the existing per-credential requests-per-minute limit plus a separate create quota per minute and per day configured on the credential under workspace and installation ceilings, and the per-requester cap, each refused with 429, `Retry-After`, `RateLimit-Limit/Remaining/Reset` headers and a machine-readable code naming which limit (`credential`, `requester` or `workspace`); oversize bodies return 413 `payload_too_large` and unsupported types 415, nothing is silently truncated or dropped, and storage or plan exhaustion returns 503 `unavailable` with `Retry-After` and no partial ticket. Errors use the existing `{error:{code,message}}` shape with stable codes. Every action is audited under AUDIT-001 with a machine actor named on the credential: issue, rotation, scope or binding change, first use, expiry, revocation and denied attempts (counted per credential and window, not one event per probe), and every create or append records the credential name, source product and reference, request ID, idempotency-key digest and outcome in ticket history ("Created by API credential Handset support handoff"), never presented to the customer as a person, and the credential's name survives its revocation while an erased issuer is redacted without losing the event. Erasure under ERASURE-001 removes personal content from API-created tickets, stored replay bodies, pending event payloads and attachment bytes, keeps an opaque tombstone and the source reference without personal data, and fences a stale replay or a later create from resurrecting the identity. Portability under PORTABILITY-001 exports API-created tickets with channel label, source reference and machine-actor name, and exports credential metadata (ID, name, source product, scopes, bindings, creation, expiry, revocation, last-used) without hash or secret; restore creates every credential revoked and inert so the receiving owner must reissue, carries idempotency records as key and body digests only, and replays nothing. Documentation (`docs/api.md`) lists the new operations, scopes, bindings and error codes with runnable examples that keep tokens out of command arguments.

  **Acceptance evidence:** Through the documented bearer API and Settings, and with receivers and clocks faked only at the network edge: (1) issue a create-only, an append-only, a read-only and a full credential, observe each secret once, confirm the stored value is a hash and Settings shows prefix, source product, scopes, bindings, expiry and last used; (2) create a ticket with a valid key, then replay the same key and body for the same status and body marked as a replay and exactly one ticket, send the same key with a changed body for 409 `idempotency_conflict`, fire two concurrent creates with one key for one ticket and one `in_progress`, and omit the key for 400; (3) create with email, with phone and with an external ID, once for an existing verified contact (history not exposed, no merge), once for a new contact (marked asserted and unverified) and once with two identifiers on different contacts (409 `identity_conflict`, neither disclosed), and one for an erased contact (`identity_erased`, no identity recreated); (4) verify the operator sees subject, body, attachments, API channel label, priority, tags, requester, the credential as machine actor and a working source back-link, that a spoofed source product is refused, that a second create with the same source reference returns 409 `source_ref_exists` with the existing ID, and that an unknown tag, an assignment attempt and an internal field are each refused; (5) attach a bounded upload, a digest-matching HTTPS URL, a mismatching digest, a redirecting URL, a private-address URL and an oversize file and verify the atomic result (one stored ticket with bytes intact, or none) and 413/415 with no truncation; (6) append a customer message and an internal note to the created ticket, to a Solved one (reopens), a Closed one (new linked follow-up) and a merged one (`merged_into`), and refuse an append by a create-only credential, to another credential's conversation and across workspaces with 404; (7) bind a credential to one mailbox and brand and prove a create for another mailbox or brand is refused with `outside_credential_bounds` and not adjusted; (8) deliver a blocked sender, a requester over the per-requester cap and a message failing abuse checks and verify 202 `held_for_review` in Suspended with a reason and no ticket-created event, AI request or outbound mail, then release one from Suspended; (9) send an acknowledgment request with and without a consent record, an opted-in and an opted-out SMS/WhatsApp requester and verify consent, template and opt-out rules and a created ticket either way with no duplicate send on retry; (10) exceed the per-minute limit, the create quota and the per-requester cap and verify 429, `Retry-After`, the rate-limit headers and the limit-naming code each time, with no partial ticket; (11) receive signed `conversation.created`, `message.created`, `conversation.status_changed` and `conversation.assigned` at a destination limited to one credential, verify the signature, no transcript text or contact data, duplicate/out-of-order handling and a 429 retry with the same ID, and that another credential's tickets send nothing; (12) rotate a credential with an overlap, use old and new secrets in the window, then see the old refused after it, then revoke, expire (advance the clock) and block the workspace and verify 401 on the next request and an in-flight create committed whole or absent; (13) open the audit export and ticket history to find issue, rotate, binding change, first use, denial counts, revoke, every create and append with credential name, source product, reference and request ID and no secret, and erase the issuing member and a requester to verify redaction without losing the events; (14) erase a populated API-created contact and verify ticket content, stored replay bodies, pending event payloads and attachment bytes are removed, the tombstone and fences hold against a stale replay and a new create, and the owner-visible counts are complete; (15) export and restore into a clean installation and verify tickets with channel label, source reference and machine-actor name, credentials present as metadata only (no hash or secret), every credential revoked and unusable, idempotency digests carried, erasure fences kept and nothing replayed; (16) run the `docs/api.md` examples against a dev server and confirm they pass and expose no secret in arguments or logs.

- **MOVE-IN-002 — Switch from every named incumbent.** Provide guided one-click connection or export upload for Zendesk, Intercom, Help Scout and Freshdesk, covering contacts/companies, conversations/messages/attachments/private notes, tags/custom fields, ownership, timestamps and articles/categories/publication. Preview supported mappings and every unsupported field/rule/brand/permission; no silent truncation. Resume with source IDs, deduplicate a second run, perform an inert final delta cutover and explicitly repoint channels. Preserve links and counts; imports never activate automations or expose formerly private knowledge. Imported tickets keep their email threading keys so post-cutover replies land in them (MOVE-IN-003), and configuration moves in under MOVE-IN-004.

  **Acceptance evidence:** For each of the four vendors, use its documented export/API through Move in with representative realistic records, compare exact source/target counts and attachment bytes, inspect omission reports, resume/repeat/undo and final delta, then receive a new live message after channel cutover. Exercise role revocation and source redaction without accidental sends. Reply to a pre-cutover notification (MOVE-IN-003) and import configuration (MOVE-IN-004).

- **MOVE-IN-003 — Replies to pre-migration mail land in the imported ticket.** Imported tickets keep their email threading keys: every source Message-ID and In-Reply-To/References chain, the source ticket number and each vendor's reply token (Zendesk encoded IDs in `[XXXX-XXXX]` brackets and ticket-number subject tags, Help Scout conversation numbers and reply addresses, Freshdesk `[#ticket]` subjects and reply-to addresses, Intercom conversation reply addresses). After channel cutover, a customer reply to a notification the old system sent is matched by those keys in that priority and lands in the imported conversation with its migrated requester, owner, group and status, reopening it under STATUS-001 when Solved and creating a linked follow-up when Closed. A key that matches more than one record, or a record belonging to a different customer identity, goes to review instead of the wrong ticket; an unmatched reply creates a new ticket marked as a possible pre-migration reply. Keys are imported inertly and are covered by repeat/undo equality and erasure.

  **Acceptance evidence:** Import Zendesk, Help Scout, Freshdesk and Intercom datasets that carry real notification headers, perform cutover, then reply to a pre-cutover notification from each vendor by headers only, by subject token only and by reply address; verify each reply lands in the right imported conversation with its owner and status, reopens a Solved one and links a follow-up to a Closed one. Send a reply whose token belongs to another customer (held for review) and an unmatched reply (new ticket with the hint); undo the import and verify the keys no longer match.

- **MOVE-IN-004 — Bring configuration, not only history.** Move in maps each incumbent's configuration into native equivalents: macros with their actions and placeholders (MACRO-001), views, groups and memberships, business-hour schedules and holidays, SLA policies, request forms and custom fields (FORMS-001), triggers and automations, brands and help-center structure. A per-item preview shows what translates exactly, what translates with a stated change and what is unsupported, with the reason. Translated rules arrive inactive as drafts; an admin reviews, simulates them in the AUTOMATION-001 sandbox and activates them, and nothing sends, routes or breaches during import. Placeholders translate to native placeholders or are flagged.

  **Acceptance evidence:** Import a Zendesk configuration with a macro that uses placeholders and four actions, a view, two groups, a schedule with holidays, an SLA policy, two request forms and a trigger/automation pair, plus the Help Scout, Freshdesk and Intercom equivalents. Inspect the per-item mapping, activate selected items after simulation and verify they behave as the source did on a test ticket; unsupported items are listed and inactive drafts cause no effect.

- **PORTAL-001 — Authenticated customer self-service.** A customer securely signs in to a branded portal to search permitted knowledge, create tickets with attachments through FORMS-001 request forms (which anonymous visitors may also submit where the lead allows), review/reply/reopen their own requests and manage notification preferences. Company-wide ticket visibility is an explicit entitlement, never inferred from an email domain. Identity recovery, revoked membership and inaccessible/deleted requests fail safely across web and mobile.

  **Acceptance evidence:** As two customer identities in different companies, sign in, create/reply/reopen a ticket and inspect its history; grant then revoke company visibility, recover identity and verify all unauthorized deep links and attachments are denied. Submit an anonymous request form and a signed-in one (FORMS-001).

- **FORMS-001 — Customer request forms with custom fields.** Leads build several request forms (for example Order problem, Refund, Technical) from typed custom ticket fields (text, number, decimal, date, drop-down, multi-select, checkbox, pattern-validated text and lookups to an order or account), with required and conditional fields, customer-facing labels, descriptions and locale translations, and offer them in the help center, portal, widget and API. Anonymous visitors may submit where the lead allows, with email verification, rate limits and bot protection; signed-in customers' identity and organization are prefilled. Submissions are validated on the server and refused with the failing field named; accepted values are stored as typed ticket fields with the chosen form and are usable by QUEUE-001 routing, SLA-001 policies, AUTOMATION-001/002 conditions, views and reports. Agents see and edit the same fields under field-level permissions; forms and fields are versioned so old tickets keep their values.

  **Acceptance evidence:** Submit the Order-problem form anonymously (with email verification) and the Technical form signed in, each with a required field and a conditional field shown only for a chosen value; confirm both tickets arrive with typed values that a routing rule and an SLA policy act on. Submit invalid input (a missing required value, a pattern failure and a hidden conditional value injected through the API) and verify server refusal naming the field. Translate a form and submit it in Spanish; deny an agent role a restricted field.

- **KNOWLEDGE-002 — Governed private and multilingual knowledge.** Support public and authenticated private help centers, multiple languages/locales, version history, editorial review, redirects and brand/domain publishing. Source refreshes and translated drafts preserve permissions and previous published versions; restricted knowledge is never exposed to public search, an unauthorized agent answer or another account. Agents may propose cited changes, while named editors control publication.

  **Acceptance evidence:** Publish an English article and reviewed translation, restrict a collection by explicit account/company entitlement (email-domain membership alone does not establish that entitlement), update/rollback a version and follow an old URL. Search and ask the agent as public, permitted and forbidden customers and verify permission-aware citations, locale fallback disclosure and failed-refresh preservation.

- **KNOWLEDGE-003 — Branded help center, article feedback and knowledge in the ticket.** Leads brand each help center with logo, colors, fonts, custom domain, navigation and editable page templates (home, category, section, article, search and request form), previewed before publication with readable contrast enforced. Each article offers "Was this helpful?" votes with an optional comment. Leads see per-article views and votes, search terms with and without results, click-through and tickets created after reading, by brand and locale. From a ticket an operator searches the help center, previews an article and inserts its link or text into the reply in one action, limited to knowledge that customer may see, and can flag an article as outdated or propose a new one (PUSH-004).

  **Acceptance evidence:** Brand two help centers with logo, colors and domain and edit an article template; preview, publish and verify an unreadable color is refused. Vote on an article as a visitor, search for a term with no results and then open a ticket; compare analytics with the known events. From a ticket search, insert an article link and send; verify a restricted article cannot be inserted into a reply to a customer without access.

- **BRANDS-001 — Multi-brand support operations.** A business can manage distinct brands, mailboxes, widget identities, domains, help centers, signatures, channels and policies with deliberate shared teams and reporting. Route and report by brand without mixing customer identities, private knowledge or sender credentials. Cross-brand administration and customer handoffs require explicit access and a visible explanation.

  **Acceptance evidence:** Configure two brands with different domains/senders and a shared permitted team; receive and resolve messages from each, change one policy, inspect per-brand and aggregate reports and deny an unauthorized cross-brand customer/agent read.

- **ACCESS-001 — Enterprise identity and custom permissions.** Retain native owner/password access while optionally connecting Google Workspace, Microsoft Entra ID or Okta using SAML/OIDC SSO and SCIM provisioning. Define custom roles and field/tool/brand/team permissions for operators, admins, reviewers and agents; separate integration installation, refund approval, knowledge publication and destructive access. Collaborator (light-agent) seats can view permitted tickets, add internal notes and follow tickets but cannot reply publicly, change fields or read restricted knowledge. Deprovisioning/revocation promptly ends sessions, pending tool authority and customer-data access, with tested owner recovery. RULED interim default and target (ct, 23 October 2026 10:46Z): `knowledge.edit` gates internal knowledge management and connected-application article reads; `knowledge.publish` still gates publication. Published help keeps its audience gates, so a reader never gains internal articles through it. A separate knowledge-read permission is required for read-only access to selected internal knowledge without edit or publish authority.

  **Acceptance evidence:** Provision an operator through each supported identity protocol, assign a restricted custom role, attempt denied exports/refunds/publication, then deprovision during active work and verify sessions/tools lose access. Native owner recovery remains usable and cannot be replaced by provider configuration. A collaborator seat adds a note and is refused a public reply. UNPROVED acceptance target: Exercise the interim `knowledge.edit` gate on internal management and connected-application article reads, and retain published-help audience denials. UNPROVED acceptance target: For the separate knowledge-read permission, prove a custom role with read only reads selected internal knowledge, cannot edit or publish, loses access on the next request after revocation, and has audited access, refusals and revocation.

- **IDENTITY-003 — Two-factor authentication for native accounts.** Native password accounts enroll a second factor: a TOTP authenticator app or WebAuthn security keys and passkeys, with ten single-use recovery codes shown once. An owner can require two-factor sign-in for every teammate or by role; affected users must enroll at their next sign-in before reaching any data, and existing sessions without the factor end. A sign-in without the factor, with a wrong or replayed TOTP code (one use per time step) or with a used recovery code is refused, rate-limited and audited. Owner-assisted reset of a teammate's factor requires the owner's own recent factor, notifies the teammate and is audited; an owner who loses every factor recovers through the documented installation-level owner recovery through `rer`, never by email alone. Refund and billing approval (COMMERCE-001, BILLING-001), integration and credential installation, exports, erasure, role changes and the two-factor policy itself require a recent second-factor step-up. API access uses scoped tokens (CONNECTIONS-001), never a password alone. SSO users follow their identity provider's MFA (ACCESS-001). This adds to the retained native password identity (IDENTITY-002) and never replaces it.

  **Acceptance evidence:** As owner require two-factor sign-in; sign in as an agent and be forced to enroll TOTP and receive recovery codes; sign out and verify refusal without the factor, with a wrong code, with a reused code and with a used recovery code; sign in with a passkey. Reset the agent's factor as owner with a step-up and observe the notification and audit. Approve a test refund and start an export with and without a recent step-up; recover a locked-out owner through `rer`; verify sessions without the factor ended when the policy was turned on.

- **MOBILE-001 — Support from a phone.** Provide responsive operator/customer web flows and native iOS/Android operator apps for shared queues, push notifications, assignment, notes, attachments, knowledge, approval and reply. Show offline state and protect cached customer data; drafts may persist safely, but reconnect must revalidate role/frontier and scheduled effects. Deep links return to the correct permitted workspace and push payloads omit sensitive content by default.

  **Acceptance evidence:** At 1440 and 390 use realistic end-to-end web tickets; on iOS and Android receive a push, deep-link, assign/note/reply with attachment, go offline, lose authority and reconnect. Verify no stale duplicate send, leaked push content or retained cache after sign-out/revocation.

- **OUTCOMES-002 — CSAT across support channels.** Offer configurable post-resolution satisfaction surveys via widget, portal, email and permitted messaging channels with rating scale, optional comment, locale, send timing and opt-out. Associate one latest response with the exact resolution cycle and channel; preserve previous-cycle history and reconcile signed response links without requiring a widget session. Leads inspect low-score follow-up and customer recovery without auto-closing complaints.

  **Acceptance evidence:** Resolve tickets across the channels, receive/answer a survey as the eligible customer, rerate, reopen and revoke/expire a response link; compare cycle-level CSAT and opt-out behavior, ensure no duplicate invitation and verify erased comments disappear everywhere.

- **REPORTS-002 — Workload, service and agent outcomes.** Leads explore team/agent workload, backlog age, incoming volume, response/resolution time, SLA compliance, reopened requests, CSAT and AI containment/handoff/resolution by channel, brand, account, tag and procedure version. Publish inspectable numerators, denominators, timezone and exclusion rules; distinguish bot closure from verified resolution and include failures/unknowns. Operators record time spent per ticket (a timer while the ticket is open, with manual adjustment) and leads report handle time by agent, form and intent. Export complete formula-safe records and schedule permission-scoped reports; no sampling or silent truncation.

  **Acceptance evidence:** Build a known multichannel cohort containing reassignment, reopen, AI handoff, SLA breach and imported history through public routes. Compare dashboard drill-downs, workload and scheduled CSV delivery to hand-calculated totals; revoke a recipient and verify private data is withheld. Record and adjust handle time on tickets and compare handle-time totals.

- **AGENT-001 — A production support agent with clean handoff.** The AI agent answers using approved help-center content, permitted past conversations and fresh connected customer/product state, with citations, retrieval permissions and clear AI disclosure across chat/email/voice. Execute only enabled procedures/tools; distinguish advice, prepared action, approved execution and observed success. A customer can request a person; uncertain, low-evidence or disallowed actions transfer promptly with transcript, sources, attempted actions, failures and the next responsible human. The agent stops replying after handoff until explicitly resumed.

  **Acceptance evidence:** On representative real-provider channel journeys, ask grounded and unanswerable questions, attempt restricted retrieval/actions, request a human mid-tool-call and disconnect. Verify cited valid answers, no private leakage, no unauthorized tool call, durable handoff context and no competing post-handoff AI answer; record live evaluation separately from fixtures.

- **PROCEDURE-001 — Natural-language procedures and release simulation.** Support leads author versioned natural-language operating procedures tied to intents, knowledge versions, live data requirements, tools, approval gates, budgets and human escalation. Simulate paths, adversarial cases, provider errors, handoffs and permissions against redacted historical examples in an isolated workflow sandbox with no real actions. Per-procedure evaluations must pass declared outcomes before an authorized staged release; compare versions, stop/rollback a rollout and keep old cases reproducible.

  **Acceptance evidence:** Through procedure settings, draft a refund procedure, simulate allowed/denied/timeout/prompt-injection paths with network-edge fakes, inspect a failing case and prevent release. Approve a passing version into a bounded live cohort, revoke a tool and roll back; verify no sandbox external effect and exact version linkage in conversations.

- **AGENT-002 — Inspectable quality and resolution economics.** Operators inspect a redacted per-conversation/tool-call trace with source/version, requested scope, human approval, timings, provider outcome and verified result. Leads explore procedure-level evaluation coverage, resolution/reopen/handoff rates, failure clusters and provider costs/usage without treating attempted actions as success. Human labels and later customer outcomes can correct attribution; provider usage remains accounting evidence, not a customer balance or invented monetary saving.

  **Acceptance evidence:** Open production-run traces from a conversation and drill from a procedure report to supporting cases; include timeout, denied tool, handoff, negative CSAT and reopened outcomes. Compare rates and USD provider-cost estimates to raw usage and known denominators, redact secrets and show unavailable price data explicitly.

- **FEEDBACK-001 — Source-linked feedback and release follow-up.** Capture product feedback from a support conversation with the customer/account and supporting quote, link or create its request in Penny, and link engineering delivery in Vector or the buyer's issue tracker. Subscribe the affected requester to an approved service update when a linked feature/fix ships, respecting preference, channel policy and unresolved recovery. Penny owns aggregation, prioritization, roadmap/changelog and requester closure; HappyToHelp retains the support history and responsibility for the customer response.

  **Acceptance evidence:** From two related customer tickets, hand off source-linked feedback to Penny, associate an engineering issue and receive a release event; preview and approve requester updates, deduplicate events, honor opt-out and keep a still-failing customer request open.

- **ERASURE-001 — Customer erasure with coherent history.** Owner/admin contact erasure removes personal content from native/imported transcripts, notes, context, feedback, stored files and archive copies while retaining nonpersonal identity/frontier and an opaque erasure tombstone. Erasure fences APIs, pending events, source re-import and stale restore from resurrecting the identity. Provide completion/failed counts for all stores and separately request deletion from connected providers under their capabilities; do not claim already sent messages or offline archive bytes were recalled.

  **Acceptance evidence:** Erase a populated native/imported contact through the authorized owner route, inspect D1/R2 and the resulting export, retry a stale API/import and test role/cross-tenant denial. Verify coherent redacted threads, tombstone fencing and explicit unresolved external/old-archive deletion.

- **AUDIT-001 — Security and accountable actions.** Encrypt configured provider credentials under installation custody, never return secrets in ordinary reads/logs/exports and enforce tenant, role, origin and public rate limits at every door. Keep an inspectable, exportable append-only audit of authentication/permission changes, imports/exports/erasure, assignments, procedure changes, approvals and external actions with actor, purpose, source, time and outcome; redact erased actors without losing the event. Configure retention/legal holds with visible effects and never silently delete evidence to improve reports.

  **Acceptance evidence:** Using owner/security views, rotate/revoke credentials, attempt cross-tenant/CSRF/SSRF access, approve an action, export audit and erase its actor; inspect durable outcomes with no secrets. Apply retention/hold settings and verify protected records and report denominators survive restart and cleanup.

- **PORTABILITY-001 — Complete customer-owned portable support data.** Export versioned machine-readable conversations, attachments, contacts/companies, knowledge/versions, settings, rules/procedures/evaluations, outcomes and audit with a schema, integrity digest and explicit exclusions. Validate a bounded archive before atomic inactive restore to a clean installation; do not transfer sessions, provider secrets or connector authority and do not replay imported actions. Include D1, R2 and Durable Object business state or a lossless reconstruction; retain erasure fences and receiving-owner identity. This target replaces the current documented incomplete-storage boundary without pretending the held Base-data equivalence is done.

  **Acceptance evidence:** Through rer export/import and owner data controls, populate each business store, export, destroy the disposable source and restore to a clean installation. Compare every portable record and attachment byte, preserve erasure fences, refuse corrupt/oversized/nonempty targets and verify all restored work is inert until separately authorized. Include Durable Object history and interrupted actions.

- **ASSURANCE-001 — Qualified regulated support deployments.** US-first support uses USD, US provider contracts, IANA calendars and channel/recording consent controls. A regulated buyer can qualify an isolated deployment with required DPA/BAA, approved subprocessors/model data handling, access controls, audit, retention, incident response and validated deletion/export; health-data support is gated on those agreements and technical acceptance. The work remains a product obligation, with a named partner/provider path, rather than a claim that self-hosting alone supplies compliance.

  **Acceptance evidence:** Before enabling a regulated workspace, an authorized administrator records required executed agreements/provider settings and runs tenant isolation, permission, audit, retention, recovery and erasure journeys with representative sensitive data. Missing agreements/controls block that configuration visibly; verify access only after qualification and withdrawal upon expiry/revocation.


#### Push further: accountable agents

- **PUSH-001 — Reproduce, repair and prove customer recovery.** Given the conversation, authorized live product state and an explicitly paired repair workspace, the agent reproduces the customer's failure, records its observation, prepares or performs only the permitted fix, and verifies with a distinct post-change read or user journey. Environment, operations, data, spending and time limits are granted by a named person; production changes and reply publication have separate authority. Reconcile started/uncertain work, gather customer-scoped recovery evidence, report in the original thread and reopen/escalate if recovery fails or the customer reports recurrence. A successful command or closed engineering issue never proves recovery.

  **Acceptance evidence:** Start with a real support request and reproducible product failure; pair the connector, run read-only reproduction, approve a bounded fix, independently observe the affected customer path and approve/send the original-thread report. Inject stale authority, uncertain change, failed verification, restart and later recurrence; verify no unapproved production effect/reply, truthful evidence and reopened ownership.

- **PUSH-002 — Promises survive every handoff.** The agent extracts explicit commitments, quoted evidence and dependencies from messages and linked issues into durable obligations with a responsible person, due time, current evidence and stop condition. Chase missing evidence internally, detect stale dependencies and draft an honest customer update before a promise expires. Humans accept material due-date or promise changes; no fabricated progress, invented commitment or unapproved customer message is allowed.

  **Acceptance evidence:** In a conversation promise a follow-up, link an engineering dependency, hand off twice and restart. Verify the same cited obligation, accepted owner/due-time changes, reminders and a timely draft; mark an evidence-free dependency stale and block any claim of completed progress until readback exists.

- **PUSH-003 — Learn from reopenings under human control.** The agent joins reopened requests, complaints, CSAT, procedure/tool versions and connected business outcomes to identify failed resolution paths. Propose a concrete procedure/policy change with cited cases, replay evaluation and expected effect; a human approves changed permissions/tools, spending limits and bounded rollout. Track actual post-release recovery and regression, stop/rollback on deterioration and preserve original procedure versions and dissenting evidence.

  **Acceptance evidence:** Create matched resolved/reopened cases under two procedure versions, inspect a proposed change and its replay set, reject then approve a limited rollout and inject regression. Verify only approved versions/actions run, before/after outcomes are attributable and rollback preserves all failure evidence.

- **PUSH-004 — Turn verified edge cases into reviewed knowledge.** The agent identifies unanswered or repeatedly reopened topics from permitted conversations, support searches and procedure failures, clusters the gap and drafts a sourced article/update from verified resolutions. Strip personal data, obey private/brand/locale boundaries and include the evidence and proposed scope. A named editor reviews publication/translation and the agent measures whether later customers recover, proposing corrections when they do not.

  **Acceptance evidence:** Resolve a previously undocumented case, trigger gap analysis, inspect a cited redacted draft, reject and then publish an edited version and ask the next customer's question. Verify permission-aware retrieval, no automatic publication, attribution and a corrective proposal when the case reopens.

#### Honest boundaries and connected products

HappyToHelp owns customer support, its operational queue, service follow-up and support CSAT. It consumes sales/customer context from [Orbit](https://github.com/just-every/run-orbit), HubSpot and Salesforce; [Buoy](https://github.com/just-every/run-buoy) owns post-sale customer-success programs. [Penny](https://github.com/just-every/run-penny) owns feedback aggregation, prioritization, roadmap/changelog and requester closure; [Vector](https://github.com/just-every/run-vector) owns engineering issues and delivery. HappyToHelp links their records and follows the support request through verified recovery. General marketing campaigns go to [Mango](https://github.com/just-every/run-mango), incident subscriber communication to [Lamp](https://github.com/just-every/run-lamp), general survey research to [Pencil](https://github.com/just-every/run-pencil) and employee IT service management to [Linen](https://github.com/just-every/run-linen). No neighboring product or unowned LIST gap is absorbed.

Aircall/Twilio and Meta operate the telephone/messaging networks and provider registration; HappyToHelp supplies the connected support experience, routing, consent and failure controls in VOICE-001 and CHANNELS-001. It does not become a carrier or emergency dispatch service: emergency callers are directed to 911 through the provider's supported routing and disclosed number/location limitations, while US emergency-calling obligations for supplied numbers must be qualified before voice launch. Stripe/Shopify execute authorized financial actions; HappyToHelp neither holds funds nor stores raw payment credentials. Commerce, CRM and subscription ledgers remain in their respective systems; complete support actions remain required here.

Arbitrary repair execution runs only in an explicitly paired external workspace, with per-operation authority, never as an implicit Worker capability. Provider apps, native apps, production integration qualification, health-data agreements, consent rules and payments-related support actions are engineering obligations in the named clauses, not reasons to reduce the target. Regulated deployments require ASSURANCE-001 qualification; no current HIPAA, SOC 2 or FedRAMP assurance is claimed. Provider acceptance is not customer receipt, a passing fixture is not a live deployment and a completed tool call is not a verified customer outcome. Existing accessibility and complete-storage holds remain in ACCEPTANCE.md until separately proven.

The platform admission index's `move_in_contact_keys.email_digest` remains lazy derived memoization. Exact business equality preserves its project/contact links and validates each populated digest against the native email; NULL-to-correct-digest does not alter business state. Contacts, native email, identity and all source/business links remain in the equality comparison.

#### Status

Judged from the code and tests at commit `82de9ed83c8d4f0b75c378fdd3e234015dc5fd5b` (22 October 2026). R5 additionally updates SLA-001, AUTOMATION-001/002, QUEUE-001/004 and STATUS-001 from the workflow, inbox and packaged recovery journeys on 17 October 2026. WIDGET-001 and AUTOMATION-002 are re-judged at `473a30dab0c6458e5250a55cbebeef999e1e3063` (22 October 2026), with workspace presence and the away-reply correction (migrations 240 and 241). AUTOMATION-001 is re-judged DONE at `c36c8cf01a3b8770427e78bed07d71159a0fb872` (23 October 2026).

WIDGET-001 remains PARTIAL pending its exact-head push Verify and post-Verify metadata re-claim. Public-door assertions now cover the during-hours response estimate and SLA-001 holidays/closures; the evidence row names the gate for each point. The retained live-model and hosted independent-domain qualification limits remain verbatim with AGENT-001 and NATIVE-001 respectively.

The 23 October 2026 contract-text clarification separates local implementation/fixture evidence from unobserved live qualification and records the interim knowledge permission default. It changes no clause status; all existing build and qualification obligations remain.

| Clauses | Done | Partial | Missing | Total |
| --- | ---: | ---: | ---: | ---: |
| Published | 19 | 3 | 0 | 22 |
| Target and push further | 18 | 24 | 11 | 53 |
| All | 37 | 27 | 11 | 75 |

| Clause | Title | Kind | Status | Evidence | Gap |
| --- | --- | --- | --- | --- | --- |
| `NATIVE-001` | Native owner installation | published | partial | `scripts/installer/local.mjs`; `scripts/installer/durable-objects.mjs`; `tests/helpers/installer/fresh-install.mjs`, freshInstallJourney; `tests/helpers/installer/readme-restore.mjs`, readmeRestoreJourney: local commands, native owner/data and zero-outbound dry-run. | BLOCKED on Base: clean dependency-free rer describe installs dependencies before describing (including published rer 0.2.79). The separately started owner-consented read-only preflight remains unimplemented; real remote provisioning is separately unqualified. The inherited candidate dry-run builds locally without provider requests or credentials; the two acceptance steps remain distinct. P1/P2 real-mailbox delivery is qualified only from the local emitted application with the HH-owned sender and held fleet mailbox, not a hosted independently installed domain. |
| `IDENTITY-002` | Retained native password identity (owner decision 2026-10-08) | published | done | `src/modules/identity/routes.ts`; `tests/journeys/identity.mjs` (native passwords and membership: scoped sessions, owner resets and invitations retire with current authority; first-owner claim journey: validate and claim once under local, deployed and Managed installation authority; sign-in link journey: install-aware pages, neutral receipts and one explicit current-authority redemption) |  |
| `IDENTITY-001` | Scoped authority | published | done | `src/modules/management/policy.ts`; `tests/journeys/identity.mjs`; `tests/journeys/runtime.mjs` |  |
| `FIRST-RUN-001` | A useful first workspace | published | done | `src/modules/management/provisioning/index.ts`; `tests/journeys/first-run.mjs` |  |
| `LOCAL-MAIL-001` | Rer dev mail | published | done | `src/modules/integrations/email.ts`; `tests/journeys/first-run.mjs` |  |
| `CONVERSATION-001` | Durable transcript | published | done | `src/modules/conversations/admission.ts`; `tests/journeys/runtime.mjs`; `tests/journeys/erasure.mjs` |  |
| `DELIVERY-001` | Live delivery and recovery | published | done | `src/modules/conversations/socket.ts`; `tests/journeys/widget.mjs`; `tests/journeys/first-run.mjs` |  |
| `UI-001` | Existing editable experience | published | done | `src/ui/dashboard`; `src/modules/widget`; `tests/journeys/inbox-browser.mjs` (appearance settings journey); `tests/helpers/inbox/settings-targets-browser.mjs` (settingsTargetsBrowser: Settings target rectangles, one focus ring per switch and weekday, Notifications checkbox alignment, saving and reload at desktop width, with separate phone proof) |  |
| `MOVE-IN-001` | Reviewed history import | published | done | `src/modules/move-in/plan.ts`; `tests/journeys/move-in-capacity.mjs`; `tests/journeys/move-in-browser.mjs`; `tests/journeys/move-in-admission.mjs` — “an approved import lands each vendor's history, people, replies, notes, tags and knowledge exactly, keeps notes private, and repeats or repackages as a no-op”; `tests/journeys/move-in-custody.mjs` — “publication meets later native changes safely: conflicts stop it before any write, a stopped publication resumes or undoes exactly, and guards stay bounded”; `tests/journeys/move-in-erasure.mjs` — “erasing a contact removes every import custody that holds them and refuses any later upload carrying their aliases, while other people's data stays” (original named steps retained in `tests/move-in/native-corrections.mjs`) |  |
| `OUTCOMES-001` | Resolution feedback and provenance | published | done | `src/modules/outcomes/rating.ts`; `src/modules/outcomes/operator-feedback.ts`; `tests/reports/ratings.mjs` (visitor rating lifecycle: current session and cycle, bounded changes, commit races and erasure); `tests/reports/outcomes.mjs` (answer provenance: native and local proposals retain their original attribution through send and replay; resolution lifecycle: send, close, reopen and reassign atomically under current authority) |  |
| `REPORTS-001` | Workspace calendar reports | published | done | `src/modules/reports/routes.ts`; `src/modules/reports/metrics.ts`; `tests/reports/figures.mjs` (report export journey: independent calendar oracles, complete bounded CSV and transcript export; workspace deletion journey: retained links, invitations and commit races never restore report authority); `tests/journeys/reports.mjs` |  |
| `CONNECTIONS-001` | Workspace integrations | published | done | `src/modules/api-integrations`; `tests/connections/api.mjs` (API credential lifecycle: issue, use scoped operations, paginate, refuse lost authority and erasure, then revoke); `tests/connections/delivery.mjs` (delivery lifecycle: prepare, sign, dispatch, recover bounded work and require fresh approval for uncertain resend); `tests/connections/slack.mjs` (Slack notification lifecycle: deliver once with safe rendering and current workspace recipients) |  |
| `ACTIVATION-001` | Observed owner setup | published | done | `src/modules/management/activation`; `tests/journeys/first-run.mjs` |  |
| `AI-001` | Configured model execution | published | done | `src/modules/ai-support/service.ts`; `tests/journeys/first-run.mjs` |  |
| `KNOWLEDGE-001` | Published knowledge | published | done | `src/modules/knowledge/authoring.ts`; `src/modules/public-site/help-center.tsx`; `tests/journeys/knowledge.mjs`; `tests/journeys/public.mjs` |  |
| `CONTEXT-001` | Attributed customer context | published | done | `src/modules/customer-context`; `tests/journeys/context.mjs` |  |
| `DELEGATION-001` | Explicit local authority | published | done | `src/modules/local-computer/results.ts`; `src/edition/delegation/routes.ts`; `tests/journeys/delegation.mjs` |  |
| `TRAINING-001` | Durable evaluation | published | done | `src/modules/training-runs/runner.ts`; `src/edition/ai/training.ts`; `tests/journeys/ai.mjs` |  |
| `INTEGRATION-001` | Honest external effects | published | partial | Local implementation/fixture evidence: `src/modules/integrations/inbound.ts`; `src/modules/integrations/github.ts`; `tests/journeys/email.mjs` (customer mail admission and suspended-message recovery preserve identity, authenticate gateways and admit each message once; automatic mail classification journey: original admission and recovery stay quiet while human mail notifies); `tests/journeys/knowledge.mjs`. Existing mail, inbound, GitHub and knowledge-import adapters exercise idempotency, suppression and outcome handling at local test/network boundaries. | Implementation/acceptance gaps: The required business connectors remain missing under COMMERCE-001, BILLING-001 and CRM-001. Live qualification gap: Real mail receipt, GitHub account authorization/events and provider-backed knowledge import are unobserved; adapter fixtures do not establish live delivery or account qualification. |
| `PUBLIC-001` | Public product source | published | done | `src/ui/homepage`; `tests/homepage-browser.mjs`; `tests/journeys/public.mjs` |  |
| `MIGRATION-001` | Prior-data custody | published | done | `src/modules/legacy-import`; `tests/journeys/erasure.mjs`; `tests/journeys/move-in-admission.mjs` |  |
| `SOURCE-001` | Author-owned capability graph | published | partial | `scripts/edition-authoring/cli.mjs`: authoring CLI, maintained capability graph and source-integrity checks. | `tests/helpers/installer/edition-authoring.mjs`, editionAuthoringJourney, runs inside the existing release-artifact test in `tests/journeys/installer.mjs` (Verify runtime-and-identity shard). It exercises CLI origin, local drift and executable-mode refusals, selected licensed release, excluded local credentials/private fixtures, clean-source refusal and receipt verification. Source integrity does not assert a product build or deployment; exact-SHA Verify remains required. |
| `DESK-001` | The shared support desk | target | done | `src/modules/management/dashboard.ts`; `src/modules/management/inbox-search.ts`; `src/modules/tickets`; `tests/journeys/first-run.mjs`; `tests/journeys/inbox.mjs`; `tests/journeys/reports.mjs`; `tests/journeys/delegation-browser.mjs` |  |
| `WIDGET-001` | Availability-aware messenger and proactive messages | target | partial | R1 (SLA-001 calendars): `tests/helpers/widget/presence.mjs` — presenceJourney asserts public widget availability and the conversation's away reply for a US federal holiday and an explicit closure despite open widget hours, calendar edits and nonmatching-policy fallback; `tests/helpers/widget/away.mjs` — awayWidget asserts the installed closure notice, header and reply at 1440/390. P1 (outside hours): `tests/helpers/widget/away.mjs` — awayWidget asserts the notice and next opening in the visitor's timezone, captured email, native ticket and one away reply at 1440/390, then checks status sent and the mail-provider fake's recipient and exact answer text. P2 (during hours): `tests/helpers/widget/presence.mjs` — presenceJourney asserts default/configured Human response time in the away reply, including Accept new conversations off; `tests/helpers/widget/presence-browser.mjs` — presenceBrowserJourney asserts the configured estimate in notice, header and reply for nobody online and acceptance switched off at 1440/390, captures the email/ticket and checks status sent plus the mail-provider fake's recipient and exact answer text. P1/P2 prove local mail-boundary submission, not real mailbox receipt; mailboxLiveJourney is outside Verify and is not their cited gate. P3 (AI answer/disclosure): `tests/helpers/widget/assistant-browser.mjs` — assistantBrowser asserts an admitted provider-edge AI reply and persistent disclosure after edited copy and reload at 1440/390. P4 (configuration): `tests/helpers/widget/campaigns.mjs` — campaignsJourney asserts all seven triggers, audiences, sender/brand, permissions and stale-edit refusal; `tests/helpers/widget/campaigns-browser.mjs` — campaignsBrowser configures campaigns through Settings and exercises installed native/custom launchers at 1440/390. P5 (delay/cap): `tests/helpers/widget/campaigns.mjs` — campaignsJourney asserts the delay boundary, atomic daily cap, restart/day rollover and quiet hours; `tests/helpers/widget/campaigns-browser.mjs` — campaignsBrowser asserts the actual 20-second delay, dismissal and reload cap. P6 (sender/dismiss/consent): `tests/helpers/widget/campaigns.mjs` — campaignsJourney and `tests/helpers/widget/campaigns-browser.mjs` — campaignsBrowser assert sender/dismiss, consent/collector refusal, revocation and empty-composer opening without an automatic visitor message. campaignsJourney also asserts the ct-approved HH-RETENTION-001 30-day window through the 90-day report door while expired identifiers remain in a backlog, bounded scheduled/read cleanup and immediate revocation/native-erasure cleanup. P7 (reports): `tests/helpers/widget/campaigns.mjs` — campaignsJourney asserts deduplicated impressions/opens/dismissals and native conversation/resolution attribution including Closed-ticket follow-ups; `tests/helpers/widget/campaigns-browser.mjs` — campaignsBrowser asserts Reports rows and keyboard access at 1440/390. Verify registration map: presenceJourney is the workspace presence test and campaignsJourney is in the widget commands test in `tests/journeys/widget.mjs`; awayWidget is in installedJourney (the installed widget test), presenceBrowserJourney is the two teammates test, and campaignsBrowser/assistantBrowser are in settingsJourney (the widget settings editor test), all in `tests/journeys/widget-browser.mjs`. | DONE re-claim awaits successful push Verify on the exact handed-over head and the post-Verify metadata judgement. The required assertions are named in Evidence; no live-model or hosted-domain obligation is added to this clause. |
| `MAIL-001` | Complete support email | target | partial | Local implementation/fixture evidence: `src/modules/integrations/mailboxes/`; `src/modules/integrations/email-threading.ts`; `tests/helpers/email/mailbox-provider.mjs`; `tests/helpers/email/complete-email.mjs`; `tests/helpers/email/transports.mjs`; `docs/email.md`. Forwarding, Gmail and Microsoft 365 OAuth connections, aliases, branded sender, signatures, CC/BCC, header/token threading and cursor/reconnect/backfill/disconnect controls are asserted against network-edge fixtures in `tests/journeys/email.mjs` (customer mail admission and suspended-message recovery preserve identity, authenticate gateways and admit each message once; automatic mail classification journey: original admission and recovery stay quiet while human mail notifies). | Protocol evidence: `tests/helpers/email/complete-email.mjs`, imapSmtpJourney, independently registered in `tests/journeys/email.mjs`, drives `src/modules/integrations/mailboxes/socket.ts` through connection verification, fragmented IMAP greetings/commands/UTF-8 literals, UIDVALIDITY, cursor sync/backfill, reconnect and SMTP authentication/DATA. Only the TLS socket boundary is replaced; application admission, encrypted credentials and durable send stores assert redelivery without duplicate tickets/effects, cursor retention and inert automatic-mail redelivery. This is protocol fixture proof, not a real TLS server or live mailbox qualification. Live qualification gap: Real forwarding, IMAP/SMTP, Gmail and Microsoft 365 test accounts, domain/sender authorization, delivery, bounce/permission failures and production cutover are unqualified; simulated OAuth/provider responses do not qualify a real account. |
| `MAIL-002` | Reviewable suspended and spam mail | target | done | `src/modules/integrations/suspended.ts`; `src/modules/integrations/suspended-store.ts`; `src/modules/integrations/suspended-recovery.ts`; `tests/helpers/email/complete-email.mjs`; `docs/email.md` | R6 local scope complete: separate held-mail store, reasons/authentication/headers, safe text and attachment inspection, existing/new-ticket recovery, address/domain rules and audited 14-day expiry. Public-door journeys cover spoof isolation, permissions, recovery without retrospective effects and erasure. R6's browser check of recovery, allow/block/remove and deletion at 1440 and 390 has no repository journey and was not repeated for this review. |
| `OUTBOUND-001` | Agent-created and proactive tickets | target | partial | Local implementation/fixture evidence: `src/modules/management/outbound-tickets.ts`; `src/modules/management/outbound-ticket-input.ts`; `src/modules/management/outbound-ticket-store.ts`; `tests/helpers/email/complete-email.mjs`; `tests/helpers/email/mailbox-provider.mjs`; `docs/email.md`. Individual email and call creation implement requester/operator submitter attribution, mailbox and authorized sender, immutable CC/BCC, private call notes and durable send identity/outcomes. Network-edge fixture journeys inspect sent copies and threaded replies. `tests/helpers/email/complete-email.mjs`, in `tests/journeys/email.mjs` / “operators start email and call tickets, header and imported vendor replies preserve identity, suspicious mail stays in Suspended for safe audited recovery or expiry, and erasure removes its new stores”, proves new/existing requester creation and requester/submitter attribution, first-email header threading, immutable copies, call-note no-send, selected-mailbox authority, current-role races, a visible failed first-send outcome and exact retry without a second send or contact. `tests/helpers/email/mailbox-provider.mjs` proves provider-edge sent copies. | Browser evidence: `tests/helpers/inbox/ui-browser.mjs`, outboundTicketBrowser, independently registered as “New ticket creates email and call tickets with recoverable previewed service notices at 1440 and 390” in `tests/journeys/inbox-browser.mjs`, drives email/private-call creation, immutable replay, consent changes after preview and lost-response recovery. Definitive no-creation refusals retain the editable draft and usable Cancel, close and Escape; uncertain outcomes retain the same command. Service-notice evidence: `tests/helpers/email/complete-email.mjs`, outboundNoticesJourney, exercises preview confirmation, provider/refusal outcomes, consent refusal retained across later opt-in, and fifty requesters under enforced 1000-statement/call invocation meters. Remaining admissions resume under the immutable command after concurrent retries and native re-login. Durable notice commands live in `outbound_notice_commands`, independently of audit retention, for the lifetime of the workspace (no time-based command expiry). The workspace dialog intent is unique across operators and freezes its original actor, fingerprint and refusal or reservation before any admission. Ticket creation and first-message/outbox admission update the same command’s recovery IDs in their existing atomic batches; provider I/O remains outside transactions. Replays return already admitted tickets even after requester blocking, and reserved work keeps its original ticket identity. The existing email journey proves complete, reserved and partial replay after supported 90-day audit retention at day 91, native re-login and workspace isolation. No accepted or reserved command can become a `notice_not_created` certificate when its audit expires. The admission budget includes two additional statements per new notice recipient (ticket and outbox recovery receipts), each folded into an existing batch with no added D1 call. Scheduled abandoned-send reconciliation deliberately uses one additional statement/call compared with the previous main; the 1000-statement and 1000-call platform caps remain enforced. Each admitted message uses the durable outbox; lost dispatch, scheduled recovery and individual jobs finish without duplicate sends. Notification send execution is bounded to 60 seconds, including provider I/O; the scheduled pass reconciles sending claims older than 120 seconds without an open managed hold to uncertain with “the worker stopped during a send; check the provider before resending”. A send whose invocation died between claim and receipt is never retried automatically. The default remains 10 first-notice attempts per workspace per fixed UTC minute, with no batch CC/BCC. Capacity-deferred rows have no send claim; rate and consent refusals are terminal and visibly distinct from provider rejection. Implementation/acceptance gaps: Remaining form/field/brand/assignment configuration and consented SMS/WhatsApp template creation remain incomplete. Live qualification gap: Sending from an authorized real mailbox/domain and receiving the customer's real-mailbox reply are unobserved; inspected fixture copies do not prove delivery or live threading. Real-mailbox reply/cutover receipts are absent. WhatsApp sandbox credentials and an opted-in/out test number are not provisioned. |
| `CHANNELS-001` | Messaging and social support | target | missing |  | No implementation located. No SMS/Meta support channel implementation located. |
| `CHANNELS-002` | B2B shared-channel support | target | missing |  | `src/modules/api-integrations/dispatch.ts`; `tests/connections/slack.mjs`; `src/modules/escalations/actions.ts`. Slack receives new-conversation notifications and outbound engineering handoff posts only, which this clause excludes; customer intake, bidirectional Slack Connect and Teams are absent. |
| `VOICE-001` | Telephone service and unified voice agent | target | missing |  | No implementation located. No voice routing/agent or Aircall connector implementation located. |
| `QUEUE-001` | Assignment rules and available teams | target | done | `src/modules/workflows/routing.ts`; `src/modules/workflows/routing-candidates.ts`; `src/ui/native/pages/workflows/RoutingSettings.jsx`; `tests/helpers/workflows/routing.mjs` |  |
| `TRIAGE-001` | Intelligent triage | target | done | `src/modules/triage/`; `src/modules/workflows/routing-triage.ts`; `tests/helpers/ai/triage.mjs`; `tests/helpers/ai/triage-browser.mjs`; `docs/triage.md` | Configured-model classification runs after admission, with confidence, exact quoted evidence and native ticket fields. Operator labels measure accuracy before explicit intent-routing approval. Triage gates only rules with a triage condition; other routing rules act at admission whether the model is pending, down or unsure. An unsure or failed result places an unplaced ticket in the default queue once, never over a teammate's choice. Local API, dashboard, widget admission, erasure and rer archive journeys cover roles and custody. Live model quality is not claimed. |
| `QUEUE-002` | Structured and bulk queue work | target | done | `src/modules/tickets`; `tests/journeys/inbox.mjs`; `tests/helpers/inbox/ticket-queue.mjs`; `tests/helpers/inbox/ticket-queue-capabilities.mjs`; `tests/helpers/inbox/tickets-browser.mjs` |  |
| `QUEUE-003` | Collaboration without conflicting replies | target | done | `src/modules/collaboration`; `src/modules/conversations/socket.ts`; `src/modules/tickets`; `src/ui/dashboard/components/collaboration`; `tests/journeys/inbox.mjs`; `tests/journeys/first-run.mjs` |  |
| `MACRO-001` | Action macros with placeholders | target | done | `src/modules/macros`; `src/ui/native/pages/macros`; `src/ui/dashboard/components/macros`; `tests/helpers/r4/macros.mjs`; `tests/journeys/inbox.mjs` |  |
| `QUEUE-004` | Snooze and scheduled follow-up | target | done | `src/modules/workflows/schedules.ts`; `src/modules/workflows/routes-schedules.ts`; `src/ui/dashboard/components/workflows/WorkflowPanel.jsx`; `tests/helpers/workflows/schedules.mjs` |  |
| `STATUS-001` | Ticket status lifecycle | target | done | `src/modules/tickets`; `src/modules/workflows/followups.ts`; `src/modules/workflows/rule-time.ts`; `tests/helpers/inbox/ticket-lifecycle.mjs`; `tests/helpers/inbox/ticket-api-privacy.mjs`; `tests/helpers/workflows/rules.mjs` |  |
| `SLA-001` | Business-hour service commitments | target | partial | Local implementation and fixture evidence: `src/modules/workflows/calendars-time.ts`; `src/modules/workflows/sla.ts`; `src/modules/workflows/sla-alerts.ts`; `tests/helpers/workflows/sla.mjs`. Local workflow journeys implement and assert calendars, first, next and resolution clocks, queue due times, pauses and durable acknowledged alerts using controlled clock and runtime edges. Rule and SLA notices use R4's proven-address delivery claims. `tests/helpers/workflows/sla.mjs`, in `tests/journeys/inbox.mjs` / “tickets carry typed fields, scoped teams and lifecycle history through customer replies, saved views, previewed bulk changes, the API and erasure”, proves two settings calendars and policies, holiday and repeated-DST-hour calculations, the exact due time and pause reason in the queue API, breach and workload report reconciliation, named breach and unattended backup alerts, the backup’s readable inbox with email unavailable, acknowledgment, deduplication and restart; both On-hold choices and Pending pausing; and the hand-calculated next-response due time after a solved ticket reopens. `tests/helpers/request-forms-journey.mjs` in `tests/journeys/knowledge.mjs` / “a translated request form enforces typed conditional required fields on the server, protects anonymous submissions, and admits one ticket after email verification” proves form and answer policy matching, exclusions and restart. `tests/helpers/workflows/sla-slack.mjs` — slaSlackFlow, within the existing tickets journey in `tests/journeys/inbox.mjs`, proves explicit same-workspace destination consent, approaching, breach and unattended delivery to named backups, metadata-only messages, provider refusal, bounded rate-limit retries, uncertain effects without replay across restart, acknowledgment, current backup removal, missing and revoked policy consent, revoked installing authority, wrong-workspace and wrong-role refusal, and explicit test-post consent. `tests/helpers/workflows/sla-slack-browser.mjs` — slaSlackBrowser, within ticketsBrowser in `tests/journeys/inbox-browser.mjs`, proves saving an SLA-only Slack connection, selecting its policy destination, and inspecting pending, failed, uncertain and acknowledged states; browser receipts show those screens at 1440 and 390. | Implementation gaps: Teams escalation delivery remains unimplemented. Ct ruling HH-SLA-SLACK-001: APPROVE WITH RIDERS (27 October): only an owner or admin may explicitly select an enabled workspace Slack destination; alerts freeze that destination and send fixed ticket and named-operator identifiers with metric and kind, excluding customer content, names, addresses and private notes. Acknowledgment stays in HappyToHelp and stops pending sends; it does not send a Slack callback or update. Removed backups, disabled destinations, policy opt-out and resolved tickets stop unsent alerts. Installation uses the same owner or admin authority as Teams ESCALATION-001; current installing authority is rechecked before sending. Saving a connection never sends a test: the separate Send test action is explicit test-post consent. Missing or revoked policy consent, wrong workspace and revoked installing authority refuse outbound delivery. Only explicit Slack rate-limit refusals retry, at most five total attempts; unknown effects and interrupted claims never replay. SLA-001 stays partial pending Teams parity, live Slack receipt and exact-SHA evidence. Live qualification gap: Real mailbox receipt and live Slack and Teams escalation delivery and acknowledgment receipt remain unobserved; local network-edge receipts are protocol evidence only. No Slack sandbox credential or Teams tenant is supplied. NOTIFY-001 and CHANNELS-002 inherit no personal Slack or bidirectional-channel delivery claim from this slice. |
| `AUTOMATION-001` | Explainable durable support workflows | target | done | Settings and sandbox: `tests/helpers/inbox/tickets-browser.mjs`, in `tests/journeys/inbox-browser.mjs` / “ticket settings and ticket fields save through the dashboard at desktop and phone widths”, configures route/tag/status/note/reminder/customer-update actions, previews with no effects, explicitly publishes an immutable version and pauses it at 1440 and 390. Execution: `tests/helpers/workflows/rules.mjs`, in `tests/journeys/inbox.mjs` / “tickets carry typed fields, scoped teams and lifecycle history through customer replies, saved views, previewed bulk changes, the API and erasure”, proves responsible lead, matching/nonmatching requests, ordered/versioned actions, historical sandbox suppression, signed-webhook success/refusal/uncertainty, interrupted claims, current receiver authority, restart and pause without replay. Permitted notifications and reconciliation: `tests/helpers/r4/notifications.mjs`, in `tests/journeys/email.mjs` / “editable requester triggers send received and solved once, suppress historical and machine mail, and teammate notices follow current authority and preferences”, proves one assignee and requester/proven-CC send, current named-group/follower audiences and preferences, explicit failures/unknown outcomes, stopping later actions, restart, pause and guarded manual review. Native runtime and network-edge assertions establish this clause; no live-provider delivery qualification is claimed. | ADOPTED policy: review cancels all remaining actions, preserves existing provider uncertainty and never resumes or replays work. Live qualification gap: Real notification-provider delivery and signed-webhook receiver acceptance are unobserved; local sandbox/outcome assertions do not qualify either. |
| `AUTOMATION-002` | Time-based automations | target | done | `src/modules/workflows/rule-time.ts`; `src/modules/workflows/rule-engine.ts`; `src/jobs.ts`; `tests/journeys/inbox.mjs`; `tests/helpers/workflows/rules.mjs` | Hourly durable time automations, the 48/96 business-hour templates, the seeded four-day close, restart-safe cursors, customer-reply reset, unsafe-repeat refusal and automation actors pass their journeys. The last-agent-update time (`src/modules/workflows/time-rules.ts`, `src/modules/workflows/rule-model.ts`) counts a teammate's reply and never the workspace's system away reply (migration 241), so an agent-update automation waits for the teammate's reply (`tests/helpers/workflows/rules.mjs`). |
| `NOTIFY-001` | Customer acknowledgments and teammate notifications | target | partial | Local implementation/fixture evidence: `src/modules/integrations/triggers.ts`; `src/modules/integrations/triggers`; `src/modules/integrations/notification-teammates.ts`; `src/modules/integrations/operator-notifications.ts`; `tests/journeys/email.mjs`; `tests/journeys/inbox.mjs`. Local network-edge journeys assert editable requester/proven-CC received and solved notices, teammate inbox/email preferences, frozen delivery claims, machine/import/merge suppression and uncertain-send fences. The workflow notification interface uses the same proven-address delivery claims (`src/modules/workflows/notify.ts` lines 3,36; `src/modules/integrations/notification-actions.ts` lines 17). `tests/helpers/r4/notifications.mjs`, in `tests/journeys/email.mjs` / “editable requester triggers send received and solved once, suppress historical and machine mail, and teammate notices follow current authority and preferences”, proves requester/proven-CC acknowledgment and redelivery suppression, widget admission, machine/import suppression, assignment/follower/mention/group audiences, current permissions/preferences, revoked recipients, template failures, loop headers and durable uncertain outcomes. Its workflow actions additionally prove assignee/customer, explicitly selected current-group and follower recipients, foreign-group refusal, preference-respecting email/inbox delivery and restart without replay. `tests/helpers/request-forms-journey.mjs` in `tests/journeys/knowledge.mjs` proves one verified requester acknowledgment and separately addressed proven-CC acknowledgments across replay/restart, with no recipient leakage. Valid unknown, ambiguous, unproven or other-workspace CC addresses are silently omitted with the same public success shape; malformed addresses still fail validation. Normalized requester self-duplicates add no participant or extra acknowledgment. Typed CCs create no identity; changing the CC command conflicts.  | Implementation/acceptance gaps: Mobile push and personal Slack/Teams delivery are unimplemented; no Slack bot sandbox credential, push application or Teams test tenant is supplied. The clause stays partial. Live qualification gap: Real requester/CC/teammate mail receipt and live Slack/Teams or push-account delivery are unobserved; proven-address claims and fixture receipts are not live delivery evidence. |
| `CONVERSATION-002` | Merge and external forwarding | target | done | `src/modules/conversation-actions`; `src/ui/dashboard/components/conversation-actions`; `tests/helpers/r4/conversation-actions.mjs`; `tests/journeys/inbox.mjs` |  |
| `CONVERSATION-003` | Problem and incident linking | target | partial | Local implementation and fixture evidence: `src/modules/tickets/problem-routes.ts`; `src/modules/tickets/problem-execute.ts`; `tests/helpers/inbox/problems.mjs`; `docs/tickets.md`. Local journeys assert manual and bulk Problem and incident linking, requester-specific placeholder previews, email and widget replies, independently confirmed solve and failed-send open states, per-ticket history and audit, erasure and safe restore. `tests/helpers/inbox/problems.mjs`, in `tests/journeys/inbox.mjs` / “tickets carry typed fields, scoped teams and lifecycle history through customer replies, saved views, previewed bulk changes, the API and erasure”, proves previewed 25-incident linking, requester-rendered replies, email and widget isolation, per-ticket failures and status, unlink-before-solve isolation, history and audit and erasure. It also proves an engineering issue on the Problem, signed closure and duplicate suppression, one unsent approval draft, unconfirmed recovery, explicit stale context after disconnect and restart. The same journey proves per-incident SLA and CSAT invitations: under one SLA policy each incident's resolution commitment starts from its own request, each solved incident completes its own running commitment at its own solve, and incidents left open by a failed or blocked reply or unlinked before the solve keep theirs running; a second Problem whose incidents arrived through the widget from signed mailboxes sends exactly one CSAT invitation per solved ticket, to its own requester, and none for the incident unlinked before the solve. The existing roles and security log journey in `tests/journeys/identity.mjs` (`tests/helpers/identity/roles-audit.mjs`) proves collaborator and reply-only custom-role refusal at all six suggestion mutation doors, and successful operator preview, rejection and confirmation at both mounts. Local deterministic triage suggestions are proved in the existing ticket lifecycle journey (`tests/helpers/inbox/problems.mjs`): same-workspace active Problems matched by shared subject terms, operator-owned preview and explicit single-use confirmation, rejection without mutation, expired and stale previews on either ticket, foreign-tenant and revoked-role denial, audited unlinking and zero automatic sends. The existing “ticket settings and ticket fields save through the dashboard at desktop and phone widths” journey in `tests/journeys/inbox-browser.mjs` (`tests/helpers/inbox/tickets-browser.mjs`, with `tests/helpers/inbox/problem-suggestions-browser.mjs`) proves discovery, inspection, rejection, stale-preview recovery and the resulting link; browser receipts show those screens at 1440 and 390. | Implementation and acceptance gaps: SMS consent and reply-window transport and its live Twilio receipt remain unavailable (TWILIO_AUTH_TOKEN is not provisioned). The clause stays partial for SMS and live delivery qualification. Live qualification gap: Real email receipt and SMS provider delivery and window enforcement for linked incidents are unobserved; email fixtures and local widget observations qualify only those local paths. |
| `CUSTOMER-001` | Customer and company support records | target | partial | Local implementation/fixture evidence: `src/modules/customers`; `src/modules/import-kit/csv`; `src/ui/native/pages/Companies.jsx`; `tests/helpers/company-records.mjs`; `tests/helpers/customer-csv.mjs`; `tests/journeys/inbox.mjs`. Local journeys assert companies, typed attributes, domains, membership, account ticket lists, inbox filtering, previewed reversible merge with provenance and mapped CSV preview/apply/undo. Imports send nothing; erasure, audit and portable stores are covered locally. `tests/helpers/company-records.mjs`, in `tests/journeys/inbox.mjs` / “workspace management keeps settings, resources, bootstrap, owners, notes, participants, transcript mail, widget origins, presence and mailbox ownership within each workspace's current authority”, proves typed account attributes, membership, account merge preview/undo and provenance, role/tenant fences, and independently verified identity association preview/apply/unlink. It also proves stale-preview refusal, live-session and proof-loss races at commit, symmetric provenance after restart, no send, erasure of either identity or provenance naming a third customer, refusal to replay a pre-erasure preview, and no shared customer history. `tests/helpers/customer-csv.mjs`, in the same journey, proves mapped contacts/company CSV preview, invalid/duplicate handling, apply/undo and no send. `tests/helpers/context/identity-links-browser.mjs`, in `tests/journeys/inbox-browser.mjs` / “the management libraries: contacts, saved replies, assistants, plugins and members are listed, edited, validated and removed, …”, proves the operator screen at 1440 and 390: an owner opens a customer from their company, sees the labelled “Possibly the same customer” context view, is refused linking a typed email, previews and confirms a link to a verified identity, shown in the requester's ticket with its reviewer and date under Ticket › Customer, with the full evidence on the customer page, unlinks it with a reason, and reads both decisions in the link history and the Security log, while message counts, both customer records and each customer's own widget session are unchanged. `tests/helpers/company-records.mjs` also proves that the link history keeps reviewer, time and evidence after unlinking and that erasure removes it. | Implementation/acceptance gaps: Full cross-channel identity governance and live connector context remain incomplete. Stored company/domain membership is not proof of external account entitlement. Identity association has an operator screen on the customer page (`src/ui/native/pages/companies/CustomerIdentityLinks.jsx`, `docs/WORKSPACE-WORKFLOWS.md`) that implements the ct ruling below as staff context only, with link history in `migrations/252_customer_identity_link_history.sql`. Named Gap — ct ruling, 23 October 2026 12:11Z: interim default = a reviewed identity link gives the operator context only (a labelled “possibly the same customer” view inside the workspace, audited), never customer-side access, merge or send authority. Target (named Gap) = an operator-confirmed link may show the linked history to staff in the same workspace under ROLE scope, with reviewer, time and evidence kept and the link reversible; nothing is merged, no message is sent because of a link, and customers see only what their own verified session allows. Live qualification gap: Verified chat/email/social identity linkage and fresh/stale business-system context against real accounts are unobserved; synthetic contacts, domains and CSVs do not qualify them. Provider-backed chat/email/social linking and business-system context with live sync/disconnect receipts remain unqualified; no social-provider sandbox is held. |
| `COMMERCE-001` | Shopify order actions | target | missing |  | No implementation located. No Shopify order/refund connector implementation located. |
| `BILLING-001` | Stripe billing and subscription resolution | target | missing |  | No implementation located. No active Stripe billing/subscription action connector located; legacy financial imports confer no action authority. |
| `CRM-001` | Live CRM and account context | target | partial | `tests/journeys/connections.mjs` — “read-only HubSpot context uses explicit customer mappings, refreshes changed source fields and refuses stale authority, identity conflicts and unavailable grants without customer access” (`tests/helpers/hubspot-context.mjs`): exact read-only scopes and account check; explicit contact and company source IDs; changed plan and entitlement context through ticket refresh; timestamps and stale state; conflicting mapping, identity mismatch, permission loss, disconnect, cross-workspace and customer denial, session and disconnect races, erasure, redirect and response bounds. | HubSpot native API foundation only. Settings connection and mapping screens, ticket and customer panels, 1440 and 390 browser proof, live HubSpot qualification, Orbit, Salesforce and approved CRM writes remain unproved. Conservative default ADOPTED pending ct approval: owner or admin only with native permissions, exact contact and company read scopes, explicit source mapping with email and company-domain plus association checks, no automatic matching or CRM-derived customer access; failed refreshes clear cached context and reconnect clears mappings. Imported and restored archives clear CRM credentials and cached personal context, mark mappings stale and require explicit reauthorization, including older archives. Authorized support operators still need relevant CRM context on their own work: it is not yet shown to them in their ticket and customer panels. Approved CRM writes remain contracted and unproved. CRM-001 remains partial. |
| `ESCALATION-001` | Engineering and team escalations that return | target | partial | Local implementation and fixture evidence: `./src/modules/escalations`; `tests/journeys/connections.mjs`; `tests/journeys/connections-browser.mjs`; `tests/helpers/escalations/dev-proof.mjs`. `tests/journeys/connections.mjs` and `tests/journeys/connections-browser.mjs` use local HTTP GitHub, Linear, Jira and Slack fixtures: 40 tickets, 12 issues, 3 handoffs, one issue linked from 5 tickets, private and unchosen exclusion, forged, duplicate and older webhooks, assignee and status, owner inbox, edited approved drafts, recovery observation, collaborator refusal and erasure. `tests/helpers/escalations/dev-proof.mjs` lines 11-17 starts rer dev --foreground, opens its RER_OPEN entry and repeats the UI at 1440 and 390. Export strips credentials and restore retains disconnected links. | Teams deterministic evidence: `tests/helpers/escalations/journeys.mjs`, sharingJourney and teamsSharing, through `tests/journeys/connections.mjs` — selected messages and attachments, private and unchosen exclusion, reciprocal ticket and Teams message links, concurrent and duplicate requests, revoked installing authority, explicit provider refusal, unknown delivery without replay, and a customer-visible update only after operator Send. teamsUpgrade proves existing provider references survive migration. `tests/helpers/escalations/browser.mjs`, exerciseEscalations, through `tests/journeys/connections-browser.mjs` proves channel selection, preview, confirmation, linked result, refusal and uncertainty at 1440 and 390. Its existing phone journey measures every visible Teams connection control, tracker anchor and handoff control, including Save Teams connection and Refresh status, and requires targets of at least 44 by 44 pixels. It also checks that refused, uncertain and revoked-provider outcomes are fully visible immediately after Share; the landing proof captures the same screens at 1440 and 390. Implementation gaps: A Teams escalation must also return authenticated status, owner notification, a reviewable customer update, and separately observed recovery; these return-path obligations remain unproved for Teams. Teams signed inbound status and fix-shipped draft automation remain absent; ordinary operator Send is required for Teams customer updates. ct batch 14 approved this outbound slice with riders; ESCALATION-001 stays partial. The built slice uses owner or admin installation of one fixed Teams channel, current installing authority rechecked before sending, selected public context only, plain text without mentions, and no automatic replay or customer publication. Remaining Slack SLA riders also apply: consent authority must align, five total attempts permit retries only after an explicit rate-limit refusal, and missing refusal cases still need proof. CHANNELS-002 and NOTIFY-001 inherit their own installed-channel and consent obligations; this outbound slice grants no inbound authority. Live qualification gap: Real GitHub, Linear, Jira, Slack and Teams account scopes, status callbacks and delivery remain unqualified; loopback protocol evidence does not qualify live accounts. |
| `API-001` | Owned API and managed connectors | target | partial | Local implementation/fixture evidence: `src/modules/api-integrations`; `local-agent/lib/mcp.mjs`; `src/modules/move-in/plan.ts`; `tests/connections/api.mjs` (API credential lifecycle: issue, use scoped operations, paginate, refuse lost authority and erasure, then revoke); `tests/connections/delivery.mjs` (delivery lifecycle: prepare, sign, dispatch, recover bounded work and require fresh approval for uncertain resend). Native scoped API/webhooks, Help Scout export import and connector MCP transport exist. Local public-door and network-edge journeys assert guarded API operations and webhook protocol behavior; synthetic export import is distinct from continuous synchronization. | Implementation/acceptance gaps: Managed connector catalog, Zapier actions/triggers and continuous Help Scout API/webhook synchronization are absent. Live qualification gap: Real webhook receiver acceptance, Zapier account execution and Help Scout account scopes/cursors/reconnect are unobserved; native API and export fixtures do not qualify managed provider connectors. |
| `API-002` | Create and append support requests from another product or agent | target | missing |  | Native public-route evidence: `tests/connections/api-create.mjs` / “machine create credentials admit one atomic ticket and replay across rotation without granting other scopes” covers create/replay and identity fencing; customer/note attachment and status matrices; configurable requester holds and 429 headers; signed ordered events, retries and credential filtering; overlap, expiry, revocation, binding-change and deleted-workspace admission races; and owner-readable API erasure counts with pending-payload removal. `tests/journeys/connections-browser.mjs` / “at 1440px…” and “at 390px an owner creates and revokes a token…” exercise create-only, append-only, read-only and full machine credentials, one-time secrets, Settings metadata and a working operator source back-link. `tests/helpers/recovery/journey.mjs` / `verifyRestoredApi`, through `tests/journeys/restore.mjs` / “a populated packaged install restores…”, adds API metadata, revoked-token, digest and erasure-fence restore assertions; exact-candidate CI qualification is required. Additional deterministic evidence in the same API phase covers literal content-abuse holds across subject, body and source reference, no ticket/event/AI/outbox effect while held, reviewed release and native triage input; installation-admin workspace suspension with next-request 401 and atomic admission; and issuer erasure with retained machine history, redacted audit/export identity and revoked credentials without hashes. `tests/helpers/identity/roles-audit.mjs` / `rolesAuditJourney` qualifies both member-erasure route permissions. `tests/helpers/recovery/journey.mjs` / `eraseRecoveryIssuer` and `verifyRestoredApi`, through the populated restore journey, qualify issuer redaction and machine-event retention across export/restore. Owner transfer and installation review are required for owners and shared accounts respectively. Authority-model evidence: `tests/connections/api-create.mjs` / `apiInvariantSweeps` derives conversation-door coverage from the mounted router, crosses requester admission with every key spelling, checks one credential across rotation and policy changes, snapshots all foreign-workspace rows during erasure, and compares released tickets with direct creates. `tests/connections/migration.mjs` retains a populated legacy bearer grant across the credential backfill. The existing Settings browser journeys verify one credential card containing its rotated secrets at 1440 and 390. Repair scope: shared credential scope eligibility, isolate-cached schema-derived member-erasure scope with generated workspace deletes and reset/invite row separation; key-driven contact, sender-rule and digest-fence admission; indexed verified email/external/phone identity matching in create and release; reach-filtered credential replay/conflict references; operator-visible release collision IDs; and shared requester insertion. The existing scale sweep meters append, create and release doors with contacts, sender rules and both fence tables populated. API-002 remains missing pending exact-candidate verification and the independent gate. Remaining gaps: live AI content-abuse and complete triage/AI qualification, including “body text, subject and source fields can never instruct the agent or open an external effect.” Point 9 (consent-gated SMS/WhatsApp acknowledgment) is out of scope pending CHANNELS. No Handset or live delivery qualification. |
| `MOVE-IN-002` | Switch from every named incumbent | target | partial | `tests/journeys/upgrade.mjs`, priorSchemaUpgrade with attachmentSchemaUpgrade in `tests/reports/upgrade-attachments.mjs`: native public and private media and transcripts remain readable before the attachment table or its required columns exist, retain exact native bytes after migration and deny visitor access to private files. `tests/move-in/supplied-attachments.mjs`, attachmentJourney folded into the existing Freshdesk scenario in `tests/move-in/door-mapping.mjs`: explicit Freshdesk NDJSON bytes, digest and size rejection, native message and private-note ownership, current-role denial, bounded apply, resume and repeat, exact unchanged undo, native-edit conflict preservation and erasure with replay denial and unrelated payload retention; imports make no outbound request. `tests/move-in/attachment-browser-flow.mjs`, attachmentBrowserFlow folded into the existing Move in browser journey: supplied mappings and omissions, apply and native public and private attachment downloads at 1440 and 390. Local implementation and fixture evidence: `tests/journeys/move-in-admission.mjs`; `tests/move-in/door-readers.mjs` — “refusals: refused uploads are located at their exact source place before any custody, queue, native write or outbound call” and “review: an accepted export is reviewed with each record's kind, ID, payload, exact location, duplicates, conflicts and reasons before anything is approved”; `tests/move-in/helpscout-security.mjs` — “helpscout: Help Scout conversations and Docs publish only complete public content, recheck category privacy, and keep undo and erasure safe”: documented four-vendor upload, review and apply, roles, omissions and history. `tests/journeys/move-in-capacity.mjs`: bounded resume, repeat and undo and custody. `tests/move-in/door-mapping.mjs`, lifecycleJourney and configurationJourney (steps in “landing: an approved import lands each vendor's history, people, replies, notes, tags and knowledge exactly, keeps notes private, and repeats or repackages as a no-op”); `tests/move-in/configuration-fields.mjs`, configurationFieldsJourney: source timestamps, lifecycle, private notes, typed Zendesk fields and inert configuration. `tests/helpers/email/vendor-replies.mjs`, vendorReplies: threading and reviewed ownership. `tests/move-in/companies.mjs`, companyJourney: documented company and default-membership mappings for all four vendors, portal access off, domain conflicts and exact repeat and undo; configurationBrowser in `tests/journeys/move-in-browser.mjs` opens the imported company and member at 1440/390. | Implementation and acceptance and live qualification gaps: Attachment bytes for Zendesk, Intercom and Help Scout, metadata-only Freshdesk exports, larger or unsupported Freshdesk payloads, final delta and explicit channel repoint remain incomplete. Freshdesk byte admission requires explicit canonical base64 and digest, at most 48 KiB each and 20 per ticket, within existing record and upload bounds; private notes retain teammate-only access. No automatic URL retrieval or sends are introduced. Full custom fields and configuration and multiple-company fidelity remain incomplete: Zendesk maps the explicit default, Freshdesk the primary, Help Scout organizationId, and Intercom only a complete single-company relationship; omissions are explicit. Real vendor API and account ingestion and a new live message after cutover remain unobserved. Company and configuration browser qualification passed at 1440/390; export upload is already a supported alternative to API connection. |
| `MOVE-IN-003` | Replies to pre-migration mail land in the imported ticket | target | partial | Local implementation/fixture evidence: `tests/helpers/email/vendor-replies.mjs`, vendorReplies, through `tests/journeys/email.mjs`, completeEmailJourney: all four vendors’ old Message-ID chains and reply addresses; documented Zendesk/Freshdesk/Help Scout subject schemes; explicit current-member/group activation; owner/group/requester preservation on Solved reopening; each supported matching method reopens Solved history and links a follow-up to final Closed history; wrong-customer review and unmatched hints. Exact-repeat, whole-undo, reimport and contact-erasure assertions cover the four vendors’ keys. Role/membership changes refuse stale activation and activation sends nothing. `tests/move-in/door-mapping.mjs`, lifecycleJourney (steps in “landing: an approved import lands each vendor's history, people, replies, notes, tags and knowledge exactly, keeps notes private, and repeats or repackages as a no-op”): source lifecycle/channel and exact undo of inert keys. | Implementation/acceptance and live qualification gaps: Intercom has no invented subject-token scheme. Existing older imports without assignment snapshots remain unactivated. Live incumbent notification/export accounts and actual support-channel cutover are required for the outstanding real-mail qualification. |
| `MOVE-IN-004` | Bring configuration, not only history | target | partial | Local implementation/fixture evidence: `tests/move-in/door-mapping.mjs`, configurationJourney (steps in “landing: an approved import lands each vendor's history, people, replies, notes, tags and knowledge exactly, keeps notes private, and repeats or repackages as a no-op”): Zendesk macro placeholders/four actions, two groups, views, inactive schedules/holidays and draft event/hourly rules; native preview/publication, exact repeat/undo and later native-edit protection. `tests/move-in/configuration-fields.mjs`, configurationFieldsJourney: typed ticket values, two disabled forms, option labels/values, explicit publication and refusal of restricted/conditional forms. `tests/journeys/move-in-browser.mjs`, configurationBrowser: per-item omissions, native settings links and previews at 1440/390. | Implementation/acceptance and live qualification gaps: The bounded Zendesk mapping does not establish full source equivalence: memberships/defaults, SLA policies, brands and full help-center structure remain incomplete, as do the other vendors’ configuration equivalents. Native automation journal/hour-boundary semantics are disclosed. Real vendor configuration/API sandbox equivalence remains unobserved. |
| `PORTAL-001` | Authenticated customer self-service | target | done | `src/modules/portal`; `src/modules/public-site/portal-pages.ts`; `src/modules/customers`; `tests/helpers/customer-portal-journey.mjs`; `tests/helpers/company-portal.mjs`; `tests/journeys/knowledge.mjs` | Email-link sign-in, request flows, attachments and preferences include explicit per-company ticket visibility, off by default. Current membership and entitlement fence list, detail, reply, reopen and attachment access; removals take effect on the next request. Local runtime journeys establish these paths; no live email-provider qualification is claimed. |
| `FORMS-001` | Customer request forms with custom fields | target | partial | Local implementation and fixture evidence: `src/modules/forms/settings.ts`; `src/modules/forms/definition.ts`; `src/modules/forms/validation.ts`; `src/modules/forms/challenge.ts`; `src/modules/forms/submit.ts`; `src/ui/native/pages/request-forms/RequestFormsSettings.jsx`; `tests/helpers/request-forms-journey.mjs`; `tests/helpers/self-service-fixture.mjs`; `tests/journeys/knowledge.mjs`. Local journeys assert typed ticket fields, required and conditional questions, locale labels, server refusal of invalid and hidden values, verified email identity and fail-closed Turnstile boundary responses for anonymous submissions. Verified customer sessions submit without Turnstile. `tests/helpers/request-forms-journey.mjs`, in `tests/journeys/knowledge.mjs` / “a translated request form enforces typed conditional required fields on the server, protects anonymous submissions, and admits one ticket after email verification”, proves conditional required, regex and hidden-field validation, Spanish labels, verified customer admission and replay, once-only acknowledgment, challenge denial, typed values selecting routing and SLA, nonmatching exclusions, field and form version history, old values, restart, stale-save and field-read restrictions. `tests/helpers/inbox/tickets-browser.mjs`, in `tests/journeys/inbox-browser.mjs` / “ticket settings and ticket fields save through the dashboard at desktop and phone widths”, proves policy display and editing preserving form and typed conditions at 1440 and 390. `tests/helpers/account-lookup-journey.mjs`, extending the existing translated request-form journey in `tests/journeys/knowledge.mjs`, proves native account configuration, authenticated choice scoping, forged and foreign IDs, hidden, merged and revoked choices, portal visibility off with a published field, portal visibility on with an unpublished field, membership and publication and field-permission revocation at commit, historical values through upgrade and restart, operator edits and field permissions. `tests/helpers/account-lookup-browser.mjs`, extending the existing ticket-settings journey in `tests/journeys/inbox-browser.mjs`, proves account field configuration, aligned phone switches with 44 px targets, workspace account choices for form conditions, email verification in another tab refreshing the open form without losing the draft, a clear no-account contact path, revoked selections cleared synchronously with field-specific refusal while keyboard focus stays on the account field after empty choices refresh, removed questions transfer refusal focus to the result message, empty account conditions retained across save and reload without choosing an account, submission retaining ordinary typed answers, named ticket values and history, and a saved-view account filter. The same existing journeys assert field-specific revoked-account refusal with the dependent answer both empty and filled, reject saved-reply account names and foreign or merged identifiers, and preview canonical account changes with company names. The browser journey configures saved-reply account choices without free text and inspects named account changes on the ticket. Browser captures and control measurements cover 1440 and 390. The existing account journey also inspects raw public list, detail, rendered pages, refresh offers and admission refusals for anonymous visitors, eligible members, customers with no membership and revoked members. Account predicates are evaluated on the server against currently eligible selections; customer responses carry only visibility results, never account condition values. | Implementation and acceptance gaps: Order lookup remains incomplete. Native account lookup uses a verified current customer identity and current explicit membership in an unmerged account in the same workspace. An authorized owner or admin deliberately publishes the customer-facing account field by including it on a published form; only eligible account identifiers and labels are disclosed. Eligibility is independent of company-wide portal ticket visibility. Identity, membership, eligibility, publication and field permissions are checked at offer and admission, including guarded writes; forged, foreign, hidden, merged and revoked choices receive field-specific refusals. No membership is derived from domains. The quoted ct alternative is implemented; final ct approval remains pending. Future order lookup must inherit the same current-authority checks. Live qualification gap: Real Turnstile hostname and site-key verification and mail-provider delivery and verification links remain unobserved; simulated challenge and mail responses are fixture evidence only. Live Turnstile and mail delivery receipts are absent; FORMS_TURNSTILE_SECRET_KEY is not provisioned. Historical form and field versions and their values are retained, but do not qualify live providers. |
| `KNOWLEDGE-002` | Governed private and multilingual knowledge | target | partial | Local implementation/fixture evidence: `src/modules/knowledge/access.ts`; `src/modules/knowledge/experience.ts`; `src/modules/knowledge/experience-routes.ts`; `src/modules/knowledge/help-auth.ts`; `src/modules/knowledge/public-sources.ts`; `src/modules/public-site/help-center.tsx`; `tests/journeys/knowledge.mjs`. Local route journeys cover public and signed-in/email-domain collections, reviewed translations, article history/restore and slug redirects. The assistant uses public-audience articles only, so restricted knowledge is excluded from answers. Email-domain membership is an audience gate, not account/company entitlement. | Implementation/acceptance gaps: Explicit account/company-entitled collections and permission-aware restricted agent retrieval remain incomplete; per-brand domain publishing and agent-proposed cited changes are absent. Existing email-domain gates do not satisfy the account-only acceptance. Live qualification gap: Custom-domain/DNS publishing, real customer mail authentication and account/company entitlement from a real account system remain unobserved; local audience fixtures do not qualify them. |
| `KNOWLEDGE-003` | Branded help center, article feedback and knowledge in the ticket | target | partial | Local implementation/fixture evidence: `src/modules/knowledge/feedback.ts`; `src/modules/knowledge/analytics-routes.ts`; `src/ui/native/pages/knowledge/KnowledgeExperience.jsx`; `src/ui/dashboard/components/ArticlePicker.jsx`; `src/modules/public-site/help-center.tsx`; `src/modules/public-site/request-pages.ts`; `tests/journeys/knowledge.mjs`; `tests/journeys/public.mjs`. Plain-text templates (home, category, section, article, search and request form), votes/comments, locale/brand activity analytics and recipient-scoped article insertion are implemented. Local journeys cover templates, search/view/click activity, feedback and insertion; no journey exercises the request-form template. | Implementation/acceptance gaps: Per-brand custom domains and ticket-after-reading attribution remain incomplete; request-form template acceptance is unproved. Live qualification gap: Real brand-domain/DNS/TLS publishing and customer mail delivery of inserted links remain unobserved; local host/template fixtures do not qualify domains or receipt. |
| `BRANDS-001` | Multi-brand support operations | target | done | Configuration and shared team, reception/resolution in each brand, one-brand policy changes and denied customer/agent reads: `tests/journeys/inbox.mjs` — “two brands deliberately share a team while domains, senders, signatures, customer identities, private knowledge, routing and policy stay isolated, reports aggregate only permitted brands and revocation ends access”. Per-brand/aggregate reports: the same journey plus `tests/journeys/reports.mjs` — “reports count the workspace calendar cohort with independent median, p90, rate and comment oracles, stream complete formula-safe CSVs above 10,000 rows, and refuse deleted or foreign workspaces” (`tests/reports/figures.mjs` — “report export journey: independent calendar oracles, complete bounded CSV and transcript export”) for weighted rates. UI configuration, sender, isolated inbox, reports and distinct help-host article routes: `tests/journeys/inbox-browser.mjs` — “two brands retain their own native configuration, sender, inbox and reports at 1440 and 390 with explicit shared-team report selection”. | Live qualification gap: Two real brand domains/senders with authorized shared-team operation and channel receipt remain unobserved; separate synthetic workspaces do not establish multi-brand qualification. |
| `ACCESS-001` | Enterprise identity and custom permissions | target | partial | Local implementation/fixture evidence: `src/modules/access/`; `src/platform/auth.ts`; `src/modules/integrations/inbound-authority.ts`; `src/edition/delegation/common.ts`; `src/modules/tickets/model.ts`; `tests/journeys/identity.mjs`; `tests/helpers/inbox/ticket-lifecycle.mjs`. Native owner/admin/agent, collaborator (notes and follow only) and restricted custom roles exist, with audited refusals and retained owner recovery. Connected-application article read/update/publish scopes are rechecked against the approving member's current role on each request (`src/edition/delegation/common.ts` lines 20-22); ticket fields carry read/write roles including custom roles. Published help retains its audience gates so a reader never gains internal articles through it. | Implementation/acceptance gaps: `knowledge.read` and optional per-role `knowledgeArticleIds` select internal articles independently of edit/publication. `tests/helpers/identity/roles-audit.mjs`, rolesAuditJourney (registered in `tests/journeys/identity.mjs`), asserts selected native lists/search/history/translations and connected-grant evidence, refusal outside the current role selection, no edit/publication, next-request permission/selection revocation and security-log access/refusal/revocation entries. Migration 251 persists the role selection; omitted selections retain workspace-wide compatibility, while an empty selection reads no articles. Internal source/dataset management remains separately gated; published help keeps audience gates. Exact-SHA Verify remains required. SSO (SAML/OIDC), SCIM and brand/team permissions remain absent. Live qualification gap: Real Google Workspace, Microsoft Entra ID or Okta SSO/SCIM provisioning/deprovisioning remains unobserved; native-role and connected-grant fixtures do not qualify an identity provider. |
| `IDENTITY-003` | Two-factor authentication for native accounts | target | done | `src/modules/identity/two-factor/`; `src/platform/auth.ts`; `src/edition/delegation/consent.ts`; `tests/journeys/identity.mjs`; `tests/journeys/identity-browser.mjs` (magic sign-in in 1440 and 390px browsers: neutral request, scanner-safe link, one explicit sign-in and refused replay); `tests/journeys/delegation-browser.mjs` | Each second-factor answer claims its attempt before it is checked, so parallel guesses stay within the limit. Registering a connected application and approving its access are credential installs and step up. A re-entered password (step-up, password change) claims its attempt the same way. Every factor enrollment, a teammate's password reset link (owner's own factor), a changed sign-in email, and copying or resending an admin or owner invitation step up; the identity invitation door without those rules is removed. Accounts without a second factor may confirm beside the password by a single-use, 15-minute, account-bound email sign-in link; requests are atomically rate-limited and audited, and only the fresh sign-in session gains proof. New email claims install no unknown password or recent proof. Existing credentials remain intact; recent mailbox proof authorizes setting a new password without the old one, so older claim-generated or externally chosen passwords cannot strand an account. Enrolled second factors remain required. Setting a first password on an account without one (every moved-in teammate) and adding, repointing or re-enabling a side-panel plugin step up too. |
| `MOBILE-001` | Support from a phone | target | partial | Local implementation/fixture evidence: `src/ui/dashboard`; `src/modules/widget`; `tests/journeys/inbox-browser.mjs`; `tests/journeys/reports-browser.mjs` (at 1440 and 390px a widget rating reaches the operator live and on reload, Reports range and both CSVs include it, and reopening clears the prompt while keeping prior feedback). Responsive web journeys exist at desktop/phone viewports. | Implementation/acceptance gaps: Native iOS/Android apps, mobile push and protected offline work are absent. Live qualification gap: Real iOS/Android devices, push-provider delivery/deep links and offline/revocation/cache behavior are unobserved; 1440/390 browser fixtures do not qualify native mobile behavior. |
| `OUTCOMES-002` | CSAT across support channels | target | partial | Local implementation/fixture evidence: `tests/helpers/csat-journey.mjs`, csatJourney: eligible signed email response, rerating/concurrency, timing, expiry/revocation, opt-out, cycle history, import/machine exclusions and erasure. `tests/helpers/customer-portal-journey.mjs`, customerPortalJourney: the same eligible signed invitation in the portal. `tests/reports/ratings.mjs` (visitor rating lifecycle: current session and cycle, bounded changes, commit races and erasure): widget scale/locale/timing snapshots, latest-cycle rerating and visitor-owned opt-out. Explicit optional customer recovery is stored independently of the rating, and low feedback never changes ticket status. `tests/journeys/reports-browser.mjs` (at 1440 and 390px a widget rating reaches the operator live and on reload, Reports range and both CSVs include it, and reopening clears the prompt while keeping prior feedback): Settings persistence and Spanish feedback at 1440/390. | Implementation/acceptance and live qualification gaps: Native permitted messaging-channel transports, identity/consent/window/template rules and survey dispatch/response remain incomplete. Live mail and messaging-provider delivery receipts remain pending. Browser qualification passed at 1440/390. |
| `REPORTS-002` | Workload, service and agent outcomes | target | partial | Local implementation/fixture evidence: `tests/reports/team-journey.mjs`, teamReportsJourney: known public multichannel/reassignment/reopen/SLA cohort, six dimensions including account, samples/denominators and manual/scheduled CSV; timerCustody: current-role handle-time ownership and adjustment. `tests/reports/figures.mjs` (report export journey: independent calendar oracles, complete bounded CSV and transcript export; workspace deletion journey: retained links, invitations and commit races never restore report authority), workspace calendar cohort: complete formula-safe export and timezone/exclusions. `tests/reports/ratings.mjs` (visitor rating lifecycle: current session and cycle, bounded changes, commit races and erasure): current-cycle customer feedback. Explicit customer-confirmed recovery is independent of satisfaction, with reopened/erased cycles unknown. `tests/journeys/reports-browser.mjs` (at 1440 and 390px a widget rating reaches the operator live and on reload, Reports range and both CSVs include it, and reopening clears the prompt while keeping prior feedback): six dimensions, recovery, saved Settings and downloads at 1440/390. | Implementation/acceptance and live qualification gaps: Handle time by agent, form and intent is asserted by `tests/reports/team-journey.mjs`, teamReportsJourney, using independent historical form/intent cohorts, duration/session counts and unattributed work reconciled with the total; exact-SHA Verify remains required. Native procedure-version attribution/execution and the complete procedure-attributed cohort remain missing. AI containment and independently observed recovery remain unproved; customer confirmation is labeled separately. Real scheduled-mail receipt and production channel cohorts remain unobserved. Browser qualification passed at 1440/390. |
| `AGENT-001` | A production support agent with clean handoff | target | partial | Local implementation/fixture evidence: `src/modules/ai-support/service.ts`; `src/modules/knowledge`; `src/edition/delegation/routes.ts`; `tests/journeys/first-run.mjs`; `tests/journeys/delegation.mjs`. Configured AI and scoped local handoff are implemented; local first-run/delegation journeys assert configured-provider boundaries and authorized handoff behavior with fixtures. | Implementation/acceptance gaps: Full multichannel, business-action and production-quality coverage is incomplete. Live qualification gap: Representative real-model channel evaluations, restricted retrieval/actions, mid-tool handoff and production-quality outcomes remain unobserved; fixture answers and local handoff do not establish a production support agent. Answering by a live model on an independently installed website/domain remains unobserved; P3 uses a provider-edge fake. |
| `PROCEDURE-001` | Natural-language procedures and release simulation | target | partial | Local evidence: `tests/helpers/ai/procedures.mjs`, proceduresJourney, through `tests/journeys/ai.mjs`: immutable numbered drafts restricted to existing read-only tool names, frozen required synthetic allowed, denied, timeout and injection cases, exact version-linked outputs and sandbox read receipts, current admin authority, isolation from customer messages and mail, failed or mismatched release refusal and no automatic replay of uncertain provider work. `tests/helpers/ai/procedures-browser.mjs`, proceduresBrowserJourney, through `tests/journeys/ai-browser.mjs`: create two versions, inspect passing and failing cases and refuse a failed release; retain keyboard focus and visible action results, distinguish loading and failed reads from editable drafts, and hide the form from denied roles, including a narrowed admin. Receipts present readable outcomes and setup guidance, with stopped cases marked not run; browser proof at 1440 and 390. Qualification records an audited simulation result and enables no production execution. | Implementation and acceptance gaps: Controlled production rollout, conversation attribution, revocation and rollback remain absent. Synthetic sandbox tools mirror read-only retrieval names against an isolated fixed publication; integration with real knowledge versions and live data requirements remains unimplemented. Historical examples are not admitted. Initial mode approved with ct riders (27 October): owner or admin with settings permission only, explicit synthetic-only confirmation, no historical customer text transfer and no real actions. This initial mode does not complete the clause or replace contracted historical replay, versioned operational context or controlled production release; all three remain gaps. Live qualification gap: Real-model tool execution in an approved bounded cohort with version-linked conversation results and rollback remains unobserved; synthetic model-edge fixtures do not qualify production procedures. |
| `AGENT-002` | Inspectable quality and resolution economics | target | partial | Local fixture evidence: `tests/journeys/ai.mjs` with `tests/helpers/ai/answers.mjs` (answersJourney) proves the conversation trace joins source publication versions and assistant fingerprint, requested scope, automatic policy approval, timing, provider completion, committed message evidence, denied citations and handoff receipts; it denies visitors and other projects and omits prompt, answer and raw tool payloads. `tests/helpers/ai/assistance.mjs` (assistanceJourney) proves explicit operator-request attribution, suggestion scope and two-round token evidence without claiming a sent answer. `tests/helpers/ai/lifecycle.mjs` (lifecycleJourney) proves timeout and interrupted outcomes remain unknown without replay and missing prices remain unavailable. `tests/journeys/ai-browser.mjs` with `tests/helpers/ai/suggestions-browser.mjs` (suggestionsAtWidth) opens the trace from a fixture conversation and keyboard-expands timeout and denied details; screenshots cover 1440 and 390. Existing training and usage evidence: `src/edition/ai/training-trace.ts`; `tests/journeys/first-run.mjs`; `tests/reports/figures.mjs`. | Implementation gaps: Procedure report drill-down, joined negative CSAT and reopened outcomes, procedure evaluation coverage, known-denominator rates and reconciled USD cost estimates remain incomplete. The trace shows the latest 50 executions; approval describes the recorded automatic assistant policy or explicit operator request, not a separate per-tool human consent receipt. Provider cost remains unavailable without reconciled price evidence. Live qualification gap: Actual production traces, tool and procedure outcomes and costs reconciled to real usage and prices remain unobserved; network-edge fixtures establish no live economics. |
| `FEEDBACK-001` | Source-linked feedback and release follow-up | target | missing |  | No implementation located. No Penny/Vector feedback and shipped-feature support follow-up implementation located. |
| `ERASURE-001` | Customer erasure with coherent history | target | done | `src/modules/management/contact-erasure.ts`; `src/modules/management/contact-erasure/providers.ts`; `tests/journeys/erasure.mjs`; `tests/journeys/erasure-browser.mjs` (at 1440 and 390px an owner erases a contact only after typing ERASE; identity, content and attachment are gone, the session is revoked and other visitors are untouched) |  |
| `AUDIT-001` | Security and accountable actions | target | done | `src/modules/audit/`; `migrations/180_account_security.sql`; `tests/journeys/identity.mjs`; `tests/journeys/erasure.mjs`; `tests/journeys/identity-browser.mjs` (magic sign-in in 1440 and 390px browsers: neutral request, scanner-safe link, one explicit sign-in and refused replay) |  |
| `PORTABILITY-001` | Complete customer-owned portable support data | target | done | Population, versioned schema/digest, explicit exclusions, atomic corrupt/oversized/nonempty/schema refusals, owner identity and erasure replay fences: `tests/helpers/installer/fresh-install.mjs`, freshInstallJourney, through `tests/journeys/installer-nightly.mjs`. Every portable D1 row and R2 byte/metadata: `tests/helpers/rer-archive.mjs`, archiveSnapshot/compareArchive, in that journey. Public business-store fixtures: `tests/helpers/rer-data.mjs`, seedPortableData/verifyPortableData, and `tests/helpers/business-portable.mjs`, seedPortableBusiness/verifyPortableBusiness, plus `tests/helpers/campaigns-portable.mjs`, seedPortableCampaign/verifyPortableCampaign: populated campaign settings, consented visits/impressions and reporting survive with campaigns disabled and original retention timestamps. Business stores include reviewed identity associations, companies, knowledge versions, macros, fields, groups, views, workflows, outcomes and evaluations. Source destruction and clean independent checkout: `tests/helpers/installer/readme-restore.mjs`, readmeRestoreJourney, including native owner entry at 1440/390, revoked old grants and exact archive equality. Durable Object business history is losslessly reconstructed from D1; freshInstallJourney checks the declared native snapshots. Actual interrupted execution states and retained usage: `tests/helpers/unfinished-portable.mjs`, interruptPortableWork/verifyPortableWork; `tests/helpers/training-portable.mjs`, verifyPortableTraining. Historical ledger custody: `tests/helpers/platform-archive.mjs`, platformArchiveJourney. Hosted public command refusals/private custody: `tests/helpers/installer/hosted-export.mjs`, hostedExportJourney. Held staging public rer export, full content equality and confirmed D1/R2 source deletion: fleet logs/hh-camp-movein-r4-hosted.log (source 19fcf6e5d01e06b86ff706422ce48b98107010f8). Clean current native public import compared all 267 source tables directly and all 24 R2 byte streams/metadata, retaining inert stored states: fleet logs/hh-camp-movein-r4-hosted-restore.log, remote job 20261023T222829785287Z-heavy-slot-78d46af1 at 6379d7b00ef5ab16c49059a26cc347b6a265f704; its full freshInstallJourney also passed. Boundary: the separate Base-data equivalence hold is not closed by this clause. |  |
| `ASSURANCE-001` | Qualified regulated support deployments | target | missing |  | No implementation located. No regulated-deployment agreement/control qualification flow or compliance acceptance located. |
| `PUSH-001` | Reproduce, repair and prove customer recovery | push-further | partial | Local implementation/fixture evidence: `src/modules/local-computer/results.ts`; `src/edition/delegation/routes.ts`; `tests/journeys/delegation.mjs`; `tests/helpers/delegation-journey/case.mjs`. Approved local repair, distinct readback and human Send are exercised by the delegation edge fixture. | Implementation/acceptance gaps: Sustained customer recovery verification, later recurrence and reopening remain incomplete. Live qualification gap: Repair and independent observation of an authorized real customer product/workspace remain unobserved; edge-fixture readback and sent reports do not establish live customer recovery. |
| `PUSH-002` | Promises survive every handoff | push-further | missing |  | No implementation located: obligation records with owner and due time, reminders and follow-up drafts are absent (durable messages and notes in `src/modules/conversations/admission.ts` are not obligations). |
| `PUSH-003` | Learn from reopenings under human control | push-further | missing |  | No implementation located: version-joined diagnosis of reopened cases, proposals and controlled rollout are absent (evaluation runs in `src/modules/training-runs/runner.ts` are generic). |
| `PUSH-004` | Turn verified edge cases into reviewed knowledge | push-further | missing |  | No implementation located: gap clustering from unanswered cases, sourced draft articles and recovery measurement are absent (article authoring in `src/modules/knowledge/authoring.ts` is manual). |

## 2026-10-28 — Contract structure and retained judgements

Judged from the code and tests at commit `82de9ed83c8d4f0b75c378fdd3e234015dc5fd5b` (22 October 2026). R5 additionally updates SLA-001, AUTOMATION-001/002, QUEUE-001/004 and STATUS-001 from the workflow, inbox and packaged recovery journeys on 17 October 2026. WIDGET-001 and AUTOMATION-002 are re-judged at `473a30dab0c6458e5250a55cbebeef999e1e3063` (22 October 2026), with workspace presence and the away-reply correction (migrations 240 and 241). AUTOMATION-001 is re-judged DONE at `c36c8cf01a3b8770427e78bed07d71159a0fb872` (23 October 2026).

Original acceptance evidence remains in docs/verify.md. Existing production cutover and Knowledge scope decisions are unchanged; HappyToHelp still lands only through its hh handoff lander after independent cleanup PASS and guarded receipts.

## 2026-10-28 — Native reply-attachment qualification

This round qualifies native reply-attachment refusal and recovery; it adds no live-provider or full accessibility qualification.

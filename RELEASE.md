# HappyToHelp 0.4.145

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

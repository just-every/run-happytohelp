# HappyToHelp 0.4.143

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

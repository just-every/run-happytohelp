# HappyToHelp 0.4.140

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

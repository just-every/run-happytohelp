# HappyToHelp 0.4.141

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

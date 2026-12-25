# HappyToHelp 0.4.137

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

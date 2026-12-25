# HappyToHelp 0.4.138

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

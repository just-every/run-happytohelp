# HappyToHelp 0.4.130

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

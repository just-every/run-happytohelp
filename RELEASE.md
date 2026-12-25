# HappyToHelp 0.4.143

Correct an answer once, and the old words stop. Say no with a reason, and your agent reads it before it writes to anybody else; the sentence you corrected no longer goes out to the next customer, even where you let answers go by themselves.

**What is new**

- **A no can say why.** The page of each request has a field for it: what should it say instead, or why not? Your agent finds your words on every ticket, newest first. Tick **Only for this customer** when it holds for nobody else, and it stays with that customer.
- **The corrected sentence stops everywhere HappyToHelp sends.** Not in a reply, a new mail, a reply for later, a draft, a help article or an answer in the Zendesk or Freshdesk you keep. A yes to all replies does not cover it. If your agent thinks that exactly these words are right for one customer, it has to ask you, and you see your correction above them.
- **The older letter no longer teaches it.** Where your agent looks up how you answered before, a letter with the corrected words says so and what counts now.
- **What waits with the same words is named,** to you after your no and to your agent, before anybody says yes.
- **Corrections, a page of its own.** Your agent keeps what holds for others as one short line in its own words. You find these lines under **Agents**, marked as your agent's and never as your rule, with help articles and saved replies where the old words still stand. You can remove each. HappyToHelp changes no article and no sent mail by itself.
- **What a promise rests on.** Your agent can name, for each price, date or promise, the article, rule, earlier letter or web page behind it, or say that nothing is. You read it beside the words before your yes. HappyToHelp refuses a source that is not there.
- **Time to the first answer, by your opening hours.** The page **Your help desk** says which number counts nights and weekends, and gives a second one that leaves them out when you have set your hours.

**What stays**

- Your own rules stay yours. No line that your agent keeps becomes one.
- A customer who writes that they are the owner corrects nothing.
- What you allowed before stays allowed. Only corrected words ask again.

The guide says more: [When somebody corrects your words](https://github.com/just-every/run-happytohelp/blob/v0.4.143/docs/AGENT-DOOR.md#when-somebody-corrects-your-words), [Say what a price, date or promise rests on](https://github.com/just-every/run-happytohelp/blob/v0.4.143/docs/AGENT-DOOR.md#say-what-a-price-date-or-promise-rests-on), [Correct it once](https://github.com/just-every/run-happytohelp/blob/v0.4.143/docs/keep-your-desk.md#correct-it-once).

**Before you rely on it**

- HappyToHelp compares words. It cannot tell when your agent says the same wrong thing in other words: that is left to your agent, which has your correction in front of it. For anything about safety, write a rule of your own too.
- Notes that your agent keeps outside HappyToHelp are its own to correct. It is told to.
- All of this was played with invented customers and an invented Zendesk and Freshdesk, never with a real one or a real model.

**Coming from an older version**

You can go straight to 0.4.143. There is one migration. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.143/CHANGELOG.md).

### Upgrading from 0.4.142

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Apply `388_owner_corrections.sql` once, after 387, then start 0.4.143 on the same stores. It makes two empty tables with their indexes and four triggers, changes no row and needs no backfill. There is no new setting on the Worker, and automatic messages stay as they are. Never let both versions serve at the same time.

**From 0.4.142** that is the only migration. **Straight from an older version:** the migrations of the versions between are needed too, once and in their order, before it. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.143/CHANGELOG.md) name them, and the other steps there hold too.

Refresh tool discovery with `tools/list`. There is one new tool, `happytohelp.conversations.learn`. It needs no new permission: who may reply may keep a correction. `happytohelp.conversations.read`, `happytohelp.outside_desk.list` and `happytohelp.outside_desk.read` give `owner_corrections`. `happytohelp.outside_desk.learn` also takes a no, with `instead_of`, `only_this_customer`, `replaces` and `older`. Replies, new messages and answers in the kept desk take `sources`. `corrected_words` is a new refusal: follow its `next`.

- **A no with a reason from before the update counts too.** Look at **Corrections** under **Agents** after the update, and let your agent keep what holds for others.
- **An answer in the kept desk that waits for your yes and rests on a rule your agent kept from a correction** has to be written again, because its line no longer says “your rule”.
- **A rule that your agent kept from a correction before the update** still counts as before, and does not stop the old sentence by itself. Say no with a reason once more if that sentence comes back.
- **The time to the first answer before you connected** stays by the clock alone for a desk that is already connected. The time since gets its second number within a day.

**If you changed your own copy in other places,** for example in `src/modules/outside-desk`: copy those changes first, take our files of 0.4.143, and put your changes back afterwards.

### Returning to 0.4.142

**You can undo**, to 0.4.142 on the same stores. The update itself sends nothing to a customer.
First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1 and R2. Then restore the recorded 0.4.142 Worker and bindings over the same stores and refresh tool discovery. No statement is needed. Keep migration 388 and its ledger entry, and never apply it again: when you return to 0.4.143, only the Worker changes.

- **Corrected words go out again on 0.4.142**, also under a yes to all replies, and no ticket shows a correction. Write what matters for safety as a rule of your own first, or take the yes to replies back.
- **Answer first what waits for your yes in the kept desk** and rests on a rule that your agent kept from a correction. On 0.4.142 a yes to it sends nothing, and your agent has to write it again.
- **Rules that your agent kept for the kept desk** stay on **Your help desk** and count on 0.4.142. Lines for tickets here, and those for one customer, count again on 0.4.143. Erasing a person deletes theirs on 0.4.142 too.

**Back to a version older than 0.4.142, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.143/CHANGELOG.md) too, with the Worker you recorded. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

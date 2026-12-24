# HappyToHelp 0.4.126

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

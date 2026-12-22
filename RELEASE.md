# HappyToHelp 0.4.119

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

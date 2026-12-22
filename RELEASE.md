# HappyToHelp 0.4.120

A reply your agent marked for your own yes now shows on Today in your Business, with the exact words, whom they go to and a link to the approval page.

**What you can do now**

- **See the question where you look anyway.** When your agent marks a reply with `ask_owner`, for example because it promises a refund, credit, discount or price, it can put the question on your Today. You read the words that would go out and who would receive them, and open the approval page here to answer.
- **Trust what Today says.** Your Business reads the request here each time. If the customer writes again it stays, with a line saying that something new is there. The approval page shows you the message before you answer.
- **Not be asked about what can no longer be sent.** The request leaves Today once you have answered it, when it runs out, when the ticket is closed, when somebody else would now receive the reply, or when a fact the reply would mark as told has changed.

**What an agent can now do**

- **Pass the question on.** The answer to the held call carries `business_request`. The agent gives its `arguments`, unchanged, to `native_approval.reference` at the Business and the `need` it returns to `session.report`. The same call with the same `idempotency_key` returns the same ones.
- **Look it up.** `native_approval.read` finds marked replies too.
- **Ask afresh.** If a yes can no longer send the words, `ticket.asked_owner` says `no_answer` and the agent may write a reply that fits the ticket and ask again. Before, it was told to wait until the request ran out.

**Before you rely on it**

- Your installation must be paired with your Business, and the Business must be a version that takes such requests. Otherwise the agent gives you the approval link, as before, and nothing is lost.
- You still answer on the approval page here, not on Today. A yes covers that one reply only, also while a yes to ordinary replies is in force.
- There is no request for Today when somebody besides you has to answer, when the agent works for somebody else, or under policy catalogue 2. The approval link works in each case.
- Very long replies are cut on Today and marked as cut. The approval page has all of it.
- If the customer's data is erased or the customer is deleted while a request waits, Today can keep its own copy until the request runs out, unless your agent withdraws it there.
- On a ticket that another tool handed over, the request can stay on Today while mail cannot go out, for example because email is turned off for the workspace. A yes then sends nothing, and the page says that your yes is kept.
- A request that has left Today stays on the Agents page until it runs out. If what ended it is undone, for example the recipients change back, it can be answered there again, also after your agent has asked afresh. Each yes sends the words shown with it.

**Requests already waiting** can be put on Today too: the agent repeats its call with the same `idempotency_key`.

**No migration** and no new grant.

**You can undo** to 0.4.119 on the same stores. It was tried on synthetic data. An entry that is already on Today stays there with its old words after going back and cannot be opened from there; answer it on the Agents page or by the approval link.

### Upgrading from 0.4.119

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Then start 0.4.120 on the same stores. There is no migration.

Refresh tool discovery with `tools/list`. No grant needs renewing. For a marked reply that already waits, the agent repeats its call with the same `idempotency_key` and passes on the `business_request` it gets. See [Replies that need the owner's own yes](docs/AGENT-DOOR.md#replies-that-need-the-owners-own-yes).

### Returning to 0.4.119

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.119 Worker and bindings over the same stores and refresh tool discovery.

Marked replies keep waiting on this installation's `/agents` page, and a yes there sends once. 0.4.119 does not answer your Business about them, so one that is already on Today stays there with the words it last had, and its link does not open from Today. Answer it on `/agents` or by the approval link. Ordinary requests work as before. Never replay jobs, approvals or provider requests.

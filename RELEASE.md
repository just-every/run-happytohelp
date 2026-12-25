# HappyToHelp 0.4.135

**Stop and Pause now also stop HappyToHelp's own AI.** Until now they stopped the agents that connect to it, but not the assistant that is built in. It went on answering customers. That was a fault, and it is in every version from before 0.4.135.

**What is new**

- **One press stops both.** Stop in your Business, a pause it signs, and **Pause agents** in HappyToHelp now hold the built-in AI too. It answers no customer, offers no help, mails nobody, reads no new ticket for triage and writes no draft. An answer that is being written at that moment is thrown away.
- **Drafts wait too,** also the ones a teammate asks for. The ticket says so in one sentence.
- **No message is lost.** What customers write meanwhile waits with your team, as with AI replies off.
- **It says why AI stands still.** The AI page and Setup name the reason and what starts AI again.
- **Resume brings back the mode you had chosen, and takes up who still waits.** A customer who wrote last, whom nobody has answered and whose ticket is not solved, gets one answer. That holds for chats and for email tickets the assistant is on. If AI only drafts for your team, there is one draft instead. If AI is off, nothing happens. Your daily limits count.

**Know this before you press Resume:** with **Send automatically** on, AI then writes to everybody who still waits. If you would rather answer them yourself, choose **Draft for my team** or **Off** on the AI page first. You can do that during the stop.

**What stays**

- Turning AI replies off and on yourself works as before: what came meanwhile is not answered later.
- A signed rule that has run out is no stop, and without a Business nothing changes until you press Pause.
- Receipts, solved notices, surveys, the away message and workflow emails are not AI. They have [their own switches](https://github.com/just-every/run-happytohelp/blob/v0.4.135/docs/AGENT-DOOR.md#control-automatic-customer-notices).
- Your Business's rule on messages to customers holds the built-in AI also where your Business may only ask. When that rule ends, choose **Send automatically** yourself.

[The guide](https://github.com/just-every/run-happytohelp/blob/v0.4.135/docs/AGENT-DOOR.md#pause-and-stop-hold-the-built-in-ai-too) has the details.

**Until you have updated:** if you stop or pause your agents on an older version, also set **AI replies** to **Off** on the AI page.

**Before you rely on it**

- This was tried with invented customers and a stand-in for the AI provider, never with a real company or a real mailbox.
- An evaluation run finishes the case it is at before it waits. The search index of your articles and the key check in Setup go on, because neither writes to anybody.

**Coming from an older version**

You can go straight to 0.4.135. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.135/CHANGELOG.md).

**You can undo**, to 0.4.134 on the same stores. If your agents are stopped at that moment, read first what that does to AI replies.

### Upgrading from 0.4.134

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.135 on the same stores. **From 0.4.134 there is no migration** and no new setting. Never let both versions serve at the same time.

**If agents are stopped or paused when you update,** the built-in AI goes off within a minute and says why. When agents go on, the mode from before comes back and AI takes up customers who wrote since the update. **If a Stop of the Business has detached this HappyToHelp for good,** no Resume can come: AI goes off and stays off until somebody chooses a mode on the AI page. Tell the owner.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.135/CHANGELOG.md) name them, and the other steps there hold too.

Refresh tool discovery with `tools/list`. There is no new tool and no permission changed. After a Resume, do not turn AI replies on again: the mode from before comes back by itself, and AI takes up who still waits. A customer it has answered then no longer needs a reply from you, so read the ticket again before you write.

### Returning to 0.4.134

**First, if agents are stopped or paused right now:** 0.4.134 does not hold the built-in AI. On the way back it finds AI replies **Off** and leaves them off, also after Resume. Choose the mode on the AI page there when AI may write again. If you stop or pause agents on 0.4.134 later, set AI replies to **Off** yourself.

Settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.134 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **Customers who waited are not taken up by 0.4.134.** If you go back during a stop or in the first minutes after Resume, look through **Unassigned** and **With AI** for who still waits.
- **When you start 0.4.135 again,** it goes on from what it finds. If agents are still stopped, AI stays off. If they run and nobody chose a mode in between, the mode from before the stop comes back and AI takes up who still waits from that time.

**Where a Business may only ask, never go back further than 0.4.131.** The steps under **Returning to 0.4.133** say why.

**Back to a version older than 0.4.134, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.135/CHANGELOG.md) too, with the Worker you recorded. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

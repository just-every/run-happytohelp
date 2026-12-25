# HappyToHelp 0.4.136

If you keep Zendesk or Freshdesk, your team now finds one short private note on a ticket and can use it at a glance: the open question in one line, the reply to send, and one line that says what it rests on. Until now an open point left two notes, and the longer one repeated the question.

**What is new**

- **One note.** It reads like this:

  > Open question: Ask Grace: does order 8471 go with today’s pickup?
  >
  > Draft from HappyToHelp:
  > Hello Clara, I am checking whether your parcel leaves today and write to you this afternoon.
  >
  > Rests on ticket #2172. The customer does not see this note.

  On the tickets we tried, a ticket with an open question had about half as much to read. Nothing in them is cut off.
- **The question says whom to ask.** Whoever watches the desk is often not the one who knows. Your agent is told to begin with a name that it found in your rules or earlier answers, or else with whose work it is.
- **No name under a draft.** Whoever sends it signs it.
- **Your own rule goes first.** If you want a signature or another habit, write it under **Rules for the answers**, for example “Sign every draft with: The counter team”.
- **Your agent looks into the mailbox once more.** If people answer from Gmail, Microsoft 365 or another mailbox that HappyToHelp only reads, that one conversation is looked at again just before a draft or a private note is saved. If a colleague answered a moment ago, nothing is saved, and your agent reads the ticket again.

**What stays**

- With no earlier answer to rely on, the note says so: “No earlier answer behind this: check it.”
- If your agent asks first and writes the reply later, the question keeps its own note, and the draft only says that it is still open.
- Notes that already stand on your tickets stay as they are.

[The guide](https://github.com/just-every/run-happytohelp/blob/v0.4.136/docs/keep-your-desk.md#the-private-note) shows the note and explains each line.

**Before you rely on it**

- This was tried with invented tickets on stand-ins for Zendesk, Freshdesk, Gmail and Microsoft 365, never with a real one.
- The words of a question and a reply come from your agent. HappyToHelp asks it to be short and to name whom to ask, and cannot force it. If a note is too long for you, say so in a rule.
- If the mailbox does not answer at that moment, the draft is saved and your agent is told that nobody could check.

**Coming from an older version**

You can go straight to 0.4.136. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.136/CHANGELOG.md).

**You can undo**, to 0.4.135 on the same stores. The update itself sends nothing to a customer and writes nothing in your help desk.

### Upgrading from 0.4.135

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.136 on the same stores. **From 0.4.135 there is no migration.** There is no new setting, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.136/CHANGELOG.md) name them, and the other steps there hold too.

Refresh tool discovery with `tools/list`. There is no new tool and no permission changed.

**`happytohelp.outside_desk.draft` leaves one note.** Give `question` beside `content` in one call when something is missing. Until now that was refused, and an agent made two calls. If your own instructions say to ask first and by itself, change them, or a ticket gets two notes again. `question` without `content` still leaves a note that only asks. `rests_on` is needed with `content` as before. Begin the question with whom to ask, and write no name under the reply, unless a rule of the owner says otherwise. A newer reply carries the open question on; `takes_back` ends it. [Answer in the desk the company keeps](https://github.com/just-every/run-happytohelp/blob/v0.4.136/docs/AGENT-DOOR.md#answer-in-the-desk-the-company-keeps) has the rest.

**`happytohelp.conversations.draft` and `happytohelp.conversations.note`,** on a ticket whose `other_desk.source` is `mailbox`, can now answer `revision_conflict` because somebody wrote or answered in the mailbox since it was last read. Nothing was saved. Read the ticket again after about two minutes and decide afresh. `mailbox_note` in the result says that the mailbox did not answer, so nobody could check.

### Returning to 0.4.135

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.135 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **Notes stay on the tickets** as they are. 0.4.135 takes a note with a question above its reply for an ordinary draft: it does not list that question under `questions`, and the next draft does not repeat it. The question still stands in the note, so look at the open ones first. When you start 0.4.136 again, it knows them again.
- **An agent asks and drafts in two calls again.** 0.4.135 refuses `question` beside `content`.
- **A mailbox is not looked at again** before a draft is saved.

**Back to a version older than 0.4.135, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.136/CHANGELOG.md) too, with the Worker you recorded. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

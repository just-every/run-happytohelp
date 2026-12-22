# HappyToHelp 0.4.115

Your support agent can now write first to people you already deal with, leave alone whoever asks for it, and move a whole Zendesk account in over several files.

**What an agent can now do**

- **Write first, by email.** `happytohelp.conversations.start` sends service mail, such as a changed appointment, to 1 to 20 people already in your workspace. Each person gets their own conversation and never sees another person's address. It is not a newsletter tool. The result says who was left out and why: they asked not to be written to, mail to them bounced, their email is off, they are blocked or being erased, or no proven address is recorded. Repeating a call with the same key never mails twice.
- **Leave a person alone.** `happytohelp.people.do_not_write` marks a person who asked not to be written to, from the message in which they said so. A teammate can do the same from the ticket or contact page. The mark covers every ticket and every contact with that address, and can be taken back.
- **Move a whole Zendesk account.** An agent can import many files, one after another. Each review names the records it refuses, and `status` compares what arrived with what is in the workspace. `scripts/split-zendesk-export.mjs` makes the files from Zendesk's own exports, also for a catch-up after the mail has moved. Follow [Moving in](docs/moving-in.md).
- **Find who is waiting after a move.** `happytohelp.conversations.list` takes `moved_in` and `source_ticket_id`. `note_count` now counts imported notes and notes added by connected tools.

**Who approves a first message**

- The owner is asked every time and sees the exact words, each person who gets them and each person left out. The yes covers only that.
- **Exception: a call can send without asking.** If your company policy has its own limit for outside messages, that rule decides instead. Inside the limit, the agent writes to these people and nobody is asked first. To see every first message, set a review for outside messages, or do not give this grant.

**What the do-not-write mark does**

- Held back: confirmations, solved and closed notices, surveys, workflow and problem notices, automatic AI answers by email, replies scheduled before the mark, and first messages.
- Still sent: a direct reply by a teammate or an agent, automatic answers outside email such as in a chat they open, and account mail such as sign-in links.

**Grants.** Two scopes are new: `happytohelp.conversations.start` and `happytohelp.people.do_not_write`. Agents you already have gain neither until the owner gives them. The changes to moving in and to lists keep their scopes. A signed `/2` policy must list the surface `happytohelp.conversations.start.customer`, or every first message is refused.

**Also changed.** A follow-up ticket shows its own reference in mail. Before, it showed "Request #FOLLOWUP".

**What to know**

- First messages leave at 10 a minute unless your installation sets another pace. The rest wait. If agents are paused when a message's turn comes, it is not sent, and resuming does not send it later. Its status says so. The same holds when the person asks not to be written to while it waits.
- An address that somebody only typed into another tool's form is not proven, so a first message never goes there.
- Known bounces come from delivery reports and from Resend's delivery events. Other bounces are not known.
- The mark does not stop a direct reply, also when the agent has a standing yes for replies. The result says that the mark is there, and so does the approval when the owner is asked.
- A mark on a contact who only typed an address in a chat covers that contact, not other contacts with the address.
- Mail already held for a provider key is not checked against the mark again when it is released.
- A ticket that an import file refused is remembered as refused. Correct the file before you apply it, or undo that file first.
- Zendesk due dates, private-group tickets, suspended tickets and the blocklist do not come across. The guide says what a person does with each.
- Large accounts take time. An invented shop with 4,000 tickets made 69 files and took 40 minutes on one local machine. No real Zendesk account was used in the checks.

**There is one migration,** `375_started_conversation_erasure.sql`. It adds one trigger that stops an approval from being saved while a person it names is being erased. It changes no existing row.

**Before you undo:** 0.4.114 ignores the do-not-write mark. It can write to somebody who asked not to be written to. Read the steps below first.

### Upgrading from 0.4.114

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Apply `375_started_conversation_erasure.sql` once after 374, then start 0.4.115 on the same stores. It adds one trigger, changes no existing row and needs no backfill.

Refresh tool discovery with `tools/list`. To let an agent write first or set the do-not-write mark, the owner renews its grant with `happytohelp.conversations.start` or `happytohelp.people.do_not_write`. Without that, nothing changes for the agent. Check the company policy before you give the first one: a limit for `external` work lets a call send without asking. A signed `/2` policy must list `happytohelp.conversations.start.customer`. Follow [Write first](docs/AGENT-DOOR.md#write-first-to-people-the-company-already-deals-with) and [Leave a person alone](docs/AGENT-DOOR.md#leave-a-person-alone-who-asks-for-it).

### Returning to 0.4.114

**0.4.114 ignores the do-not-write mark. It can write to somebody who asked not to be written to**, for example with a confirmation or a notice that their ticket was solved. Before you return, write down everyone whose `do_not_write` is set in `happytohelp.people.read`. Then keep outgoing email off in **Settings → Email**, or block those contacts, until you no longer need the older version.

Let first messages that still wait leave before you return, or accept that they are lost: 0.4.114 does not send them and does not say so. Pause and drain again. Restore the recorded 0.4.114 Worker and bindings over the same stores and refresh tool discovery. Keep migration 375 and its ledger entry. 0.4.114 runs with its trigger in place. Conversations that an agent started stay as ordinary tickets, and imported records stay. The two new tools are gone until you upgrade again, and a first message that still waits for a yes cannot be approved. Marks stay on their contacts and count again after an upgrade, with one exception: 0.4.114 removes a mark when your site sends new signed details for that customer. Compare your list after you upgrade again. Never replay jobs, approvals or provider requests.

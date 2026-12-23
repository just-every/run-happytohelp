# HappyToHelp 0.4.123

A new company that wants to be asked first starts quiet, answers your people write in their own mailbox show in the ticket, HappyToHelp can read a Microsoft 365 mailbox without writing to it, and your own agent can leave drafts on any installation.

**What you can do now**

- **Start without a word to anybody.** When your company's rule is "ask me first" for messages to customers, a new installation sends them nothing by itself: no away message, no "Request received", no "solved", no rating request, and the assistant starts in Draft. **Settings → Workspace → Notifications** shows each automatic message with one lasting switch. The assistant has its own under **Settings → AI**.
- **Know that the assistant follows the same rule.** The built-in assistant could answer customers by itself although your Business said to ask first. It now goes to Draft, and the AI page says why.
- **Go on answering in your mailbox.** What your people write in a connected Gmail, Microsoft 365 or IMAP mailbox itself now stands in the ticket as the team's, and is mailed to nobody.
- **See who waits in a Microsoft 365 mailbox**, a shared one too, before you move anything. HappyToHelp only reads it. Microsoft asks for an app your company registers; [the steps](docs/moving-in.md#microsoft-365) are written out.
- **Let your own agent draft replies.** Any installation will do, with no Run Edit Run Business and no email. The agent reads what waits and leaves a reply in your reply box. Only you can send it. [How to set it up](docs/connected-applications.md#let-your-own-agent-draft-replies).
- **Hear when a mailbox stops.** If a connected mailbox stops letting HappyToHelp in, or its provider has been silent for hours, each owner gets one mail about it. The mailbox page says in plain words what happened and what to press.

**What an agent can now do**

- Read every time as an ISO time beside its number.
- Ask to write first to one customer who has never written, with `new_person` in `happytohelp.conversations.start`. The owner sees that person, how the company knows them and the exact message. Only his yes adds the person and sends it.
- Turn the away message on or off and set its words, with `happytohelp.away_message.set`. Turning it on or changing the words asks as a message to customers does.
- See which arguments a tool did not know, in `arguments_not_used`, instead of taking a whole list for a narrower one.

**Mended**

- Mail that a provider lists but does not hand over is asked for until it comes. It was given up after three tries, and an empty copy was kept.
- When a teammate writes to a client with the office in copy, the client is the customer on the ticket, not the teammate.
- Gmail mail that is moved into the Inbox later comes in.
- "Request received" and "solved" leave from the connected mailbox the customer wrote to, and nobody gets "Request received" for old mail or after a teammate has already answered.
- An old conversation comes in without the one file that is too big, and says so.
- A later import file is planned from the records it changes, so it stays quick with thousands of them. A refused undo names the newer files to undo first.

**Before you rely on it**

- **A new owner without mail still needs a link.** Sign-in works with a mailed link, a one-time link from the command the sign-in page names, or your password. Opening HappyToHelp from your Business in one step is not in this release.
- The quiet start is for new installations. If you say "ask me first" later, the assistant goes to Draft, but the away message and the two emails stay as they are until you switch them off.
- An answer written in the mailbox shows only if it is fetched before the customer writes again. In a trial with 15 such answers, 13 showed and one supplier order rightly stayed out. **One answer was missing**, because its customer had written again first.
- Replies sent while a mail provider is down can end as "unknown". Five did in that trial and never left. HappyToHelp does not send them again: look in the sent mail, and write again if they are not there.
- In a shared Microsoft 365 mailbox, answers count only if Microsoft keeps a copy there. The steps say how to turn that on.
- An agent's request to write to a new person has only the approval link so far. It does not show on your Business's Today.
- **No real Gmail, Microsoft 365 or IMAP mailbox was used.** All of this was tried on synthetic data and played providers.

**What the update changes for what is already there**

- **The assistant.** A workspace whose Business asks before customer messages, also by a general rule, goes to Draft within a minute of the update. The owner may choose automatic again on the AI page.
- **A connected mailbox.** Answers written there since the last look begin to show in tickets. "Request received" and "solved" leave from that mailbox instead of the workspace's sender. Mail of which only an empty copy was kept is asked for again.
- Your automatic messages, the away message, waiting requests, a lasting yes and scheduled replies stay as they are. In our trial the update itself sent no mail.

**No migration**, and no new grant except for the new away message tool.

**You can undo** to 0.4.122 on the same stores. It was tried on synthetic data. **First cancel replies that agents have scheduled**; read below why.

### Upgrading from 0.4.122

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. There is no migration: start 0.4.123 on the same stores.

Refresh tool discovery with `tools/list`. Answers carry an ISO time beside each number, `happytohelp.conversations.start` takes `new_person`, and there is one new tool, `happytohelp.away_message.set`, which needs its own permission. A client that reads a mailbox's `error_code` now finds a sentence there, and the ticket it is about in `error_ticket`. `AUTOMATIC_MESSAGES` (`on` or `off`) is a new, optional setup answer that counts for new workspaces only. Look at the AI page after a minute: under a Business that asks before customer messages it now says Draft.

### Returning to 0.4.122

**First cancel the replies that agents have scheduled and that still wait.** Let the agent list those tickets with `happytohelp.conversations.list` and `{"scheduled_reply":"waiting"}` and take each back with `happytohelp.conversations.unschedule`, or cancel them on each ticket under **Schedules**. Otherwise one can fall due during the change, and 0.4.122 decides alone what becomes of it. **Disconnect a Microsoft 365 mailbox that is only read**, since 0.4.122 cannot read one. Let mail that a provider still holds back arrive first: 0.4.122 does not know those notes and will not ask for it again.

Then pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.122 Worker and bindings over the same stores.

- **The away message comes back.** 0.4.122 does not know its switch, posts it whenever the team is away, and has nothing to turn it off. "Request received", "solved" and the rating request stay as you set them.
- The assistant stays in Draft until somebody chooses automatic on the AI page, and 0.4.122 no longer changes it when the Business asks first.
- Answers written in the mailbox stay in their tickets, but new ones do not come in. "Request received" and "solved" leave from the workspace's sender again.
- People added by an owner's yes stay. Other requests keep waiting, and the owner's yes sends them once.

Never replay jobs, approvals or provider requests.

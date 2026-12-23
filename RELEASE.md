# HappyToHelp 0.4.121

See who waits in Zendesk or a mailbox your people still answer from, compare your agent's own answers with the last 90 days before it writes to anybody, and give your own yes to every reply about money.

**What you can do now**

- **See who waits, in the first hour.** Keep answering in Zendesk or in your mailbox. Your agent sees who waits there, longest first, and can prepare drafts. HappyToHelp only reads: it sends nothing, answers nothing and marks nothing as read there. Connect Zendesk under **Move in**, or a mailbox under **Settings → Email**, with its IMAP server and an app password or with Google sign-in.
- **Compare before you switch on.** After importing your old tickets, your agent can write what it would have answered to up to 90 days of messages, without seeing what your people wrote. **Reports → Before you switch on** then shows both side by side, wrong answers first, with a line for answers that speak of money when your people did not.
- **Decide about money yourself.** HappyToHelp itself now holds each reply, message or help article from your agent that gives, promises, refuses or changes money, or names a price you have not published. It waits for your yes to exactly those words, also when you have allowed ordinary replies. Before, this depended on your agent marking the reply.
- **Give a yes that ends.** A yes to ordinary replies now has a last day: 90 days ahead, or 30 days or a year if you choose. After that day the next reply asks you again. The Agents page shows the day.
- **Know what you are answering.** The approval page says at the top when the customer has written again, has asked for no more mail, or is still waiting in the desk where your people answer. It also says why a reply was not sent, and when your agent has taken its question back.
- **Trust the mail settings.** Settings says **Receiving** only once a mail has arrived at that address.

**What an agent can now do**

- Take back a question you have not answered, with `happytohelp.conversations.withdraw`.
- Open a list of who waits with `oldest_first`, read `older_waiting` and `followed_mailboxes`, and give you each ticket's own link in `url`.
- See that a draft is already waiting, in `ticket.draft_waiting`.
- Record how its answers compare, with `happytohelp.switch_on.compare`.

**What changes for agents and connected applications**

- **An agent must say what a reply does about money.** `happytohelp.conversations.reply` and `happytohelp.conversations.start` take `money`, `none` or `decides`. Where nobody reads the message first, a call without it is refused, nothing is sent and the refusal says what to add.
- **A reply over the API cannot decide about money.** It returns 409 `owner_yes_required`, or 409 `money_unstated` when the customer asked for money and the reply does not say. `reply` on the API's own `/mcp` needs `money` on every call. Send such a reply from the inbox, or let the company's agent send it.
- **Replies by the built-in AI and by a connected computer** go to a person when they are about money. The built-in AI may still repeat what a published help article says for everybody.

**Mended**

- When a teammate answers from their own mailbox and copies support, the customer no longer gets the same answer twice.
- When your policy asks you about every ticket change, your yes now also sends the customer notice named on the request.
- A dependency that reads HTML mail was updated. The weaknesses reported for the older version could not be reached here.

**Before you rely on it**

- HappyToHelp reads words about money in twelve languages, and only the plainest ones in others. Some promises can be said in ways no list knows. Then it depends on what your agent says in `money`.
- A company policy can still let small sums go: only a rule for `money` that lets it run and has a limit. See [Money needs the owner's own yes](docs/AGENT-DOOR.md#money-needs-the-owners-own-yes).
- A followed mailbox is read back 30 days, at most the newest 5,000 messages, every five minutes. An answer sent from a program that keeps no copy among the sent mail is not seen. Newsletters and automatic mail are left out and counted.
- A reply sent from HappyToHelp to somebody who waits in another desk leaves from another address and does not show there. The approval page says so. Let your people send the draft instead.
- Google sign-in needs your own Google app. An app password is quicker. It could itself send mail, but HappyToHelp stores no sending server for such a mailbox. Following a Microsoft 365 mailbox is not possible.
- Your agent judges its own answers, and one model can judge the same answer differently twice. Read the wrong ones and the ones about money yourself. HappyToHelp cannot know who is still your customer: give your agent today's list.
- All of this was tried on synthetic data and played providers.

**What the update changes for what is already there**

- Requests that wait keep waiting, with or without `ask_owner`, and your yes sends them.
- A lasting yes you gave before keeps working without a last day. Replies about money are now asked under it too. To give it a last day, take it back; the next reply asks you again.
- If your agent already follows your Zendesk, its list now also shows who wrote in the 30 days before you began.

**One migration**, and no new grant.

**You can undo** to 0.4.120 on the same stores. It was tried on synthetic data. Read below what 0.4.120 does not hold.

### Upgrading from 0.4.120

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Apply `377_switch_on_verdicts.sql` once after 376, then start 0.4.121 on the same stores. It adds columns to `switch_on_turns`, changes no existing row and needs no backfill.

Refresh tool discovery with `tools/list` before an agent writes to customers again: it must now send `money` with each reply. No grant needs renewing: `happytohelp.conversations.withdraw` comes with the grant for replies and `happytohelp.switch_on.compare` with the one for drafts. If your own code replies over the API, let it handle 409 `owner_yes_required` and `money_unstated`. See [Money needs the owner's own yes](docs/AGENT-DOOR.md#money-needs-the-owners-own-yes).

### Returning to 0.4.120

**0.4.120 does not hold replies about money by itself, and a yes to ordinary replies has no last day there.** Take that yes back on the Agents page before you return if you do not want this.

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.120 Worker and bindings over the same stores and refresh tool discovery. Keep migration 377 and its ledger entry; 0.4.120 does not use its columns.

Replies marked `ask_owner` by an agent keep waiting, and your yes sends them once. A request that HappyToHelp itself held because of money is refused when approved in 0.4.120, and nothing is sent; the agent asks again. A followed mailbox is not read in 0.4.120 and cannot send. It goes on being read when you upgrade again. A lasting yes keeps the last day you chose, which counts again after an upgrade. Never replay jobs, approvals or provider requests.

# HappyToHelp 0.4.118

Your support agent can now see the customers who wait for an answer in a Zendesk you still use, and a reply it marks as giving something away waits for your own yes.

**What an agent can now do**

- **See who waits in Zendesk.** `happytohelp.conversations.list` with `needs_reply: true` also lists customers who wrote in Zendesk after HappyToHelp began to follow it, while the ticket is New or Open there. `other_desk` gives the ticket number and status there.
- **Bring Zendesk up to date.** `happytohelp.import.zendesk.pull` and `.status` do it over your Zendesk connection. The first pull waits for one yes from you. Later pulls run without asking.
- **Ask you before giving something away.** It sets `ask_owner` on a reply that gives a refund, credit, discount or price, or goes beyond what you promised. That reply waits for you whatever you allowed before, and your yes sends that reply only. This is also how it asks you a question.
- **Show where a draft has its details from.** Dates, amounts, order numbers and payments are listed as written down, said only by the customer, or not found. You see the same list on the approval page.
- **Read and set AI replies.** `happytohelp.ai_replies.read`, `.draft`, `.off` and `.auto`.
- **Open held mail.** `happytohelp.held_mail.list`, `.read` and `.release` do what the **Suspended** page does.

**Before you rely on it**

- A reply that promises money and is **not** marked still goes out under a lasting yes. HappyToHelp does not read the words to decide.
- The Business does not show a marked reply yet. Your agent must give you its approval link.
- If the customer writes again, or another reply is sent, before you answer a marked reply, your yes sends nothing and the agent must ask again. So the agent should tell the customer first, then ask.
- Tickets that already waited in Zendesk before HappyToHelp began to follow it are not in `needs_reply`. List them once with `moved_in: true`.
- An answer sent from HappyToHelp does not show in Zendesk. While your team answers there, let the agent save drafts.
- Released mail whose sender is not proven is not in `needs_reply`. The agent finds it under `released` in `happytohelp.held_mail.list`. Held mail is deleted after 14 days.

**Start and keep the Zendesk copy**

By pull: in Zendesk Admin Center, open **Apps and integrations → APIs → OAuth clients** and add a client of kind **Public**, with the redirect URL `https://<your HappyToHelp>/api/move-in/zendesk/callback` and the scopes `read` and `hc:read`. In HappyToHelp, open **Settings → Move in existing support history → Zendesk**, enter your subdomain and the client's identifier, choose **Connect** and allow it. The agent then pulls about once an hour. You take the yes back on the **Agents** page.

By file: an agent with its own read access to Zendesk sends the changed tickets with `happytohelp.import.upload`, `.plan` and `.apply`. `scripts/split-zendesk-export.mjs --previous` also carries over tickets deleted or marked as spam there. Send a file only when something changed: each applied file adds about half to one megabyte to the database per thousand tickets. A policy that asks about access changes asks for every file.

Following sends nothing to any customer and no unread mail to you.

**Your policy can now be your yes**

A rule in your company's policy that names customer sends and lets them go is your yes, for every kind of send, and nothing asks first. With only a rule for all classes, or no rule, the first of each kind still asks. A limit, review or approval rule, a block, Stop and a marked reply decide as before.

**What changes for owners who get mail today**

- While an agent answers customers, a message in a ticket it looks after mails you only when it has waited 8 hours without an answer, once for that wait. This replaces the one-hour and one-day waits of 0.4.117. If the agent's answer waits for your approval, the mail is called **An answer waits for approval** and links to it.
- A ticket that a person took over, or that was handed to a person, mails after about a minute as before. When the agent's access ends, what was held back goes out.
- An agent counts as answering for seven days after a reply, sent or waiting for approval.

**Grants.** The pull and its status use the existing `happytohelp.import` scope. Seven scopes are new, each a tool's own name: `happytohelp.ai_replies.read`, `.draft`, `.off` and `.auto`, and `happytohelp.held_mail.list`, `.read` and `.release`. Agents you already have gain none until the owner gives them. Changing AI replies needs the sponsor's permission to manage Settings, and held mail needs permission to manage conversations. A draft's details are checked only against records the grant opens: without the facts, people and articles scopes it shows less.

**One migration** adds an index and changes no row.

**You can undo** to 0.4.117 on the same stores. It was tried on synthetic data.

### Upgrading from 0.4.117

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Apply `376_waiting_in_other_desk.sql` once after 375, then start 0.4.118 on the same stores. It adds one index, changes no row and needs no backfill.

Refresh tool discovery with `tools/list`. To let an agent read and set AI replies or open held mail, the owner renews its grant with those tools' own names. Follow [Work beside a Zendesk that is still in use](docs/moving-in.md#work-beside-a-zendesk-that-is-still-in-use), [Replies that need the owner's own yes](docs/AGENT-DOOR.md#replies-that-need-the-owners-own-yes), [Decide whether AI answers customers by itself](docs/AGENT-DOOR.md#decide-whether-ai-answers-customers-by-itself) and [Find held mail](docs/AGENT-DOOR.md#find-held-mail-and-release-it-into-a-ticket).

### Returning to 0.4.117

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.117 Worker and bindings over the same stores and refresh tool discovery. Keep migration 376 and its ledger entry.

0.4.117 does not follow Zendesk. Its `needs_reply` leaves out customers who wait there, and a later file refuses a ticket that changed, as before. Imported tickets, messages and released mail stay as ordinary tickets. A reply marked `ask_owner` or a first pull that still waits for a yes is refused when approved in 0.4.117, and nothing is sent or read; the agent asks again. A first send under a policy rule that names customer sends asks again unless a yes is already recorded. The new tools are gone until you upgrade again, and unread mail follows the one-hour and one-day waits of 0.4.117 again. Never replay jobs, approvals or provider requests.

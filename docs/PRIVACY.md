# Personal data in HappyToHelp

This page is for whoever runs a HappyToHelp installation: you and your team, the
people who deploy it and answer customers with it. It explains what HappyToHelp
stores about your customers, what it sends to other services, and how to erase or
hand over one customer's data when they ask.

This page describes what the code does. It is not a privacy policy for your
customers, and it is not legal advice.

A few words used on this page: a **workspace** is one support space with its own
inbox, widget and team (the API calls it a *project*, so paths below say
`projectId`); **owners**, **admins** and **operators** are the roles on a
workspace's team (the dashboard shows the operator role as **Agent**).

## The short version

- Everything is stored where you run HappyToHelp: in your own Cloudflare account, or
  [on your own computer](#on-your-own-computer).
- Data leaves it through what you set up: providers such as an AI model or an email
  service, a help desk you connect, and any agent you let in. Such an agent sends what
  it reads to whoever runs its model, also when it runs on your own computer.
- Mail can go through Run Edit Run. If you deploy from a computer connected to a Run Edit
  Run Business and choose nothing about mail, the owner's sign-in links do. Your customers'
  mail does only with a conversation mailbox from Run Edit Run. See
  [Mail through Run Edit Run](#mail-through-run-edit-run).
- Customer data is kept until someone erases it. Nothing deletes it on a schedule,
  apart from the few exceptions in [How long data is kept](#how-long-data-is-kept).
- To remove a customer's personal data, use **Erase personal data…**, not
  **Delete**. **Delete** only hides and blocks the contact.
- Erase contacts and disconnect a help desk you keep **before** you delete a workspace.
  Once a workspace is deleted, nobody can sign in to do it.

## Where your data is stored

### In your Cloudflare account

An online installation stores everything on this page in its own Cloudflare account, in
two places:

- **D1**, Cloudflare's database (the Worker reaches it through the `DB` binding):
  accounts, workspaces, contacts, conversations, messages, customer context, and AI
  and email records.
- **R2**, Cloudflare's file storage (the `FILES` binding): uploaded files, namely
  conversation attachments, attachments on inbound email, files that an agent hands
  over to send with a mail, screenshots from paired
  computers, brand images and files staged while importing knowledge.

Your own accounts, and those of your teammates, are stored in the same database:
name, email, password hash, sessions and settings.

### On your own computer

A copy that you [run on your own computer](../README.md#run-it-on-your-computer) keeps the
same tables and files on that computer's disk, in the folder you start it from. D1 and R2
on this page then mean the local ones in `.wrangler/state`. The settings and keys are in
`.dev.vars`, also the one that opens the encrypted key to a help desk. Whoever can read
that folder can read all of it, and a backup or sync of the folder copies it.

For Freshdesk with your own agent, the guide says
[what leaves the computer, what stays and who could do what](keep-your-desk.md#on-your-own-computer-without-a-cloudflare-plan).

With [Freshdesk desktop notices](keep-your-desk.md#get-a-desktop-notice-for-freshdesk), the timer asks the signed-in desktop to
show that a private draft or question is ready. The notice contains no ticket link, name, reference or message.
Anyone looking at that screen or its notification history may see it. The timer keeps a connection fingerprint,
work identifiers, times and the last notice command result under `~/.config/happytohelp/desk-watch`.
Its last agent output may include private information. `off` removes the timer's files. It cannot clear desktop
history or your agent's records. An answer with a question reference can start your agent again. Its model
provider may then see ticket details and private notes just as on other starts.

With [job card lookups](keep-your-desk.md#let-your-agent-check-a-job-card), each service you select
learns when the timer checks its tools. On a lookup it receives the desk ticket number, using its
own connection. For a local folder, the timer keeps its path and identity. The model provider can
see the card even when it came from a local file. A draft and the last agent output may include
facts from it. The timer saves tool names and fingerprints of the connections and definitions.
It keeps the ticket and message identifiers for the current start. Replacing the selection keeps
the history of starts. Removing the timer does not delete other services' records.

[Asking Freshdesk to notify a colleague](keep-your-desk.md#ask-freshdesk-to-notify-a-colleague) is a separate
choice. It can put private ticket text in email and phone previews, even on a local installation.

## What HappyToHelp stores about each customer

HappyToHelp calls each customer a **contact**. The tables below list everything it
keeps about a contact, which D1 table holds it, and when it is collected. Table
names are given so you can find the data yourself if you need to.

### Identity and conversations

| What | Stored in | When it is collected |
| --- | --- | --- |
| Name, email and verified identifier (`external_id`, the ID your site passes when it verifies a visitor) | `contacts` | Your site or the widget supplies them, the contact edits them in the widget, an inbound email arrives, or an operator enters them. |
| The name and email the contact typed, phone, block state/date, last seen, widget open state, browser timezone/language, request-observed IP/country/user agent, and signed business details | `contacts.metadata_json` | Widget sessions and presence events, and operator edits. |
| Widget sessions | `sessions` (a hash of the session token, with a 30-day expiry) | Each widget session. |
| Messages | `messages` | Every message in a conversation, including replies from operators and the AI. |
| Attachments | Rows in `media`, with the files in R2 | Uploads from the widget, the dashboard and inbound email. |
| Files that wait to go with a mail | `agent_files`, with the bytes in R2 | An agent you let in hands one over. Once sent it is an attachment. |
| Internal notes, conversation participants and read state | `conversation_notes`, `conversation_participants`, `conversation_reads`, `context_tracked_events` | Operator actions and widget read receipts. |

Assignment changes retain the server-authored target and actor in
`context_tracked_events`. Teammate email intents retain message IDs,
recipient user IDs and revision frontiers in `operator_notification_activity` and
`operator_notifications`; message text and addresses remain in their existing
source tables. Provider attempt identity prevents uncertain sends being replayed.

### Activity and customer context

**Customer context** is the feature that builds a picture of a contact (evidence,
profiles, insights and summaries) from their messages and activity. The work is done
by the **context model**, the AI model you name in `CONTEXT_MODEL`. Page visits and
widget activity are stored only once the contact's consent is recorded in
`context_subjects.consent`, either through the customer-context API
(`PUT /api/customer-context/{projectId}/{subjectId}/consent`) or by a legacy import.

| What | Stored in | When it is collected |
| --- | --- | --- |
| Page visits | `context_tracked_events` (`PAGE_VIEW` URLs) | The widget sends them when contact tracking is on for the workspace. They are stored only if the contact's consent is recorded. |
| Widget activity | `context_actions` | The same consent rule applies, and the bot must also be enabled for the contact. Once a context model has analysed the activity, it is summarised and the raw records are deleted. |
| Evidence, profiles, insights, activity summaries and context jobs | The `context_*` tables | Built by the context model from the messages and activity above. |

### Facts from other tools

| What | Stored in | When it is collected |
| --- | --- | --- |
| What another tool said about a customer, such as a payment, a parcel or a booking: the text, amount, dates, the tool's name, its reference and link, the address it gave, and when the customer was told | `context_tracked_events` (`CUSTOMER_FACT`) | An agent or another tool records it through the agent door. |

A fact can name the address of somebody who is not a contact yet. It then waits under
**Contacts**, in **Facts waiting for a customer**, where a teammate who may edit
contacts can remove it. To answer an access request, they can read the facts about one
contact, and those waiting under its address, with
`GET /api/management/projects/{projectId}/contacts/{contactId}/facts`.

### AI, email and delegated work

| What | Stored in | When it is collected |
| --- | --- | --- |
| AI generations | `ai_generations` (the instructions, the generated text, and in `options_json` the operator's draft and any instructions they gave the drafting assistant), `ai_attempt_events` (provider event logs) and `ai_round_usage` (token usage only) | AI replies, suggestions and draft assist. |
| Delegated work | `local_jobs`, `local_events`, `local_attachments` | When an operator sends a conversation to a paired computer (see [Local agent](../local-agent/README.md)). |
| Email delivery log | `email_deliveries` (recipient, subject and delivery state; no message body) | Notification and transcript emails. |
| Inbound email evidence | `inbound_emails.evidence_json` (envelope sender, header From, subject and a fixed set of headers; the body itself becomes a message) | Each inbound email, so HappyToHelp can tell automatic mail from mail a person sent. Also whether an agent marked the message as automatic. |

### A help desk you keep

**Optional Freshdesk colleague.** When an owner or admin confirms a choice, HappyToHelp keeps the staff
number, display name and a fingerprint of the identity and connection in `outside_desks.reviewer_json`.
The audit records who changed the setting and whether they turned it on. Changing or removing the choice,
losing the match, reconnecting or disconnecting clears the old identity. The note history records an
attempt to request a notification and a check after a lost response, without adding a recipient address.
It cannot tell you who received a copy.

| What | Stored in | When it is collected |
| --- | --- | --- |
| The connection | `outside_desks` (the account, the encrypted key, the name answers go out in, the times to the first answer and aggregate search coverage with times), `outside_desk_authorizations` (a Zendesk sign-in that is under way) | When an owner or admin [connects Zendesk or Freshdesk](keep-your-desk.md). |
| Open tickets there | `outside_tickets` (number, address, subject, the customer's name, a SHA-256 hash of the customer's email address, the last message's number there and when HappyToHelp learnt of it and, while they wait, one line of that message) | At a look or a first read by number. Never the conversation. |
| Notes and answers | `outside_writes` (what your agent wrote there, the comparison result, different words from a later public reply and, for a numbered question, its reference and the number of the private note that answered it) | When your agent writes in that desk and when HappyToHelp checks what followed. |
| Rules for the answers | `outside_rules` | When you write one, or your agent keeps one from a correction. |

**[Check for follow-up](keep-your-desk.md#check-for-follow-up)** reads ticket summaries and threads
on demand. It returns public previews with sender and message identifiers to an authorized reader.
It skips known erased tickets, stores no new ticket or message text and leaves the saved waits alone.
The provider still holds its own records. An agent, its chat and model provider may keep what they see.
A separate numbered read can show private notes and add a previously unknown ticket here.

Older records can still include unchecked replies until the text is deleted. Those replies no longer count as corrections.

### Kinds of answer your agent names

| What | Stored in | When it is collected |
| --- | --- | --- |
| The names of the kinds | `answer_kinds` (the words your agent chose, such as "how to reset a password"; it is told never to put a customer's name or details there) | When your agent names the kind of a reply here, or of a draft or answer in the desk you keep. |
| What became of each answer | `answer_kind_marks` (the id of the request, reply, draft or answer, whether a person said yes or no to it, and the standing yes it went out under; no words) | At the same moments. A mark goes with its reply, draft or answer when that is deleted. The mark of a request and the name of a kind stay until the workspace is deleted. |

### Request counters and imports

| What | Stored in | When it is collected |
| --- | --- | --- |
| Request counters | `abuse_counters` (the limit's name, a SHA-256 hash of what is being limited, such as a visitor ID, conversation ID, client address or account ID, and a count; never the raw address) | Visitor, registration and workspace-creation requests. The scheduled job removes each counter once its window ends, which is at most one day. See [Limits and AI ceilings](PUBLIC-LIMITS.md). |
| Imported conversation buckets | `conversation_buckets.metadata_json` (the original bucket record, including any conversation summary) | Only if you [imported data from the original HappyToHelp service](../OPERATIONS.md#import-data-from-the-original-happytohelp-service). |
| Legacy import archive | `legacy_import_rows` (the source rows exactly as imported) | Only if you imported data from the original HappyToHelp service. |

## What is sent to outside services

Customer data goes to a service only after you set its credentials, connect it or let it
in. Each one keeps what it receives under its own terms. This list is the same for a copy
on your own computer, except for email.

- **AI models** (OpenAI, Anthropic, Google, DeepSeek, xAI or OpenRouter, chosen per
  AI profile): to draft replies and suggestions, HappyToHelp sends the conversation
  transcript, the contact's name and email, internal notes, customer-context
  evidence (when consent is recorded), and whatever knowledge or conversation
  history the AI's tools look up.
- **Context model** (`CONTEXT_MODEL`): the contact's messages, widget activity,
  evidence and existing profiles, to build profiles, summaries and insights.
- **Semantic knowledge search** (OpenAI embeddings and `QDRANT_URL`): search
  queries, which may contain text from a conversation. What gets indexed is your
  published knowledge, not customer data.
- **GitHub** (when repositories are connected): searches the AI makes in your
  repositories, which may contain text from a conversation.
- **Email** (`EMAIL_PROVIDER`: Resend, Cloudflare Email, SendGrid or Mailgun, or
  [Run Edit Run](#mail-through-run-edit-run) with a conversation mailbox):
  - reply notifications to contacts include the message text
  - notifications to operators include the customer's message
  - transcript emails include the whole transcript

  Inbound email arrives through the mailbox you configure. Replies in a ticket that uses a
  connected Gmail, Microsoft 365 or IMAP mailbox leave through that mailbox. See
  [Email and integrations](../src/modules/integrations/README.md).

  On your own computer, as the README sets it up, HappyToHelp sends none of this mail and
  keeps no copy of it. That holds back its own mail only, and nothing else in this list.
- **A help desk you keep** ([Zendesk or Freshdesk](keep-your-desk.md)): the key to it, which
  tickets are asked for, and the notes and answers written there. A public answer there
  goes to the customer from that desk, also when HappyToHelp's own email is off.
  If you [choose a Freshdesk colleague](keep-your-desk.md#ask-freshdesk-to-notify-a-colleague), HappyToHelp reads staff and
  availability records and shows eligible names and addresses to the operator choosing. It sends the selected
  staff address back to that desk with each eligible private note. Freshdesk may email the note and customer
  details. Check templates, watchers, rules, forwarding and device previews. Only the desk controls delivery.
  Turning this off, erasing data here or replacing the note cannot withdraw copies already sent.
- **An agent you let in**, with [a key you make](AGENT-DOOR.md#let-your-own-agent-in-with-a-key)
  or through a Business: what it reads, such as messages, names, email addresses and
  private notes, here and in a help desk you keep. The agent sends that to whoever runs its
  model, such as Anthropic or OpenAI, and may keep its own record of it.
- **Paired computers**: when an operator delegates a conversation, HappyToHelp sends
  the transcript, the contact's name and email, and internal notes to that
  operator's own paired computer. The agent running there may pass it on to its own
  model provider.

Erasing a contact in HappyToHelp does not reach copies a provider already holds or
anything already sent by email.

### Mail through Run Edit Run

[Run Edit Run](https://runeditrun.com) is a separate service. Whether it receives mail from
an installation you run yourself depends on how you set up mail:

| Your setup | What Run Edit Run receives | Whose mail |
| --- | --- | --- |
| On your own computer, as the README sets it up | No mail | Nobody's |
| Online, with email off (`MAIL_PROVIDER=none`) | No mail | Nobody's |
| Online, with your own email provider | No mail. It goes to your provider | Nobody's |
| Online, with Run Edit Run's **owner-only relay** | The owner's address and the sign-in mail with its one-time link. A mail check can also send the owner a fixed text without customer data | Only the owner address you configured. Customers and teammates get no mail |
| Online, with a **conversation mailbox** from Run Edit Run | Mail out: every address it goes to, copies included, the subject, the whole text and the attached files. Mail in: the whole email, with its sender, headers and files | Customers, people in copy, teammates and the owner. Sign-in links, invitations, notifications and transcripts go this way too |

**The owner-only relay is the default in one case:** you deploy from a computer connected to a
Business, and neither your settings nor the installation says how to send mail. To avoid it,
choose [email off](INSTALLER.md#outbound-email-off) or your own provider before you deploy. A
later deploy that says nothing about mail keeps what is there, so
[change it with its own step](email.md#turn-email-on-after-setup).

**The conversation mailbox is never that default.** It works only once its settings are
[deployed](email.md#reply-to-customers-from-a-business). Tickets that use a connected Gmail,
Microsoft 365 or IMAP mailbox send through that mailbox instead.

**What this page cannot tell you:** what Run Edit Run keeps of this mail, for how long, and which
services it uses to deliver it. HappyToHelp's code does not show that. Ask Run Edit Run before
you choose the mailbox.

**A connected Business can receive more than mail.** With either kind of Run Edit Run mail, HappyToHelp can
[report](AGENT-DOOR.md#reporting-controls-and-recovery) that a ticket was opened or a customer
replied, without a name, address or text. While Run Edit Run can use your Cloudflare account, it can
also read what HappyToHelp stores there.
[Let your Business ask, and not enter](AGENT-DOOR.md#let-your-business-ask-and-not-enter) says how
to limit a Business. With that choice, no mail goes through Run Edit Run.

If Run Edit Run hosts HappyToHelp for you, it runs the installation itself. The table does not
cover that.

## How long data is kept

HappyToHelp does not delete customer data on a schedule. Records stay until an
owner or admin erases them. The exceptions are:

- Raw widget activity is replaced by summaries once a context model has analysed it.
- Widget sessions stop working after 30 days. The session row stays until the
  contact is erased.
- What is kept of a ticket in [a help desk you keep](keep-your-desk.md#what-is-kept-and-how-long)
  is deleted 7 days after nobody waits for your answer there, or when HappyToHelp could not
  look at that desk for 7 days.
- A file that an agent handed over is deleted after a day when it goes with no mail.
  While a request that names it waits for your yes, it stays.
- When mail comes in [through Run Edit Run](#mail-through-run-edit-run), HappyToHelp keeps an
  encrypted copy of the original in your R2. It is deleted from about a minute after the
  mail was taken in, or after 7 days if that failed. The message itself stays in its ticket,
  or under **Suspended** when it was held there.

Request counters are also short-lived; see the table above.

HappyToHelp deletes only while it runs. On your own computer, what falls due while it is
stopped stays on the disk until after the next start.

## Before you delete a contact or a workspace

**Deleting a contact does not erase it.** The **Delete** button on a contact only
hides and blocks it. It does not remove any personal data. To remove personal data,
[erase the contact](#erase-a-contacts-personal-data) instead.

**Erase contacts before you delete a workspace.** Deleting a workspace keeps its history
(HappyToHelp calls this "retained history"), blocks its contacts and removes every
membership. After that, nobody can sign in to erase those contacts. If you have
already deleted the workspace, you have to remove the data directly from your D1
database and R2 bucket. On your own computer, [`rer reset --yes`](../RUN-LOCALLY.md) deletes
everything HappyToHelp stores in that folder, every workspace included. Your exports and
backups stay.

**Disconnect a help desk you keep before you delete its workspace, too.** Deleting the
workspace ends the looks there, and what is kept of the tickets goes after 7 days. The
encrypted key to that desk, your rules and the counts stay stored. [Disconnect](keep-your-desk.md#disconnect)
deletes them. A Freshdesk key also has to be ended in Freshdesk.

## Erase a contact's personal data

Only the **owners** and **admins** of the contact's workspace can erase a contact.
**Agents** and **collaborators** cannot. Erasing asks you to confirm it is you if you
have not done so in the last 15 minutes (see [Account security](account-security.md)),
and each erasure is written to the workspace's security log.

**In the dashboard:**

1. Go to **Contacts** and select the contact.
2. Choose **Erase personal data…**.
3. Type `ERASE` to confirm.
4. Choose **Permanently erase**.

**With the API:** send
`POST /api/management/projects/{projectId}/contacts/{contactId}/erase` with an owner
or admin session. The response is the erasure record described in
[What is kept](#what-is-kept).

**One erasure at a time.** A contact is erased by one request at a time. If you send
the request again while that contact's erasure is still running (for example after
your connection dropped), the new request waits up to 30 seconds for it and then
answers `409` with a `Retry-After` header; it changes nothing. Send it again after
that many seconds: once the first erasure has completed, it runs the erasure again (the
same `erased_at`; `runs` and `last_erased_at` advance), removing anything added since. A request that is still
waiting when the first erasure completes answers `200` with that erasure's record
exactly as the first request answered it (`runs` and `last_erased_at` do not advance)
and does no erasure work: no second run is recorded and nothing changes. The same `409`
answers while a legacy import (a full package or a delta sweep) is being applied to the
workspace. Erasing different contacts never waits. If an erasure stops
part-way (the request was cancelled, the server stopped, or it failed), send it again:
it completes the erasure, at the latest once the stopped one's one-minute hold expires.
Until a stopped erasure is completed, the contact's page shows that its erasure is
pending, with **Erase personal data…** to send it again, and legacy imports treat the
contact as erased.

### What is removed

Erasure works only inside the contact's own workspace. It removes:

- the contact's name, email, identifier, verified flag and all metadata
- its widget sessions
- the content of every message in its conversations (customer, operator and AI
  messages), and of any message it wrote elsewhere in the workspace
- each of those messages' client-supplied local ID, which becomes
  `erased:<message ID>`. Two IDs are kept: the hashed `email:` ID of an
  inbound email, and the `generation:` ID that links an AI reply to its kept
  generation record. Neither can hold text a visitor or operator chose, because the
  email ID is a hash and a reply request's ID must be a UUID.
- attachments in its conversations, on those messages or uploaded by the contact,
  including the files in R2, and screenshots from delegated work on those
  conversations
- files that an agent handed over to send to it, also those that never left
- page visits, widget activity, evidence, profiles, insights, summaries, context
  jobs and their provider logs
- what is kept here of tickets under its email address in
  [a help desk you keep](keep-your-desk.md#what-is-kept-and-how-long), with your agent's
  notes and answers. The ticket's number stays, so that the ticket is not read again.
- facts from other tools about it, also those still waiting under its address. A
  hashed reference is kept, so the same fact sent again does not bring them back.
- internal notes on its conversations, and its participant and read records
- for its conversations: AI instructions, the operator drafts and assist
  instructions sent with them, generated text and provider event logs. Token usage,
  the editing tool and request IDs are kept. Queued or running AI replies are
  cancelled.
- imported bucket summaries for its conversations (bucket IDs and times are kept)
- delegated-work instructions, context, results and progress for its conversations.
  Active delegated work is cancelled.
- its address in the email delivery log
- inbound email evidence (sender, subject and headers) on its conversations and
  messages, or sent from its addresses. Only the names of the reasons the
  automatic-mail classifier gave are kept.
- the verbatim legacy import copy of those records. The row digest is kept, so
  importing the same bundle again does not bring them back.

### What is kept

- The contact row, with only an ID and an "erased" flag.
- The conversations: IDs, timestamps, assignment and status.
- Each message's ID, author role, revision and time, with the content removed and
  the message marked erased. This keeps conversation counts and transcript order
  intact for operators.
- An erasure record in `contact_erasures`: who erased the contact, when, how many
  times, and how many conversations, messages, attachments, tracked events, context
  records and sessions were removed.
- Request counters. They hold only a count under a SHA-256 key (no name, email,
  address or content), and they expire within a day.
- Daily AI ceiling counters, which are kept per workspace or per installation, not per
  contact.

### Running it again

Erasing the same contact again is safe. A repeat (any request that did not wait for
another erasure of the contact to finish) removes anything added since, for example an
operator reply sent after the erasure, and adds to the counts in the erasure record.

If an erasure stops partway through, run it again to finish it. Files waiting to be
deleted are listed in `contact_erasure_objects` until the database changes are
committed, so a repeat run picks them up.

### Connected providers

After the local erasure commits, HappyToHelp asks each connected service to delete
what it holds, as far as that service allows, and the contact page shows each
request and its outcome under **Erasure record**, with completed, waiting, failed
and cannot-delete counts:

- **Webhooks**: every enabled webhook receives a signed `contact.erased` event with
  the contact's HappyToHelp ID and your own external ID for them (no name, email or
  message text), whatever events it subscribes to. The request is complete when your
  endpoint answers with success. A lost answer stays unknown and is never resent
  automatically; resend it from **Settings → Delivery log**.
- **Slack**: messages already posted are not recalled. Delete them in Slack.
- **Your email provider**: mail already sent stays in the recipients' mailboxes, and
  the provider keeps its own delivery logs for its retention period. If that mail goes
  through Run Edit Run, ask it what it keeps: HappyToHelp sends it no deletion request.
- **Your AI provider**: conversation text sent for answers stays under that
  provider's retention policy.
- **Paired computers**: files downloaded for delegated work stay on the computer.

Erasing again sends a new request to each webhook; the latest request's outcome
is the one shown.

### What erasure cannot reach

- Backups. In Cloudflare, D1 Time Travel keeps up to 30 days of history. On your own
  computer, these are your backups and synced copies of the folder. Exports stay as well.
- Anything already sent to a provider, an email inbox or a paired computer, or read by an
  agent you let in. Only webhooks receive a deletion request they can act on, as described
  above.
- The tickets in a help desk you keep, with the notes and answers written there. Erase them
  in that desk. Somebody who only writes there is no contact here, so there is nobody to
  erase: what is kept of a ticket goes [7 days after nobody waits](#how-long-data-is-kept) on
  it, or when you [disconnect](keep-your-desk.md#disconnect) the desk.

## Give a customer a copy of their data

When a customer asks for a copy of their data (an access request), there is no
single-click export. Any member of the contact's workspace can put one together:

1. Read the contact record:
   `GET /api/management/projects/{projectId}/contacts/{contactId}`
2. Find the contact's conversations. Search matches name or email:
   `GET /api/dashboard/projects/{projectId}/conversations?view=all&q={email}`
3. Read each conversation's transcript, with attachment details:
   `GET /api/conversations/{conversationId}/messages`
4. Download each attachment:
   `GET /api/conversations/{conversationId}/media/{mediaId}`

Two other ways to get the data:

- **Email a transcript** from the conversation's contact menu (**Email conversation**).
- **Query D1 directly** with `wrangler d1 execute`, filtering on the contact's
  `project_id` and `id`/`subject_id` in the tables listed above, or take a full
  private copy with `node scripts/export-d1.mjs --remote --output private-backup.sql`.
  Follow [Back up your data](INDEPENDENT-RELEASE.md#back-up-your-data) to select
  the database/configuration and stop writers throughout the export and search
  rebuild. On your own computer, stop HappyToHelp first and use `--local` in place of
  `--remote`. This copy contains every workspace's data; keep it private.

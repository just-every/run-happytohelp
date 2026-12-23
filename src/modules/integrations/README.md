# Email and integrations

This page is for whoever sets up HappyToHelp for a team. It explains how to
connect three kinds of outside service, all of them optional:

- **Email**, to send sign-in links, invitations and conversation notifications, and
  to receive customer emails as support conversations.
- **GitHub**, so your team and the AI can read and search repositories you choose.
- **OpenAI for lead outreach**, which drafts outreach emails for platform
  administrators to review and send. Most teams don't need this.

You switch each one on with environment variables and secrets. The full list, and how
setup and deploy copy them to your installation (or to `.dev.vars` when you run it
locally), is in
[Optional features and their settings](../../../OPERATIONS.md#optional-features-and-their-settings).
AI providers are set up there too.

Nothing is faked. If a feature needs a provider you haven't configured, it says the
feature is unavailable. HappyToHelp never pretends to send mail or invents a
provider's answer. Stand-in providers exist only in the automated tests.

A few words used on this page: a **contact** is a customer who writes to you; an
**operator** is a member of your team who answers customers (the dashboard calls
this role **Agent**); a **workspace** is one support space with its own inbox,
settings and members. Setting names and API paths call a workspace a *project*.

## Send email

### Choose a provider

Set `EMAIL_PROVIDER` to pick a provider, then give it a key and a sender address.
[Optional features and their settings](../../../OPERATIONS.md#optional-features-and-their-settings) explains where
these go. If you already use one of these providers, pick that one. Cloudflare
Email Sending needs the Workers Paid plan.

| Provider | `EMAIL_PROVIDER` | Also set |
| --- | --- | --- |
| Resend | `resend` (the default when `EMAIL_PROVIDER` is not set) | `EMAIL_API_KEY`, `EMAIL_FROM` |
| SendGrid | `sendgrid` | `EMAIL_API_KEY`, `EMAIL_FROM` |
| Cloudflare Email Sending | `cloudflare` | `EMAIL_API_KEY`, `EMAIL_FROM` and `EMAIL_ACCOUNT_ID` (your 32-character Cloudflare account ID) |
| Mailgun | `mailgun` | `EMAIL_API_KEY_NAME=MAILGUN_SENDING_KEY`, `MAILGUN_SENDING_KEY`, `MAILGUN_DOMAIN`, `MAILGUN_REGION` (`us` or `eu`), `EMAIL_FROM`; `MAILGUN_WEBHOOK_SIGNING_KEY` as well to receive mail from a Mailgun route |

`EMAIL_FROM` is the default sender. Each workspace can set its own sender on its
**Email** settings page (**Support Email From Address** and **Support Email From
Name**); mail sent for that workspace uses those instead.

### Extra steps for Cloudflare Email Sending

1. Create a dedicated Cloudflare API token with the **Email Sending: Edit**
   permission and use it as `EMAIL_API_KEY`. Never reuse the token the installer
   uses to provision your Cloudflare resources. HappyToHelp sends through
   Cloudflare's REST API.
2. Make sure your account is on the Workers Paid plan, and onboard your sender
   domain to Email Sending, with the domain using Cloudflare DNS. Both are required
   to send mail to customers in general.

Cloudflare's inbound Email Routing and its free sending to verified destination
addresses are separate capabilities from this.

### What HappyToHelp sends

Once a provider is configured, all of these go through it:

- email sign-in links, password recovery, email verification and invitations;
- your team's replies to customers. Each reply is emailed straight away to a
  customer who left an email, even while they are still active in the chat
  widget, so the answer reaches them if they close the page. There is no quiet
  period: replying in a live chat also sends that email;
- unread operator alerts, grouped after 60 seconds without conversation activity.
  Each recipient's read frontier excludes messages they have already read. Assigned
  teammates receive these alerts independently of their assignment preference.
  Unassigned conversations alert only workspace members who enabled unassigned
  activity notifications, and AI-owned conversations stay with the assistant.
  A conversation an outside agent looks after alerts only when the agent has not
  opened it within 1 hour of a message, or the message has waited 8 hours without
  an answer (`agent-answers.ts`).
  The owner who creates a workspace has these alerts on, so a team of one hears
  about every new conversation; anyone can turn theirs off or on under
  **Agents** or in their account. Installing this update turns them on for the
  owner of any workspace where nobody had them on;
- assignment alerts when another teammate changes the assignee to you, if enabled
  in your account preferences. Self-assignment and unchanged assignments stay quiet.
  Conversation mail requires **Email customers and your team about conversations**
  on the **Email** page. Durable intents recover before a provider attempt;
  failed or uncertain attempts are never automatically replayed;
- conversation transcripts that an operator chooses to email;
- reviewed lead emails (see [Lead outreach](#lead-outreach)).

### What "sent" means

- Finishing email setup in the installer does not verify your domain and does not
  prove that mail arrives.
- A message marked `sent` means the provider accepted it (queued mail counts). It
  does not mean the message reached an inbox.
- Cloudflare's REST API reports an outcome for each recipient but no message ID, so
  for Cloudflare the stored provider ID is empty (null).

### How HappyToHelp avoids duplicate emails

Every email has a delivery identity made from its recipient, content and sender.
HappyToHelp keeps a record of each delivery in the `sending`, `sent`, `failed` or
`uncertain` state.

A delivery is `uncertain` when HappyToHelp can't tell whether the provider accepted
it, for example after a provider server error or a lost response. Uncertain
deliveries are never repeated automatically, to avoid sending the same email
twice; check with your provider before you try again.

## Receive email

Connecting an existing mailbox instead? The [mailbox setup guide](../../../docs/email.md#connect-gmail-or-microsoft-365) walks the installation owner through Google and Microsoft OAuth registration, installation secrets and [IMAP/SMTP host allowances](../../../docs/email.md#connect-imap-and-smtp). For a local trial, start with [hosted email prerequisites](../../../docs/email.md#hosted-installation); the trial cannot send or receive email.

Customers can email your support address, and their replies to HappyToHelp's emails
land back in the same conversation.

### Set up an inbound address

1. On the workspace's **Email** settings page, enter a **Receiving address** and keep
   **Email customers and your team about conversations** on. Once mail can reach it,
   any email sent to that address creates a support conversation; the page shows
   whether it can yet. Use a plain address without a `+`; each address can belong
   to only one active workspace.
2. Route mail for that address to HappyToHelp in one of the four ways below. Your
   email routing must deliver that mailbox, or a catch-all, to the Worker.
3. Keep inbound mail on a dedicated subdomain, so your main domain's existing MX
   records stay unchanged.

Notification emails carry a reply address issued to their recipient, of the form
`mailbox+r.<token>@domain`, only when the receiving address can actually receive
mail: the installation holds `INBOUND_EMAIL_TOKEN`, the address is not on
`workers.dev`, and its domain has an MX record (Cloudflare Email Routing and
SendGrid Inbound Parse both add one). Otherwise the email has no `Reply-To` and
ends with a line telling the customer that replies to it are not received, with a
link that opens the chat on the workspace's website (`<website>/#launch-chat`).
**Settings → Email** shows which case applies and the routing steps. A reply from that recipient joins that conversation as
them: possessing the address is the proof. A customer's preferred notification
address replies as the customer only through the reply address issued to it.

Every ordinary email is accepted; none is bounced for who sent it. Accepted does
not mean admitted: mail whose sender is not proven waits in Suspended
(`suspended-store.ts`), where it makes no contact, ticket, notice or AI work, and
is deleted after 14 days unless a person or an agent releases it:

- **Who the contact is.** The `From` header names the sender. It is *verified* when
  the receiving provider reports DKIM aligned with the From domain, DMARC passing for
  it, or SPF passing for an aligned envelope domain: Cloudflare's own (topmost)
  `Authentication-Results`, or SendGrid's `dkim` and `SPF` fields. The envelope
  sender is delivery metadata only, so SendGrid VERP and forwarding SRS rewrites
  never become contacts. Cloudflare's verdict is read with RFC 8601 quoting and
  comment rules; anything sender text could have shaped (a quote, a `;` in a
  comment, an unbalanced bracket, a repeated result, one after the HELO's SPF
  result, a DKIM result after DMARC, a non-domain `header.d`, `header.from` or
  `smtp.helo`, or a DMARC `header.from` other than the From domain) is treated as a fail, and SPF counts only for the envelope sender the
  Worker received. `Reply-To` is only where replies go: for a verified sender it
  becomes their preferred notification address, never their identity, and it
  never replaces the preference of a widget-verified customer.
- **An unproven sender waits in Suspended.** A From no provider verified is held
  with the reason `sender_unproven`, and one the provider reported as failing
  (DKIM, SPF or DMARC fail, or an ambiguous verdict, on Cloudflare; SPF fail on
  SendGrid) with `authentication_failed`, whoever it names. A forward that breaks
  DKIM and has no aligned SPF ends here too. Only the reply address issued to that
  sender admits such mail, because it proves possession of the mailbox. Released,
  it becomes a private note, never the customer's words (`suspended-release.ts`).
- **No usable From, no author.** When the From header names no usable address
  (none, a display name only, no domain or TLD, `<>`, a group, several mailboxes or
  several From headers), the mail is held under its envelope sender with the reason
  `unusable_from`, and the provider's fail verdict is still recorded. It joins an
  existing thread only through the reply address issued to that envelope sender for
  that thread.
- **Contacts flagged `unverified_sender` or `unusable_from`** come from earlier
  versions, which did admit such mail apart from the customer's conversations. No
  new ones are made.
- **Only a proven address receives fresh mail.** Mail resolves to a contact whose
  address is proven: one created from mail this desk received, or a widget-verified
  contact whose signed identifier is that address. An address a visitor typed into
  the widget (marked `email_unproven`), or a verified visitor's unsigned email or
  preference, is where notifications go: an answer to one of them through the reply
  address issued to that address for that conversation continues the conversation
  as the visitor, because whoever reads that mailbox was sent the thread. Any other
  mail from such an address (fresh mail, a conversation address without that reply
  address, another thread) goes to that address's own email contact and never
  appears in the widget session.
- **Which conversation.** Mail to a conversation's reply address joins it when the
  sender is a current participant (members need a verified From or their own reply
  address), or holds the reply address issued to the email or preferred address of
  the primary contact or a participant. A thread identity mismatch goes to
  Suspended for review.
- **Fresh mail.** Use the primary contact's latest unresolved, writable ticket
  outside forms and final Closed status. Connected mailboxes require a matching
  assignment. Bare email settings impose no mailbox filter. A merged source is
  read-only, and its survivor must qualify independently. Imported tickets need
  at least one local message other than an automatic inbound email. Imported
  comments and private notes do not count. A saved public reply counts even if
  sending fails. A failed fresh delivery can reuse its target only while it
  still qualifies.
- **Mailbox assignment.** A connected mailbox is set at creation for a new
  fresh-mail ticket, so an interruption can leave an assigned empty ticket.
  On an existing ticket the mailbox fills an empty assignment only when the
  message is admitted. For a Closed follow-up this applies to both the original
  and the linked ticket. Existing assignments stay in place.
- **CC recipients** become participants only for a verified sender or a sender using
  their own reply address. Otherwise they are skipped, never a reason to refuse the
  message. Workspace addresses the mail was routed through are always skipped.
- **Which workspace.** Routing candidates are deduplicated and bounded to 50
  (receiving addresses first), so a long reply-all is routed, never refused. The
  envelope recipient selects the workspace. When it names no
  configured mailbox, `Delivered-To`, `X-Original-To`, `X-Forwarded-To`,
  `X-Gm-Original-To`, then `To` and `Cc` are tried, so mail forwarded from a company
  address (for example Google Workspace address-map routing of
  `support@company.example`) lands in the right workspace. One email to two
  workspaces' mailboxes reaches each.
- Mail from a blocked, deleted or erased contact, or from an address or domain with a
  block rule, waits in Suspended with the reason `blocked_sender`. Mail over the size
  or attachment limits (`message_too_large`), from the workspace's own address
  (`mail_loop`) or scored as spam (`spam`) waits there as well.

The Email Worker and the SendGrid route read the MIME message and its HTML, store
attachments in R2 and add the email to the conversation. However it arrives, one
email keeps up to 20 attachments of up to 20 MB each (others are named in the
message instead) and up to 100,000 characters of text.

Outgoing notifications and transcripts always send. A file over 8 MiB, past
20 MiB of encoded attachments, or missing from storage is left out and named in the email with a
link that opens it (`GET /api/integrations/email/files/:mediaId/:signature`, signed
with `INBOUND_EMAIL_TOKEN`).

### Option 1: Cloudflare Email Worker

Point Cloudflare Email Routing for your inbound address (or a catch-all) at the
HappyToHelp Worker. The Worker handles the email directly. It rejects messages
larger than 25 MB.

### Option 2: SendGrid Inbound Parse

1. Choose a long random value and set it as the `INBOUND_EMAIL_TOKEN` secret.
2. In SendGrid, set the Inbound Parse destination to
   `https://<your HappyToHelp address>/api/integrations/email/sendgrid/inbound`
   (the route is `POST /api/integrations/email/sendgrid/inbound`).
3. Send the token in an `Authorization` header, either as `Bearer <token>` or with
   Basic authentication, where the token is the password and the username is not
   checked. Use a `?token=` query parameter only if your gateway cannot set an
   authorization header.

The route accepts requests up to 30 MB. A new email gets HTTP 201 and a repeat
gets HTTP 200, so SendGrid stops retrying. That includes a reply-all that names
both a conversation's reply address and your bare inbound address: the email is
received once, in the conversation, and the second address counts as the same
email already received.

### Option 3: Mailgun route

Use this when your domain's MX records point to Mailgun. The URL carries no secret:
Mailgun signs every forward, and HappyToHelp checks the signature.

1. Set the `MAILGUN_WEBHOOK_SIGNING_KEY` secret to your Mailgun account's **HTTP
   webhook signing key**. It is not the sending key and not the Routes key. Until it is
   set, every forward is refused.
2. In Mailgun, create a route that matches your support address, for example
   `match_recipient("support@example.com")`, with the action
   `forward("https://<your HappyToHelp address>/api/integrations/email/mailgun/inbound")`
   (the route is `POST /api/integrations/email/mailgun/inbound`).
3. Add a second route to the same URL that matches the address's reply form, for
   example `match_recipient("support\+r\..*@example.com")`, so a customer's reply to a
   notification, and a partner's reply to a forwarded ticket, come back into
   HappyToHelp.

The route takes Mailgun's `forward()` post, form-urlencoded or, with attachments,
multipart/form-data, up to 30 MB. Message-ID, In-Reply-To, References, To, Cc and
Reply-To are read from its `message-headers` field. A forward is refused with 403,
and nothing is stored, when its signature is missing or wrong, its timestamp is more
than five minutes ahead or older than nine hours, or its token was already used.

Mailgun accepts only HTTP 200 and retries any other answer for 8 hours before it drops
the message. A new email, a repeat of one already received and an email held in
Suspended all get 200. An email to an address no workspace receives gets 404, so
Mailgun retries it until you configure the address or the 8 hours pass. A member's
reply to a Closed ticket is answered with a notice to them and gets 200.

### Option 4: Your own JSON gateway

If another service receives your mail, it can post each email as JSON to
`POST /api/integrations/email/inbound` with the header
`Authorization: Bearer <INBOUND_EMAIL_TOKEN>`.

- Required fields: `messageId`, `to`, `from` and `text`.
- Also forward the optional `envelopeFrom`, `subject` and `headers` (an object of
  header names to values). Without them, HappyToHelp can't tell when mail is
  automatic, and an out-of-office reply may be treated as a customer message (see
  the next section).

A new email gets HTTP 201; a repeat of one already received gets HTTP 200.

If processing an inbound email is interrupted, see
[Inbound email recovery](../../../docs/INBOUND-EMAIL-RECOVERY.md).

## Out-of-office replies, bounces and other automatic mail

HappyToHelp answers customers on its own, so it must never answer a machine: that
could start an endless loop of auto-replies.

Mail that a machine generated is still added to the conversation and shown to your
team like any other message, labelled **automatic** in the dashboard (hover over the
label to see why). It never reopens a Solved ticket, starts a follow-up to a Closed
one, counts as a customer turn or shows as waiting. And it never gets an AI reply and never triggers a notification,
either when it first arrives or when the scheduler later replays pending work.

### What counts as automatic mail

A message is automatic if any of these are true:

- it has one of these headers: `Auto-Submitted` (other than `no`), `X-Autoreply`,
  `X-Autorespond` or `Precedence: auto_reply`;
- it has `X-Auto-Response-Suppress` and no list or bulk mark;
- the sender is `mailer-daemon`;
- the return path is empty (a null sender);
- it has `Precedence: bulk` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`,
  as a mailing does. List programs that mark a person's message as bulk are older than
  one-click unsubscribe, and today's lists use `Precedence: list`;
- it is a standard delivery report about mail sent from here.

### Mail that may come from a person

On their own, these marks do not say that nobody is waiting: `List-Id`, `List-Unsubscribe`,
`Precedence: bulk`, `list` or `junk`, a `no-reply`, `do-not-reply` or `postmaster`
sender, a sender such as `receipts` or `notifications`, and a subject that *starts*
with a prefix such as `Automatic reply:` or `Out of Office:`. The mail reopens its
ticket, waits and counts like any customer's. To avoid a loop it still gets no AI
reply and no automatic customer notice, and its CC and Reply-To addresses are not used.

A customer may write `Invoice from Quillmoor is wrong` or `Delivery status`. Such words
are a mark only on mail that a program sent: its return path is not the author's own
address. An address rewritten by a forward (SRS or Gmail's `+caf_`) does not count. If
your own JSON gateway passes such mail on, send `envelopeFrom` or a `Return-Path` header,
or a receipt from an ordinary sender address is taken for a person's mail.

An absence notice without a mark is treated as a person's mail. An agent can mark it
with `happytohelp.conversations.no_reply_needed`, and take that back.

### Answers to mail we sent

- An automatic answer that names no thread joins the latest ticket answered to that
  address instead of opening a new one. On a request another tool handed over it is kept
  too, whether it uses the reply address or not, but it never proves the typed address. A machine's own notice, such as an alert, still opens one.
- A delivery report (RFC 3464) counts only when it returns our Message-ID or the reply
  address issued to the recipient. Its message starts with **Not delivered to**, the
  address and the mail server's reason. A final failure also marks that exact mail as
  bounced. **Not delivered yet to** means the mail server is still trying. The returned
  copy of our mail is not stored. Any other report stays in Suspended.

### Other rules for incoming mail

- **A null envelope sender is automatic.** Delivery reports and auto-replies with an
  empty return path are added under their `From` header and stay quiet.
- **Your own JSON gateway** is trusted to have authenticated `from`; `replyTo` is
  optional, and `envelopeFrom` is only used to classify the email.
- **The first classification sticks.** HappyToHelp decides whether a message is
  automatic, and saves that answer with its reasons and evidence, before it adds the
  message to the conversation. If the same email is delivered again, the first
  answer is kept.

### Emails HappyToHelp sends are marked as automatic too

Conversation notifications sent through Resend or SendGrid carry
`Auto-Submitted` (`auto-replied` for an AI reply, otherwise `auto-generated`) and
`X-Auto-Response-Suppress: All`, so the recipient's autoresponder stays quiet.
Notifications sent through Cloudflare Email Sending carry no custom headers until
Cloudflare's list of allowed headers has been verified.

### Details for developers

- The rules live in [`email-classification.ts`](email-classification.ts). The
  saved evidence is bounded: the envelope sender, the header From, the subject and
  the `Auto-Submitted`, `Precedence`, `X-Auto-Response-Suppress`, `List-Id`,
  `List-Unsubscribe`, `List-Unsubscribe-Post`, `X-Autoreply`/`X-Autorespond`, `Return-Path` and threading
  headers. All four ways in (the Email Worker, the SendGrid route, the Mailgun route and the JSON
  gateway) keep it.
- The classification, its reasons and the evidence are written to the inbound
  claim before admission
  ([`0104_inbound_email_classification.sql`](../../../migrations/0104_inbound_email_classification.sql)).
  For an automatic message, `applyMessageEffects` and `scheduleInboundEffects`
  request no AI reply and send no notification.
- The transcript API and the dashboard buckets expose `message.origin`
  (`{channel:'email',automatic,reasons}`, plus `verified:false` for an unverified
  From). The original email body (`content_raw`) reaches operators only, never a
  customer's widget, socket or transcript. Owners and admins can read the stored
  evidence with `GET /api/management/projects/:projectId/inbound-emails/:messageId`.
- Message local IDs starting with `email:` are reserved for inbound emails, and
  `POST /api/conversations/:id/messages` refuses them. It also refuses `erased:`
  IDs, which contact erasure writes.

## Check your sender domain's DNS records

Email providers expect SPF, DKIM and DMARC records on your sending domain. Workspace
owners and admins can check that they exist with:

```
GET /api/management/projects/:projectId/email-settings/check-domain?selector=resend
```

- The check uses the domain of the workspace's saved sender address, so save one on
  the **Email** page first.
- `selector` is your DKIM selector. It depends on your provider; when you leave it
  out, `resend` is used.
- Each missing record is named. If a lookup fails, the result is "unknown", never a
  pass.
- This only checks that the records exist. It is not your provider's domain
  verification and does not prove that mail is delivered.

For developers: the check is
`checkSenderDomain(domain, resolver, dkimSelector)`, which looks up SPF, DKIM and
DMARC TXT records with an injectable resolver.

## Connect GitHub

Connecting GitHub lets your team and the AI read and search repositories you
choose, to answer questions about your code.

### Give HappyToHelp access

There are three ways. If a workspace has more than one, HappyToHelp uses the first
that applies, in this order.

1. **Connect with OAuth (from the dashboard).**
   1. Create a GitHub OAuth app and set its callback URL to
      `https://<your HappyToHelp address>/api/management/github/callback`.
   2. Set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and
      `INTEGRATION_ENCRYPTION_KEY`. The key is a base64-encoded 32-byte AES key
      (`openssl rand -base64 32` makes one). Don't change it later without migrating
      the stored connections.
   3. As a workspace owner or admin, open the workspace's **GitHub** settings and click
      **Connect GitHub**. HappyToHelp asks GitHub for the `repo` and `read:org`
      scopes.

   Each connection request works once, expires after 10 minutes and is tied to you
   and the workspace. HappyToHelp stores the resulting token encrypted with AES-GCM, bound
   to the workspace.
2. **A token per workspace:** set `GITHUB_TOKENS` to a JSON map of project IDs to
   tokens.
3. **One token for one workspace:** set `GITHUB_TOKEN`, and set `GITHUB_PROJECT_ID`
   to the ID of the workspace it belongs to.

Tokens set with `GITHUB_TOKENS` or `GITHUB_TOKEN` can be any kind of token scoped to
the workspace, including GitHub App installation tokens; HappyToHelp doesn't assume
which kind it is.

### Choose repositories and who can use them

- **With OAuth**, click **Load repositories** to list the connected GitHub user's
  repositories (the 100 most recently updated), then tick the ones to use.
- **With a token**, HappyToHelp doesn't list your account's repositories (GitHub App
  installation tokens can't use `/user/repos`). Instead it checks each repository
  in the workspace's saved list by reading it.

A workspace can select up to 50 repositories. Enter each repository’s owner and
name separated by a slash. Under
**Access**, choose separately whether operators (**Allow agents**) and customers
(**Allow contacts**) may use them.

### What the AI can and can't read

- Only the exact repositories you selected.
- Only bounded text files; binary and oversized files are refused.
- Never secret paths such as `.env` files, `.git`, SSH and cloud credential folders
  or private key files.
- Credentials found in file content (private keys, API tokens, passwords) are
  redacted.

For developers: a large file is read in chunks. Every chunk keeps the ref that was
selected, and each later chunk passes the previous blob `sha` as `expected_sha` (a
blob SHA is not a Git ref). If the file changes between chunks, the read fails and
the caller starts again at offset zero.

### Disconnect

Click **Disconnect** on the **GitHub** settings page. This removes the OAuth
credentials and clears the workspace's repository selection and access settings.

## Lead outreach

Platform administrators (users listed in the installation's `platform_admins`
table) can have HappyToHelp draft outreach emails to potential customers. It
needs `OPENAI_API_KEY` and an explicitly set `LEAD_MODEL`.

1. A queued job reads a bounded amount of text from the lead's public website and
   drafts an email grounded in that text.
2. You review the draft. A draft must be reviewed before it can be emailed.
3. You send it through your configured email provider.

Queued jobs pick up again after an interruption. If an attempt was interrupted
after the call to OpenAI had started, it is marked `uncertain` and needs a person
to check it. The usage reported for each attempt is recorded.

## No payments or billing

HappyToHelp has no payments, checkout, Stripe integration, account balance or
billing. For AI and training runs it keeps the raw usage your providers report and
the budgets you set for each run, to help you diagnose problems and keep runs within
bounds. Those records never create a charge or debit anyone's balance.

## For developers: what the automated tests cover

`tests/journeys/email.mjs`, `tests/journeys/knowledge.mjs` and `tests/journeys/context.mjs` exercise local
storage and test-only stand-ins for the outside services. They don't prove live
delivery by a provider, acceptance of a GitHub OAuth sign-in, provider costs or a
working deployment.

## Provider documentation this page follows

- Cloudflare, checked 17 September 2026:
  [sending guide](https://developers.cloudflare.com/email-service/get-started/send-emails/),
  [REST response and errors](https://developers.cloudflare.com/email-service/api/send-emails/rest-api/).
- SendGrid, checked 20 September 2026:
  [Mail Send API](https://www.twilio.com/docs/sendgrid/api-reference/mail-send/mail-send),
  [Inbound Parse setup](https://www.twilio.com/docs/sendgrid/for-developers/parsing-email/setting-up-the-inbound-parse-webhook),
  [parse webhook security](https://www.twilio.com/docs/sendgrid/for-developers/parsing-email/securing-your-parse-webhooks).

## Engineering escalations

Open a ticket and expand **Engineering escalations**. Owners and admins can open
**Workspace connections** and connect GitHub, Linear, Jira and Slack separately.
Each workspace keeps its own encrypted token and webhook secret. Secret fields
clear after saving; tokens never appear in reads, audit records or exports.
An administrator needs to confirm their identity before installing credentials.

For GitHub, enter the owner name, a slash, and the repository name. Use a
fine-grained token with Issues read and write permission. For Linear, enter the team UUID and an API
key that can create issues and comments. For Jira Cloud, enter the project key,
`https://your-team.atlassian.net`, your Atlassian email and API token; the project
must support the Task issue type. For Slack, use a bot token with `chat:write`,
invite its app to the channel, and enter the channel ID. API URLs are restricted
to each provider's own host, with loopback HTTP available for local installs.

Choose **Create or link an issue / Slack handoff**, a destination, and create or
link. Existing GitHub issues use their number, Linear uses an issue identifier or
UUID, and Jira uses its project issue key. A ticket can link several issues, and
several tickets can link the same issue. Repeating a link keeps one ticket link.
The issue body or comment contains a link back to the ticket.

Nothing is selected for sharing at first. Check each public message and each
attachment separately, then preview the chosen context. Private notes and their
attachments cannot be selected or shared. The ticket link is always included.
Shared attachments use download links that expire after seven days; anyone with
one of those links can download that chosen file until expiry or customer erasure.
An unchecked attachment stays private even if its message is checked. Select a
Slack channel explicitly or use the connection's default channel.

Configure each tracker's issue webhooks at the endpoint displayed beside the
saved connection. Use the same signing secret in the provider and HappyToHelp.
GitHub uses its SHA-256 signature, Linear uses its body signature and fresh
webhook timestamp, and Jira uses its secret-token `X-Hub-Signature` signature.
Unsigned or forged deliveries are refused. Returning updates read the provider's
current issue, update assignee and status, and notify the ticket's assigned owner.
Duplicate and older deliveries cannot move the issue backwards. Assign an owner
to each ticket that needs a notification. **Refresh status** reloads the ticket's
saved issue state without sending anything to a provider.

When an issue closes, each linked ticket gets a draft customer update. Choose
**Review customer update** to put it in that ticket's reply composer. Edit it,
review the recipient and channel, then click **Send** to approve and publish.
Nothing is sent on closure alone. Recovery stays **Unconfirmed** until an
operator records an observed customer result; an issue closing is not evidence
that the customer recovered. A reopened issue withdraws unsent closure drafts.
Collaborators can read escalations but cannot create, link, hand off, approve or
record recovery. This version does not offer automatic publication policies.

A lost provider response is shown as an unknown outcome. Check the provider
before posting again; a request with that same identity is never automatically
replayed. Link an issue that the provider already created. Audit records keep
actors, counts and outcomes, without copying shared content or credentials.

`rer export` includes saved links, issue state, handoffs, drafts and audit history.
Import restores those records with disconnected credentials and no attachment
grants. Reconnect each provider before accepting updates or sharing again.
Contact erasure removes the contact's links, drafts, operations and download
grants, retaining issues that other customers still link. It also records a
provider deletion task: remove already shared context and copies in the tracker
or Slack yourself. Local erasure cannot recall external copies.

These paths are qualified locally against provider-shaped HTTP servers. Live
GitHub, Linear, Jira and Slack accounts have not been qualified by this evidence.
Teams handoffs belong to the separate business channels work.

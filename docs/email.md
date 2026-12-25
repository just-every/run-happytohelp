# Support email

Use **Settings → Email** to configure sending, forwarding and connected mailboxes. Mailbox connections, sender addresses and signatures belong to the current workspace. Owners and admins manage connections; ordinary ticket permissions still apply when an operator sends a reply or creates a ticket.

**If a Run Edit Run Business is linked to HappyToHelp,** decide first whether it may enter, before you connect a mailbox. As
installed, what it signs lets agents read your tickets. See [Let your Business ask, and not enter](AGENT-DOOR.md#let-your-business-ask-and-not-enter).

Forwarding uses the installation's email provider. Connected mailboxes receive and send through the account you authorize. Disconnecting stops intake and sending while keeping ticket history.

While AI replies are automatic, an assistant that is put on an email ticket answers the
customer by itself. The page says so beside the support address and links to
**AI replies**, where you can keep AI to drafts or turn it off.

## Who receives a delayed answer

Check the requester and participants **before** replying or scheduling. A staff
reply can use an authenticated sender’s Reply-To only when this ticket has
matching evidence. Another ticket can change the contact’s current preference
without changing this ticket’s revision. If the preference conflicts, verify it
with the customer and have an operator choose the address before composing
a new reply. An operator’s saved choice applies across the contact’s tickets.
A sponsored answer or automatic acknowledgment uses the eligible canonical
From address or an operator-approved address. A sender-supplied Reply-To
alone gives neither of them permission to use it.

The message or schedule records its requester and audience when committed.
The first inquiry also owns its acknowledgment. A message-triggered workflow
uses the original journal message. Reassigning the requester transfers the
ticket relationship, including access to existing history wherever ordinary
widget or portal rules grant the requester access. Review that history first.
Authorship, sponsor attribution, participant and company access keep their
own rules. Reassignment cannot transfer authorization to email earlier work.
Even moving the ticket back does not release that work.

For example, a signed widget requester can read and reply before the change.
After reassignment the replacement can read the prior public thread and reply.
The former requester loses that requester access. This does not change who
wrote a message or prove that anyone opened it. A claim already handed to a
provider can finish for its original recipient. Later copies must still pass
the audience check.

Use the answer’s email status, the schedule reason or the notification outcome
for the affected ticket. A recorded acceptance can identify how the primary
copy was addressed and whether it matches the present preference, without
displaying the address. Acceptance does not confirm delivery. A stopped
fan-out can include already accepted copies. Check those copies before
following up. Missing historical evidence stays unknown. Never send a test
reply to discover a recipient. Reconcile an uncertain request with the provider
before taking any further action. A retry of the original command does not
authorize another send.

### Upgrade and retained-store undo for migrations 371 and 372

Pause ingress, writers, agents, consumers, schedules and outbound mail. Drain work
already in flight and inventory holds, open schedules and unresolved claims.
Save the serving Worker and bindings and take a consistent backup of D1, R2
and Durable Objects. After 370, apply `371_notification_publications.sql` and
then `372_publication_address_tracking.sql` before starting the new Worker and
consumers. Tracking starts with a recorded audience. Importing a contact alone
creates no authority to send. Keep grants, drafts, erasure records,
existing claims and notice holds. Leave turn reporting off without independent
permission. Check the native owner’s access and all three hold revisions. No older destination
is backfilled. Review stopped legacy work individually. Check scoped reads,
deduplication and outstanding dispositions before resuming. Portable restores
retain delivery history but cannot authorize sending from old publications.

For undo, pause and drain again. Reconcile outstanding attempts with existing
receipts. Keep unknown outcomes unresolved. Use the [report retirement
SQL](AGENT-DOOR.md#upgrade-and-retained-store-undo) and verify zero pending
report retries. Retain 370, 371 and 372 along with the migration ledger and current stores. Restore
the previous Worker and matching bindings for scoped reads, then verify
history, holds and claims. The older Worker does not enforce these audience
checks. Keep writers, agents, delivery and job processing paused until a guarded
Worker is restored. Never rewind the stores or replay jobs, approvals or
provider requests to recover a missing response.

## Inspect or hold automatic customer notices

Use **Settings → Notifications → Automatic customer notices** in the intended
workspace. Expand **Request received** and **Ticket solved** to inspect the saved
and effective choices. Refresh before changing the hold. A hold applies to both
events across the whole workspace, including newly added overrides, and to the
away message and the rating request in chat. Saving a
template does not lift it. Changing the hold never saves unsaved template edits.

Choose **Hold all four** and confirm to stop new automatic claims. Inbound
email still enters the inbox and staff can keep replying. On **Restore saved
choices**, review the current choices and confirm. The original settings plus
any intervening edits apply to future eligible events. Restore never turns on
a disabled setting or sends a backlog. Other owners or admins cannot overwrite
an active hold with a second one. A native owner can explicitly release the
displayed hold, including after a sponsoring manager loses access.

Each event starts **on** without a saved default. A new installation paired to a
Business, or whose
company asks before messages to customers, starts with both saved as off, and so
does [one whose company already asked before an update](SETUP-WORKFLOW.md#messages-that-go-out-by-themselves). One
switch each under **Automatic messages to customers**, on the same page, turns
an event on or off for every channel. A matching channel and brand
wins, then channel alone, then brand alone, then the saved all-channel,
all-brand default. The workspace is the default brand. An inbound email record
selects email even on a widget ticket. Unmatched channels use wildcard rules.
An enabled choice permits a notice subject to mail availability, ticket
eligibility, proof of address, contact preferences and valid template values.
The status reads stored configuration without contacting a mail service or
testing DNS.

- The hold covers unclaimed automatic acknowledgements and solved notices.
  The first customer message or first resolution at or before the restore
  cutoff remains excluded, even if a delayed job runs, an address is added,
  or the ticket is solved again. An older unsolved ticket can still earn
  its first solved notice after restore.
- In chat, a customer who writes during the hold gets no away message, and
  can get one for what they write after restore. A chat solved during the
  hold is never asked for a rating. A rating asked before the hold stays open.
- A hold placed before an update that brought this covers only the two emails,
  and the page says so. Restore it and hold again to cover all four. An older
  version of HappyToHelp ignores the hold on the two in chat.
- One durable claim covers the eligible audience on the ticket. A claim
  made before the hold can finish during it. A claim may also be interrupted.
  A complete outcome records provider acceptance only. Reconcile uncertain
  outcomes before taking further action.
- Pending outbox counts include unrelated work. Participant copies, teammate
  alerts, surveys, scheduled replies and explicit workflow actions, even
  actions with similar names, have separate controls and can still send.
  Review those settings individually.

### Workflow customer emails

Expand **Published rules** to see the live versions and ordered actions,
including timed rules. Drafts do not change this list. **Hold customer
actions** skips explicit requester notifications, including proven customer
participants, across existing and new rules. The workflow records the skip
and continues to routing, staff alerts and other actions. It keeps the
original authority checks. A skipped customer action appears as held in
the inspection and as not delivered with a reason in rule history.

The hold covers unclaimed work, including older queued events, runs already
planned and timers due through restore. A later timer can still qualify.
Changing status to solved alone can trigger a solved notice and a survey,
even if the rule has no notification step. Use the other holds separately.
A resolution first committed after restore is a new event.

### Email survey invitations

**Hold survey email** leaves saved survey choices and delays in place.
An invitation requires an eligible current resolution with fresh, proven
customer input, an eligible mailbox, no response or opt-out, active survey
settings, signing and outbound mail. The hold excludes unclaimed invitations
for resolutions through restore, even before discovery or when due later.
These can appear as suppressed alongside local transport suppression.
Reopening invalidates a pending invitation. Another eligible cycle after
restore can invite again. Widget ratings, portal responses and invitations
on messaging channels remain separate.

Each category has its own revision and confirmation. Refresh after a
conflict. A failed rule can already have sent mail to some recipients.
A missing or erased record cannot tell you who received a message.
Check the transport for interrupted work. Staff replies, message copies to
participants, scheduled replies, webhooks and scripts can still send.

### Upgrade and undo

No migration is needed. Keep the stores and all issuer bindings. To undo an
individual hold, inspect that category, confirm **Restore saved choices**
and refresh. Do this only when future eligible sends are wanted.

**Stock 0.4.102 ignores every hold and cutoff.** Even after restore, a
previously ineligible address might recover, an old job might run or a
ticket might reopen. Draining queues alone does not make rollback safe.
Stock 0.4.103 keeps those protections but can discard hidden drafts on
read or send queued teammate mail to a previous address. Use this
compatibility build to return the queue tools to 0.4.103.

1. Pause writers, ingress, schedules, consumers and delivery. Let active
   requests finish and reconcile claimed work separately. Record the Worker,
   configuration, bindings and three revisions per workspace. Back up D1,
   R2 and Durable Objects. Keep pending work in place.
2. In a fresh checkout with both verified tags, build the prior source with
   the draft reader, slot and delivery guards retained.

   ```sh
   git switch --detach v0.4.103
   git restore --source=v0.4.104 --staged --worktree -- src/modules src/edition/agent-door/support-reads.ts
   pnpm install --frozen-lockfile
   pnpm run source:lock
   pnpm run source:check
   pnpm run build
   ```

3. Use that build with the recorded configuration and the **same** stores.
   Switch all Worker entry points together. Do not mix in stock consumers.
   Discard old cursors. Keep restricted drafts and queued mail in place.
   Preserve current setup answers. In the native owner's
   authenticated session, GET `/api/management/projects/{projectId}/automatic-notices`.
   Verify the project, the top-level, workflow and survey revisions, hold
   states, mail settings and pending work before resuming. Leave holds
   intact. If a deliberate release is needed, PUT to the same route with
   `{"family":"workflow","action":"restore","revision":"<current revision>"}`
   or substitute `automatic` or `survey` and its matching revision. Read back.
4. Resume normal processing once the checks agree. Retain audit, claims,
   approvals and replay records. Never reset, replay jobs, resend provider
   requests or overwrite current data with an earlier snapshot. If the
   dispatch guards themselves must be removed, keep processing paused
   until a compatible fix can preserve the exclusions.

## Installation email choice

[Customer turn reporting](AGENT-DOOR.md#reporting-controls-and-recovery)
uses the existing authorized relay separately from email. A mail receipt,
hold release or outbox completion never confirms a product event. Inspect
the public message's reporting state. Do not send a test email or request
a new mailbox to check it.

Choose **Email off**, **Your email provider** or **Run Edit Run managed email** in native setup. Platform installations use the existing **Settings → App settings** and owner Publish flow when the platform carries this mail-choice contract. Workspace **Settings → Email** manages mailboxes and senders; it does not store installation provider keys.

| Choice | Selection bindings | Active provider bindings |
| --- | --- | --- |
| Off | Setup `MAIL_MODE=off`; deployed as `MAIL_MODE=off` and `MAIL_PROVIDER=none` (`MAIL_PROVIDER=disabled` is also accepted) | No sending credentials, sender or Mailgun signing key. Saved provider keys stay dormant. |
| Own provider | `MAIL_MODE=own` (legacy `MAIL_PROVIDER=direct` remains accepted), plus `EMAIL_PROVIDER=resend`, `sendgrid`, `cloudflare` or `mailgun`. A hosted deploy names the provider itself: `MAIL_PROVIDER=resend`, `sendgrid` or `cloudflare` | `EMAIL_FROM`; Resend/SendGrid: `EMAIL_API_KEY`; Cloudflare: `EMAIL_API_KEY` and `EMAIL_ACCOUNT_ID`; Mailgun: `MAILGUN_DOMAIN`, `MAILGUN_REGION`, `MAILGUN_SENDING_KEY`, and `MAILGUN_WEBHOOK_SIGNING_KEY` for receiving. |
| RER | `MAIL_MODE=rer` | Platform-assigned `MAIL_FROM`, `MAIL_RELAY_URL`, `MAIL_API_KEY`, `H2H_RER_MAIL_VERSION`, `RER_MAILBOX_ID`, `RER_MAIL_ADDRESS`, `RER_MAIL_CONTROL_URL`, `RER_MAIL_INGRESS_KEY`. Own-provider keys stay dormant. |

Native deployment also retains the existing `MAIL_API_KEY` and `MAIL_PROVIDER_API_KEY` aliases for Resend, SendGrid and Cloudflare, and `MAIL_ACCOUNT_ID` for Cloudflare. These aliases are withheld while Off. `INBOUND_EMAIL_TOKEN` may remain for other authenticated receiving paths; it grants no sending authority and the no-mail check explicitly permits it.

A hosted deploy is rer's own `rer deploy`, which checks the sender and key under Base's names, `MAIL_FROM` and `MAIL_API_KEY`. Either spelling works in the private `--env-file`: `EMAIL_FROM` is read as `MAIL_FROM` and `EMAIL_API_KEY` as `MAIL_API_KEY`, and a Worker given only the `MAIL_*` names takes them as its `EMAIL_*` settings when it starts. Native Cloudflare setup calls its entered token `CLOUDFLARE_EMAIL_API_KEY`; deployment maps it to `EMAIL_API_KEY`. For Mailgun, `MAILGUN_REGION` is `us` or `eu`. `EMAIL_API_KEY_NAME=MAILGUN_SENDING_KEY` remains compatible; omitting it selects the same binding. Mailgun never uses `EMAIL_API_KEY` as its sending key.

### Outbound email off

With Off selected, sign-in links, password resets, invitations, notifications, replies by email, the test send and surveys each report that outbound email is off. **Settings → Email** and **Setup** show the state. Imports and work that does not send remain available. Mailgun forwards are refused: Off withholds `MAILGUN_WEBHOOK_SIGNING_KEY` too. Owners use their password, or a one-time link from `node scripts/hosted-signin.mjs`, which opens the inbox but does not answer an agent. Without a Run Edit Run Business, an owner who never had a password [sets the first one with that link](account-security.md#signing-in-when-the-installation-sends-no-email). Any other owner without a password who has to answer an agent needs [the owner's sign-in link](#send-only-the-owners-sign-in-link) or [HappyToHelp opened from the Business](account-security.md#answering-your-agents-requests).

You can keep provider values in private local configuration, on the Worker or in the platform's encrypted store while Off is selected. Saving or rotating a key does not activate email, and neither does an update. While a complete provider waits behind `MAIL_MODE=off`, the sign-in page's options, a refused sign-in link, **Settings → Email** and an agent's `happytohelp.integrations.read` (`email.sending_off_because`) say so and name the command that turns email on.

### Turn email on after setup

Setup with email off binds `MAIL_MODE=off`, and that wins over any provider added later. So change both together. `MAIL_MODE` is `rer` for Run Edit Run's relay, and `own` for Resend, SendGrid, Cloudflare or Mailgun:

```sh
rer deploy --environment production --env-file <file> --set-secret MAIL_PROVIDER,MAIL_FROM,MAIL_API_KEY,MAIL_MODE
```

Name every mail setting that the file holds. A list that names `MAIL_PROVIDER` without `MAIL_MODE` is refused: nothing changes, and rer prints the full command to run. If your settings still hold the line `MAIL_MODE=off`, the refusal names that line and what to change it to. Where the Worker already holds the provider, one switch is enough: `rer deploy --environment production --set-secret MAIL_MODE=rer`, or `=own`.

### Send only the owner's sign-in link

Set `MAIL_RECIPIENTS=owner` together with your own provider (`MAIL_PROVIDER` of `resend`, `cloudflare`, `sendgrid` or `mailgun`, its key and a verified `EMAIL_FROM`) and the installation sends exactly one kind of message: the owner's own sign-in link, to the configured owner address (`H2H_SETUP_OWNER_EMAIL`, else `OWNER_EMAIL`) and nobody else. The owner opens **Email me a sign-in link** on the sign-in page, enters that address and receives a single-use link that expires after 15 minutes; an account with a second factor still proves it. Any other address, a teammate's included, gets no mail and the same answer. Everything else behaves exactly as **Outbound email off** above: password resets, invitations, notifications, replies and surveys send nothing. The default, `any`, keeps ordinary behaviour.

On a Business with no mail provider of its own, `MAIL_PROVIDER=rer` sends that same link through the platform's owner-only relay, with no DNS to set up. The platform assigns `MAIL_FROM`, `MAIL_RELAY_URL` (its `/api/managed-mail/send`) and the private `MAIL_API_KEY`: the Business's `mail.sender` answer, which a deploy from a computer connected to the Business asks for itself, and which an isolated deploy takes as settings in its private settings file. Without the conversation mailbox the platform assigns (`RER_MAILBOX_ID`), the Worker starts relay mail owner-only, so `MAIL_RECIPIENTS=owner` may be given or left out. The relay accepts mail only to the Business owner's verified address, so the configured owner address must be that one. On an installation that was set up with email off, ask the Business for the sender, and bind it from a private 0600 file:

```sh
rer business call mail.sender --tool HappyToHelp --address https://<your HappyToHelp address> --env-file <file>
echo MAIL_MODE=rer >> <file>
rer deploy --environment production --env-file <file> --set-secret MAIL_PROVIDER,MAIL_FROM,MAIL_RELAY_URL,MAIL_API_KEY,MAIL_MODE
```

Add `TEXT_RELAY_URL` and `MAIL_SUBSCRIBE_SITE_KEY` to the names when the file holds them. Conversation mail, the managed mailbox and every other message stay off, so use this on an installation without a managed conversation mailbox.

For a native deployment, put `MAIL_PROVIDER` (for example `sendgrid`), `MAIL_RECIPIENTS=owner`, `EMAIL_FROM` and `EMAIL_API_KEY` in your private `--env-file` next to the owner and installation inputs you already keep there, and run a full deployment from its checkout:

```sh
rer deploy --environment production --env-file <file>
```

First check: on the sign-in page choose **Email me a sign-in link**, enter the owner address, open the mail and press **Sign in**; then ask for a link for any other address and confirm no mail arrives.

### Reply to customers from a Business

The owner-only relay never mails a customer, so on it a reply shows **Email not sent**. To mail customers, the Business's agent calls its door's `mail.mailbox` with this Worker's own `https://<worker>.<account>.workers.dev/` address. The answer reserves one conversation mailbox for this Worker. Its settings are `MAIL_MODE`, `MAIL_PROVIDER`, `MAIL_RECIPIENTS=any`, `H2H_RER_MAIL_VERSION`, `RER_MAILBOX_ID`, `MAIL_FROM`, `RER_MAIL_ADDRESS`, `MAIL_RELAY_URL` and `RER_MAIL_CONTROL_URL`. It also carries two private keys, `MAIL_API_KEY` and `RER_MAIL_INGRESS_KEY`. Write all of them into the private 0600 `--env-file` you already deploy with, keep the installation's own `INBOUND_EMAIL_TOKEN` and `INTEGRATION_ENCRYPTION_KEY` as they are, and run the full deployment:

```sh
rer deploy --environment production --env-file <file>
```

The mailbox needs every setting and both keys. Nothing makes up a key. A Worker that already holds the owner-only relay's sender and key keeps them: a plain deploy, or a roll to a new release, leaves them in place and names the one `rer deploy --set-secret` step that replaces them. Run that step with the same file: `--set-secret MAIL_PROVIDER,MAIL_FROM,MAIL_RELAY_URL,MAIL_API_KEY,MAIL_MODE,MAIL_RECIPIENTS,H2H_RER_MAIL_VERSION,RER_MAILBOX_ID,RER_MAIL_ADDRESS,RER_MAIL_CONTROL_URL,RER_MAIL_INGRESS_KEY`, adding `TEXT_RELAY_URL,MAIL_SUBSCRIBE_SITE_KEY` when the file holds them (see [A roll that adds the company mailbox](../OPERATIONS.md#a-roll-that-adds-the-company-mailbox)). While the mailbox key is bound, ticket and customer-reply counts do not reach the Business ([Reporting controls](AGENT-DOOR.md#reporting-controls-and-recovery)). Asking `mail.mailbox` again rotates both keys: put the new pair in the file and run the same `--set-secret` step for `MAIL_API_KEY,RER_MAIL_INGRESS_KEY`. Until every mailbox setting is bound, **Settings → Email** shows conversation mail as not set up and replies are not sent.

The workspace binds the mailbox after the deploy. Until Run Edit Run qualifies its return route, **Settings → Email** shows the receiving route as not active and customer replies are not sent; the owner signs in with a password or `node scripts/hosted-signin.mjs` meanwhile. After qualification, use **Retry connection** or wait for the next route check. Replies an agent prepares keep the approvals the owner set: a reply waiting for approval sends nothing, and an approved reply is sent once.

### When the provider refuses an answer for now

A provider can refuse mail for a while, for example because its quota is used up or it has an outage. HappyToHelp then keeps the answer and sends the same email again: after a minute at first, later every half hour, for up to 23 hours. The message shows that it is still being sent. Do not write the answer again. Owners, admins, the person who wrote the answer and the ticket's assignee are told of an answer that did not leave in the end, in their notifications and by email. Each hears only of tickets they may read, and somebody who is several of these at once hears it once. That email goes to a person at most once an hour and names every ticket whose answer was not told yet, also a ticket that came in by an import. While the provider refuses this email too, it is tried again each hour for three days.

- With Resend this covers HTTP 429 and 5xx. Every try carries the same idempotency key, which Resend keeps for 24 hours, so an email it took the first time is not sent twice.
- With SendGrid, Mailgun and Cloudflare it covers HTTP 429 only, which says that nothing was taken. They document no such key, so a 5xx stays uncertain: check there before you send it again.
- A timeout or a lost response stays uncertain with every provider.

HappyToHelp stops when the customer has had a later answer in that ticket, asked not to be written to, or the message was removed. An answer that never left is marked as failed, and the owner, the admins, its writer and the ticket's assignee get a notice.

### Resend delivery events

For an installation sending through Resend, subscribe to `email.delivered`
and `email.bounced` at `POST /api/integrations/email/resend/events` on the
installation origin. Bind that endpoint's signing secret as the optional
`RESEND_WEBHOOK_SECRET` in the private deployment environment. Keep the
sending key and inbound gateway token separate. With no signing secret,
the endpoint refuses callbacks and replies still record acceptance.

The Worker verifies the Svix signature over the original body and allows
five minutes of clock skew on the signed request. It matches a unique
Resend receipt and its single primary recipient for replies accepted since
migration 368. It ignores unmatched reports and deduplicates the signed
event ID. The latest provider event time wins, with bounces first on a tie.
No webhook sends mail or changes ticket status. Read the result through
[the agent transcript](AGENT-DOOR.md#send-a-reply-or-publish-a-draft).

### Turn Mailgun on

Choose **Your email provider**, then **Mailgun**, and enter the verified sending domain, region, sender address and domain-scoped sending key. Enter the separate HTTP webhook signing key to receive Mailgun forwards; incoming Mailgun mail refuses without it. The Routes administration key is not a sending or signing key.

`rer deploy` (rer 0.2.282) checks sign-in mail only for Resend, SendGrid, Cloudflare and Run Edit Run's relay, so it refuses a deploy whose only provider is Mailgun. Until rer accepts Mailgun, deploy with one of those, or with `MAIL_PROVIDER=none`, and keep the Mailgun settings below for when it does: `MAIL_MODE=own`, `EMAIL_PROVIDER=mailgun`, `EMAIL_FROM`, `MAILGUN_DOMAIN`, `MAILGUN_REGION`, `MAILGUN_SENDING_KEY` and, for receiving, `MAILGUN_WEBHOOK_SIGNING_KEY`.

For a platform installation, save the choice and fields in **Settings → App settings**, then use the normal owner Publish flow. Stored values do not establish which bindings the currently published Worker holds. Platform adoption and installed proof remain separate from this seed's declarations.

Resend, SendGrid and Cloudflare Email Sending use the inputs in the table above and the same explicit choice and publication step. On an installation that is Off, follow [Turn email on after setup](#turn-email-on-after-setup).

Keep the file, and pass it with `--env-file` to every later deploy. rer 0.2.282 refuses a deploy without it, with exit code 4. The Worker that runs keeps running, and nothing is lost.

### Turn sending off again

Choose **Email off** and publish. For native deployment, run `rer deploy --environment production --set-secret MAIL_MODE=off`, and put `MAIL_MODE=off` in your private file, so that a later deploy with it agrees. The Worker then sends nothing and refuses Mailgun forwards, whatever mail credentials it still holds. `MAIL_PROVIDER=none` alone does not do this on a Worker that holds `MAIL_MODE=own` or `rer`. Remove a held credential with `rer deploy --environment production --unset-secret NAME`. Repoint a live Mailgun route before switching off: refused forwards are retried for 8 hours and then dropped.

### Stop Mailgun receiving

Use this to retire the signing key, for example when you leave Mailgun. First point the Mailgun route somewhere else, then run:

```sh
rer deploy --environment production --env-file <file> --unset-secret MAILGUN_WEBHOOK_SIGNING_KEY
```

Every forward is then refused. Mailgun retries a refused forward for 8 hours and then drops it, so move the route first. To rotate the key on an active installation, put the new value in the file and run `--set-secret MAILGUN_WEBHOOK_SIGNING_KEY`. This does not override an Off provider choice.

### Mail through a Mailgun route

With an active provider choice and `MAILGUN_WEBHOOK_SIGNING_KEY` bound, a Mailgun route can forward your support mail to `POST /api/integrations/email/mailgun/inbound`. Mailgun signs each forward, so the route URL carries no secret and none shows in the Mailgun dashboard or its logs. A forward is accepted when its signature verifies under the key, its timestamp is within five minutes ahead or nine hours behind, and its token has not been used before; anything else is refused without writing a record. Received, repeated and Suspended mail is answered 200, which is all Mailgun accepts; an address no workspace receives is not, so Mailgun retries it. Route setup is in [Email and integrations](../src/modules/integrations/README.md#option-3-mailgun-route).

## Receive mail that Amazon SES stores in S3

Use this when your support address receives mail through Amazon SES (the domain's MX is `inbound-smtp.<region>.amazonaws.com`) and you want that mail to reach a HappyToHelp workspace, including replies to per-conversation addresses of the form `help+<conversation id>@mail.example.com`. An SES receipt rule stores each message in an S3 bucket; HappyToHelp lists the bucket on its own schedule, reads each new object and admits it as a conversation. There is no inbound URL to protect and no function to run in your AWS account, and a message waits in the bucket for as long as HappyToHelp is down. Nothing happens until the inputs below are all set.

### What to set up in AWS

- **A receipt rule** with one S3 action, for the address and its `+label` forms, that writes each message to your bucket under the **SES prefix**, for example `ses/<name>/`. SES stores the message exactly as it received it, with its own headers on top, in an object named by the SES message id. When the rule is created SES also writes one object named `AMAZON_SES_SETUP_NOTIFICATION`; HappyToHelp records it and never reads it as mail.
- **A bucket policy** so that everything under the SES prefix was written by SES: only SES may put there, and nobody may delete there. SES's own verdict headers in those objects are then trusted; nothing else in a message is.

```json
{"Version":"2012-10-17","Statement":[
 {"Sid":"SesMayWrite","Effect":"Allow","Principal":{"Service":"ses.amazonaws.com"},"Action":"s3:PutObject","Resource":"arn:aws:s3:::<bucket>/ses/<name>/*","Condition":{"StringEquals":{"AWS:SourceAccount":"<account id>"}}},
 {"Sid":"OnlySesWrites","Effect":"Deny","Principal":"*","Action":"s3:PutObject","Resource":"arn:aws:s3:::<bucket>/ses/<name>/*","Condition":{"StringNotEquals":{"aws:PrincipalServiceName":"ses.amazonaws.com"}}},
 {"Sid":"NobodyDeletes","Effect":"Deny","Principal":"*","Action":["s3:DeleteObject","s3:DeleteObjectVersion"],"Resource":"arn:aws:s3:::<bucket>/ses/<name>/*"}]}
```

- **A replay prefix** (optional), for example `replay/<name>/`, in the same bucket. Operators write recovered copies of mail your old help desk failed to process there. It must not contain, and must not sit inside, the SES prefix. Nothing under it is ever trusted as authenticated, whatever its headers say.
- **A read-only key** for HappyToHelp. It needs to list and get under the two prefixes and nothing else; add `kms:Decrypt` for the specific key only if the bucket uses SSE-KMS.

```json
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":"s3:ListBucket","Resource":"arn:aws:s3:::<bucket>","Condition":{"StringLike":{"s3:prefix":["ses/<name>/*","replay/<name>/*"]}}},
 {"Effect":"Allow","Action":"s3:GetObject","Resource":["arn:aws:s3:::<bucket>/ses/<name>/*","arn:aws:s3:::<bucket>/replay/<name>/*"]}]}
```

### The inputs

All seven are optional on a new deployment. The reader is **off** unless the bucket, the SES prefix, the mailbox, the region and both halves of the key are set; the replay prefix is optional. A partial set, or a value of the wrong shape, is refused when you deploy.

| Input | Meaning |
| --- | --- |
| `LEGACY_MAIL_S3_BUCKET` | The bucket. |
| `LEGACY_MAIL_S3_PREFIX` | The SES prefix, ending in `/`. SES's verdict headers under it count. |
| `LEGACY_MAIL_S3_REPLAY_PREFIX` | Optional. The operator-written prefix, ending in `/`. Never authenticated. |
| `LEGACY_MAIL_S3_MAILBOX` | The one address this reader admits mail for, and its `+label` forms. It must be the inbound address of a workspace (**Settings → Email**); mail waits until one is. |
| `LEGACY_AWS_REGION` | The bucket's region, which is also where SES receives. |
| `LEGACY_AWS_ACCESS_KEY_ID`, `LEGACY_AWS_SECRET_ACCESS_KEY` | The read-only key. Runtime secrets; they appear in no response, row or export. |

How to turn the reader on and off is in [Operations](../OPERATIONS.md#receiving-mail-that-amazon-ses-stores-in-s3).

### What HappyToHelp does with each object

- **Lists both prefixes every minute**, through every page, and gives each new key one receipt. Each minute it gives up to 20 new keys per prefix a receipt, and reads and admits up to 10 messages, so a backlog of N messages takes about N/10 minutes. The replay prefix is listed only in a minute that took in the SES prefix to its end, so a message's SES copy is always recorded before its replay copy. Every request is a signed read-only `GET` to the bucket's own host under the two prefixes.
- **Binds the message to your mailbox by SES's own record.** The envelope recipient is read only from the first `Received` header, and only when it names SES receiving in your region and carries a `for` clause. The message is routed only when that address is the mailbox or one of its `+label` forms. It is never taken from `To:` or `Cc:`. Anything else is held in the workspace that receives on the mailbox as **Suspended** with the reason `envelope_recipient_unproven`, with its bytes kept.
- **Judges the sender by SES's verdict.** For the SES prefix only, the first `Authentication-Results` header counts, and only when its server is `amazonses.com`. A passing DMARC for the From domain, a passing DKIM or SPF aligned to it, verifies the sender and the mail is admitted. A failing check, or a header that cannot be read unambiguously, lands in Suspended as `authentication_failed`; no verdict at all lands as `sender_unproven`.
- **Threads replies.** `help+<conversation id>@…` joins that conversation when the sender is its contact, a participant or a member, as it does for every other way mail arrives. A reply address issued by HappyToHelp (`+r.<token>`) joins by possession. Everything else follows the usual rules for new mail.
- **Never trusts the replay prefix.** Mail there is routed to the plain mailbox with its label dropped, so even a live reply address cannot admit it. It lands in Suspended as `sender_unproven`; it creates no message, no AI work and no outgoing email. Review it in **Suspended**: because its sender is unproven, it can be kept as a private note, and Suspended keeps it for 14 days.
- **Admits once.** By object key, by SES message id (a copy of a message under the replay prefix holds nothing new once its SES copy is known), by Message-ID and by the private copy's key. Reruns change nothing. If the legacy desk also stored the message, a [legacy delta sweep](LEGACY-EXPORT.md#delta-sweeps) skips it: the receipts keep each SES message id for that.
- **Waits for its workspace.** While no workspace receives on the mailbox the receipts are `pending_mailbox`, neither admitted nor held; they are retried every minute.
- **Retries and shows failure.** An S3 or other error retries with a delay that starts at seconds and grows to an hour; after twelve attempts the receipt shows as `failed`. One failing object never delays the others.
- **Holds mail over 25 MB** whole in Suspended as `message_too_large`, and never admits it. An object larger than SES stores (40 MiB) is shown there too without being read, and stays in the bucket.
- **Keeps the message private.** Before admitting it, HappyToHelp writes an encrypted copy of the raw message (it can carry a live reply address) to private storage, deletes it once the receipt is final, and sweeps a final receipt's copy left behind after a minute and any copy after seven days. The sweep runs every scheduled tick whether or not the reader is configured, so turning the reader off keeps no copy longer. Each receipt records the workspace it is read for with its private copy, and contact erasure in that workspace clears the receipt's sender and copy, reader on or off; an erasure in any other workspace leaves the reader's receipts as they are. A receipt read before the workspace was recorded is the workspace's that receives on the mailbox, and the reader records it on its next run. Review copies in Suspended have reply addresses redacted.

### What you see

The email settings read (`GET /api/management/projects/:projectId/email-settings`, owners and admins) gains `legacyMailS3` for the workspace that receives on the mailbox, and `null` for every other workspace and whenever the reader is off:

```json
"legacyMailS3": {
 "mailbox": "help@mail.example.com",
 "lastListedAt": "2026-11-08T10:00:00.000Z",
 "lastListError": null,
 "counts": {"pending":0,"pendingMailbox":0,"complete":12,"held":{"envelope_recipient_unproven":1},"failed":0,"setupNotice":1,"duplicate":0,"replay":0}
}
```

`lastListedAt` is the last list that succeeded and is `null` before the first. `pending` counts receipts listed but not finished, including those in flight or waiting to retry; `held` counts by Suspended reason; `replay` counts every receipt from the replay prefix in any state.

## Managed email

A compatible installation that selects Run Edit Run managed email receives an address from Run Edit Run before its first workspace is created. Setup shows it under **What we’ve set**. There is no customer mail key, provider account or DNS task. Your own provider choice uses Resend, SendGrid, Cloudflare or Mailgun; Off keeps provider sending and Mailgun receiving credentials unbound.

**Settings → Email** shows configuration, receiving-route activity and actual inbound observations separately. An active route is not proof that mail arrived. The last outbound timestamp means **provider acceptance**, not inbox delivery. Password recovery and sign-in links use this same sending service. A failed binding stays visible; **Retry connection** repeats the original allocation rather than inventing another address.

Customer replies use a private recipient-specific Reply-To address and retain the relay’s RFC Message-ID for threading. CC, BCC, inline images and attachments use the same native permissions and frozen recipient snapshot as other transports. Files over the included-file limit are linked through the existing authorized file route. A timeout or lost response stays uncertain and is never sent again automatically. A conversation reply, a scheduled reply or a problem’s reply to its incidents that is refused because the sending key was just rotated has not reached the relay: it shows as in progress (a scheduled reply as sending) and the same command is submitted once more, under the same identity, after the rebuilt release holds the new key; about an hour after the first refusal it fails instead, and a scheduled reply then shows as failed. Other mail, such as sign-in, invitation, report and trigger mail and the Settings test email, is not held and fails at once. **Check retained send receipt** reads the relay’s existing result without sending.

Additional workspaces receive distinct allocations. Renaming a workspace or rotating relay/ingress credentials keeps its address and history. Deletion stops local intake immediately and durably queues retirement of the platform mapping. Custom mailboxes remain an optional later connection; checking a website’s DNS never replaces the managed sender.

Signed MIME enters through `/api/integrations/email/rer/v1/inbound`. The edge’s verified, failed or unproven authentication verdict is passed to native admission; message-supplied authentication headers do not establish sender authority. Failed and unproven senders follow the existing Suspended policy, unless an existing recipient grant independently proves possession. Duplicate delivery identities cannot create another ticket; changed bytes are held for review.

Original managed MIME is encrypted with the installation’s stable integration data key before acknowledgment. Acknowledged transport buffers expire after one minute; failed intake is retained for at most seven days of scheduled cleanup, while digest tombstones remain. Conversation history and attachments have their existing retention. Relay and ingress keys are separate from that data key. Preserve the data key privately when rotating transport keys; never include it in an archive. Exports retain conversations, attachments, RFC thread identities, routing history and redacted receipts. Restored routes are revoked, reply-grant metadata is unusable, and mailbox-control effects are excluded. This does not qualify the complete hosted export or live mail path: those gates remain pending with their owners.

The Managed journeys replace only the external relay/edge network boundary. They establish application engineering behavior, not delivery through a real mail domain, provider account or deployed platform.

## Hosted installation

A local trial cannot receive or send email. Use the website chat to try conversations locally; do not configure DNS or mail routing for `localhost.test`, which is reserved for the trial.

Mail in needs a domain you own: Cloudflare Email Routing (or SendGrid Inbound Parse) on that domain, routed to the Worker. A `workers.dev` address alone cannot receive mail, so no reply address is issued there. Decide this before you deploy.

With Cloudflare Email Routing, also turn on **Enable subaddressing** (plus addressing) in its settings. A customer's answer comes to `support+r.…@` your domain, and without it Cloudflare drops that answer unless a catch-all rule takes it.

To use email, the installation owner needs a hosted HappyToHelp installation and a real mailbox or a receiving address on a domain they control. Choose one path:

- **A mailbox at Google or Microsoft:** register an OAuth app and install its credentials using the steps below, then authorize the mailbox in **Settings → Email → Add mailbox**.
- **An IMAP and SMTP mailbox:** allow its exact hosts and TLS ports using [IMAP and SMTP setup](#connect-imap-and-smtp), then enter the mailbox credentials in **Add mailbox**.
- **Forwarding to HappyToHelp:** configure a hosted sending provider as described above, an inbound credential and a route to the hosted Worker. Follow [Receive email](../src/modules/integrations/README.md#receive-email) for Cloudflare Email Routing, SendGrid Inbound Parse or your own gateway. Use a dedicated subdomain to preserve your existing mail routing.

### Reply threading

A reply carries `In-Reply-To` and `References` naming the newest mail of the conversation its recipient holds: their own latest message, or their copy of the previous reply when that copy carried the installation's own `Message-ID`. A copy of a customer's message sent to another participant is never named to the customer, so a mail client that threads by these headers keeps replies in a row under the customer's mail. `References` names that one message, not the whole chain. Resend, SendGrid and Mailgun also carry the installation's own `Message-ID`. Cloudflare Email Sending assigns every `Message-ID` itself and rejects a supplied one, so on that provider none is sent or recorded, replies in a row name the same earlier message, and the thread is held by `In-Reply-To`, `References` and the `mailbox+r.<token>` reply address instead ([Cloudflare's header reference](https://developers.cloudflare.com/email-service/reference/headers/)).

Connecting a mailbox does not configure installation sign-in and invitation mail. Keep the installation's sending provider configured as described at the start of this guide. A provider account, permission to use the mailbox and a deployed configuration are prerequisites, not supplied by a local trial.

An answer to an automatic message, such as “Request received”, comes back to the mailbox the customer wrote to. “Request received” and “solved” also leave from that mailbox when it is a connected Gmail, Microsoft 365 or IMAP mailbox, with its signature. Workflow and survey mail keeps the workspace's sender.

A teammate can also answer from their own mailbox and copy the support address. The answer joins the ticket. HappyToHelp does not mail it to anyone the teammate's own mail names in To or Cc; other people on the ticket get it from HappyToHelp once. An answer that the first sync of a connected mailbox finds is old and is mailed to nobody. When a teammate writes to a client and the mail belongs to no ticket yet, the first person outside your company in To, then Cc, is the customer, and each such mail opens its own ticket.

An answer somebody writes in Gmail, Outlook or another mail program, straight from the connected mailbox, joins its ticket too. HappyToHelp reads the mailbox's sent mail for this: Gmail from the conversations it finds in the Inbox and from then on, Microsoft 365 and IMAP from 30 days before the first sync on. The answer counts as the team's and is mailed to nobody. It names the teammate when their own address sent it, and otherwise the mailbox's address. A solved ticket stays solved. When the customer has written again before HappyToHelp reads that answer, it still takes its place by the time it was written: it answers what came before it, the later question goes on waiting, and neither the customer nor a teammate is mailed. Workflow rules do not run for such a late answer. Those for the later question still do, and a reply that a teammate drafted or scheduled to that question stays as it is. Sent mail that answers no open ticket, or that went to nobody on the ticket, is not kept: HappyToHelp notes only that it has seen it. An IMAP server must name its Sent folder.

## Connect Gmail or Microsoft 365

The installation owner registers an OAuth application for this installation. Use your own application credentials and HappyToHelp origin; a connection on another installation does not authorize this one.

### Installation settings

The runtime reads `APP_ORIGIN` for its callback origin. On a native deployment, follow [Custom application origin](INSTALLER.md#custom-application-origin): attach your hostname and set `H2H_PUBLIC_ORIGIN` in the private deployment env file. The Worker uses it as `APP_ORIGIN` when it starts. If you use the default hosted workers.dev origin, register that actual HTTPS origin instead. Register the exact callback below, replacing `support.example.com` with your HappyToHelp host, without adding a trailing slash:

| Provider | Installation inputs | Registered redirect URI |
| --- | --- | --- |
| Gmail / Google Workspace | `GOOGLE_MAIL_CLIENT_ID`, `GOOGLE_MAIL_CLIENT_SECRET` | `https://support.example.com/api/management/mailboxes/oauth/gmail/callback` |
| Microsoft 365 / Outlook | `MICROSOFT_MAIL_CLIENT_ID`, `MICROSOFT_MAIL_CLIENT_SECRET` | `https://support.example.com/api/management/mailboxes/oauth/microsoft/callback` |

Both use `INTEGRATION_ENCRYPTION_KEY`, the installation's base64-encoded 32-byte encryption key. Retain the existing key; replacing it without migrating credentials makes existing connections unreadable. Native setup generates this key for a new installation. Back it up privately with your installation secrets.

Keep input values in an owner-only, mode 0600 private env file outside the repository. Preserve your existing owner, origin and sending-provider settings in that file. These inputs can be saved while email is Off, and saving them turns no sending on. Do not paste keys in ticket notes, shell arguments or source files.

For an already deployed installation, install each provider input from the private file, substituting the input name only for `SETTING_NAME`:

```sh
pnpm exec rer deploy --environment production --env-file /path/to/private-mail.env --set-secret SETTING_NAME
```

Repeat for both client inputs and, only if not already installed, `INTEGRATION_ENCRYPTION_KEY`. The same command installs the IMAP settings below. For a hostname or sending-provider change, run a full deployment with the same private file. When you switch between Run Edit Run and your own provider, the installer automatically replaces the held mail key once it has recorded the previous deployment’s mail inputs. Saving one of these inputs does not turn on an Off installation or change its origin. To turn it on, see [Turn email on after setup](#turn-email-on-after-setup).

### Google Gmail setup

Do you keep answering in Gmail, and should HappyToHelp only read? Follow
[Read a Gmail mailbox, without sending](gmail-read-only.md) and nothing here.

For **Live mail**, which also sends, take the same steps with these differences:

- **Audience.** **Internal** covers mailboxes in your own Google Workspace organization only. For any other, choose **External** and add the mailbox under **Audience → Test users**. In testing, the access ends seven days after consent. Outside testing, Google can require its verification first. Complete it before you rely on unattended mail.
- **Permissions.** For an external app, add under **Data Access** what HappyToHelp requests:
  - `https://www.googleapis.com/auth/gmail.readonly` to read mail and attachments.
  - `https://www.googleapis.com/auth/gmail.send` to send replies.
  - `https://www.googleapis.com/auth/gmail.settings.basic` to discover accepted send-as aliases.
- **Mode.** In **Add mailbox**, choose **Live mail: send and receive**, and enter the **Sender / brand name**. Approve all that Google asks for.

HappyToHelp requests offline access, so sync goes on after the browser closes. If offline access was not granted or a grant expires, resolve it in Google and use **Reconnect** with the same mailbox account.

### Microsoft 365 setup

To read a mailbox that people still answer from, without sending, follow [Microsoft 365](moving-in.md#microsoft-365) instead. It needs a registration of its own with reading permissions only.

1. Sign in to the [Microsoft Entra admin center](https://entra.microsoft.com/), then open **Identity → Applications → App registrations → New registration**. Name the app for this installation. To support Microsoft 365 and Outlook.com with this connector's `/common` authorization endpoint, choose **Accounts in any organizational directory and personal Microsoft accounts**.
2. Under **Authentication**, add a **Web** platform with the Microsoft callback from the table as its redirect URI. Use the hosted HTTPS origin, not your widget website. This connector uses a confidential server app; leave public-client and implicit-grant flows disabled.
3. Under **API permissions**, add **Microsoft Graph → Delegated permissions**: `User.Read`, `Mail.Read` and `Mail.Send`, plus `offline_access` for refresh tokens. The connector acts as the signed-in mailbox user; application permissions and client-credentials mail access are not used.
4. Under **Certificates & secrets**, create a client secret. Copy its **Value**, not its Secret ID, into `MICROSOFT_MAIL_CLIENT_SECRET` in the private env file. Copy **Application (client) ID** from Overview into `MICROSOFT_MAIL_CLIENT_ID`. Record the secret's expiry privately and rotate it before it expires. Install both inputs using the command above.
5. If the tenant blocks user consent, have its administrator review and grant the delegated permissions under **API permissions**. The account needs an accessible Exchange Online or Outlook mailbox; app registration alone does not create one.
6. As a workspace owner or admin, open **Settings → Email → Add mailbox → Microsoft 365 / Graph**, choose **Live mail**, or **Read only** if you keep answering in that mailbox, enter the sender/brand name and select **Authorize mailbox**. Complete any HappyToHelp security verification and consent as the mailbox account you intend to connect.

Resolve redirect mismatches, expired secrets and tenant consent restrictions in Entra before reconnecting. HappyToHelp requests `offline_access User.Read Mail.Read Mail.Send` and retains an encrypted refresh credential; it does not ask for a tenant ID input or provide an app-only grant. A shared mailbox can be [read](moving-in.md#a-shared-mailbox), but not answered from here. Use **Reconnect** with the original mailbox account after restoring access.

Authorization expires after ten minutes, works once and is tied to the signed-in administrator and workspace. If configuration is missing, the connection remains unavailable; no simulated connection substitutes for provider consent.

## Connect IMAP and SMTP

To read a mailbox that people still answer from, without sending, none of this is needed: see [Work beside a mailbox that is still in use](moving-in.md#work-beside-a-mailbox-that-is-still-in-use).

The installation owner first allows the mailbox servers; a workspace user cannot add arbitrary network hosts for sending and receiving from the connection form. A mailbox that is only read may be on any public mail server, over TLS on an allowed port.

1. Ask your mail provider for its **IMAP over TLS** and **SMTP over TLS** hostnames and ports, and whether an app password is required. The Worker must be able to open outbound TLS sockets to both hosts. IMAP defaults to **993** and SMTP to **465**. Plaintext and STARTTLS, including servers that offer only STARTTLS on port 587, are not supported by this connector.
2. In the installation's private mode 0600 env file, set `MAILBOX_SOCKET_HOSTS` to both exact hostnames, separated by commas, for example `imap.example.com,smtp.example.com`. Use hostnames only, without URL schemes or ports. Wildcards and numeric IP addresses are refused. Retain any hosts needed by other connected mailboxes when editing this installation-wide list.
3. Set `MAILBOX_SOCKET_PORTS` to the allowed numeric TLS ports if different from the default `993,465`. The connection form accepts only ports in this installation-wide list. Ask the provider for its trusted IMAP authentication-service identity and set `MAILBOX_IMAP_AUTHSERV` to that exact identity. Without it, IMAP senders remain unverified and their messages require Suspended review; do not copy an identity from an untrusted message header.
4. Install `MAILBOX_SOCKET_HOSTS`, and any configured `MAILBOX_SOCKET_PORTS` and `MAILBOX_IMAP_AUTHSERV`, using the `--set-secret SETTING_NAME` command in [Installation settings](#installation-settings). Retain the installation's `INTEGRATION_ENCRYPTION_KEY` and enabled email configuration. Reload **Settings → Email** after the deployment finishes; an empty host list keeps the connector unavailable.
5. Choose **Add mailbox → IMAP and SMTP**, then **Live mail**. Enter the mailbox address, allowed IMAP/SMTP hosts and TLS ports, and the IMAP username and password. Use an app password if required. Supply separate SMTP credentials only if they differ; otherwise the IMAP credentials are used for SMTP too. Select **Save mailbox**.

Saving verifies access to both servers before the connection is usable. Resolve host/port refusals in the installation allowlists, and authentication or socket failures with your provider. Credentials are encrypted and never shown again. Then use **Sync now** and check connection errors before relying on mail intake. The first sync can read existing Inbox mail, so review that mailbox before starting.

## Forwarding, aliases and signatures

For forwarding, configure **Receive Email** and point your existing provider or relay at the installation's inbound route. The [integration setup guide](../src/modules/integrations/README.md#receive-email) describes the forwarding transports and installation sender. Registering a forwarding mailbox does not configure your external mail server's forwarding rule.

Expand a mailbox to manage **Sender and aliases**. Add an alias to receive messages addressed to that alias. Receiving at an alias does not grant permission to send from it. Gmail send-as aliases must be accepted by Google; Microsoft proxy aliases are receive-only in this connector. IMAP aliases use the configured SMTP server, which must permit the selected sender. A forwarding sender also depends on the installation email provider's verified-sender policy.

Under **Email signature**, save a mailbox default or an agent-specific signature. An agent signature takes precedence over that mailbox's default when that agent sends. Choose **Default sender address** and **Save sender identity** to set the mailbox's sender. Sender names, aliases and signatures remain scoped to the selected mailbox and workspace.

## The lines above an AI agent's email

Two lines stand above every email that your AI agent writes to a customer: a name, and `This reply was written by an AI assistant.` The request you approve shows both, with the signature and the whole email. Under **Settings → Email → Email your AI agent writes** you can change each of them or leave it out; **Setup** names them too. Until you choose, both stay.

- **Name on top.** It is the name of your company, another name that you give, or none. It is never the name of the agent's sign-in or of the computer it runs on.
- **Line about AI: other words on emails you approve yourself.** Say more here, for example `Written with an AI assistant, read and approved by Tamsin`. Write only what is true. The words stand on an email only when the person who saved them said yes to that very email. An email that goes out under a lasting yes, or that somebody else approved, keeps the plain line.
- **No line about AI.** It is left out of every email your agent writes, also of those that go out under a lasting yes. Some countries require that customers are told about AI: check what holds for you. HappyToHelp's own assistant, which answers without your agent, goes on saying that it is AI.

With both left out, the email begins with the agent's words.

If you change a name, a line, a signature or a sender while a request waits, your yes to that request sends nothing and the agent asks you again with the new email. An email you approved that has not left yet stops in the same way; its message shows **Email stopped**.

## Sync, backfill and reconnect

Expand a mailbox to see its connection status, saved cursor, last successful sync and error. **Sync now** fetches the next bounded batch. The first sync starts with existing Inbox mail, so review the mailbox contents before starting it. Mail found by the first sync or a backfill gets no automatic “Request received” message: its sender wrote before HappyToHelp was reading. Nor does a customer whom somebody has already answered in the mailbox itself. **Backfill history** resets the scan to the beginning of the Inbox; use subsequent **Sync now** requests to continue its saved cursor rather than repeatedly restarting backfill. The saved provider cursor records progress, and incoming messages retain stable identities to detect repeated delivery. Gmail stores history/page progress, Microsoft stores a delta link, and IMAP stores UID validity and the last scanned UID. Mail that a filter archived, or that lay in another folder, comes in once somebody puts it into the Inbox. If it was written before the mailbox was connected, it gets no “Request received” message either.

After Google or Microsoft sends you back, the page says which mailbox is connected and what happens now. When something is wrong, the mailbox says what happened and what to do; for a reply the provider refused or did not confirm it names the ticket.

A rejected or revoked credential, or an IMAP password the server refuses twice in a row, shows **Reconnect required**, and each workspace owner gets one email that mail has stopped, when the installation has its own email sender. Use **Reconnect** and authorize the original mailbox account. A mailbox whose saved provider history has expired or whose IMAP UID state changed needs an explicit backfill decision. Do not treat a cursor error as proof that all mail was received.

One message delivered to several connected mailboxes in the same workspace creates one customer message. Each mailbox records its own progress. A permanently refused message is recorded in the audit and skipped so later mail can arrive; temporary failures retain the cursor and back off, from five minutes up to half an hour, while healthy mailboxes sync first. A message that the provider lists but does not hand over, because it fails or asks to slow down, waits: the other mail goes on, and HappyToHelp asks for it again after five minutes and then less and less often, at least once an hour, until it comes. **Sync now** asks for all waiting messages at once, and the mailbox shows how many wait. Each workspace owner gets an email when a message has waited, or the whole mailbox could not be read, for four hours. Mail that an earlier version put into Suspended without its content after three failed downloads is fetched again after the update, without an automatic “Request received” message. Only mail that was received and could not be read three times is held in **Suspended**, with its original content.

Disconnecting removes local provider credentials and routing aliases, stops new intake and sending through the connection, and retains ticket history and delivery receipts. It does not revoke the application grant in your Google or Microsoft account; remove that grant at the provider if needed. Connecting the mailbox again later continues where the last sync stopped: Inbox mail that came in meanwhile is added without an automatic “Request received” message, because people answered it in the mailbox itself, and mail already in HappyToHelp is not repeated. If the provider no longer knows that position, the Inbox is read as in a first sync. An outgoing delivery with an unknown outcome needs reconciliation: do not create another send merely because no success response was received. For inbound mail stuck during admission, see [Inbound email recovery](INBOUND-EMAIL-RECOVERY.md).

## Review Suspended mail

Open **Suspended mail** to inspect held messages. The view shows the reason, sender, authentication information, headers and plain text. Its count and oldest-message age help operators review mail before retention expires. Suspended mail creates no ticket, automatic reply, AI work or customer notification while held.

A mail with a subject and no text of its own is taken in with its subject as its words. A mail that says nothing, such as one with no subject, text or attachment, or only a quote of earlier mail, waits here as `message_empty`.

Held mail that names one of your tickets may be the answer you wait for, for example when a customer's colleague replies from another address. The ticket's assignee is then told once, in the notification inbox and by email, that mail waits; for an unassigned ticket its group and the teammates who hear of unassigned tickets are. The notice repeats nothing of the mail. More held mail for the same ticket brings no second notice, and machine mail, mail from a blocked sender and mail that names no ticket bring none. While such mail waits, scheduled rules send the customer of a pending ticket no reminder and leave its status alone. They go on once the mail is recovered, deleted or expired.

Treat the message's claimed sender and header text as evidence to review. Preview is plain text; HTML, remote images and other active content are not executed. Attachment inspection returns filename, type and size. Small plain-text and JSON attachments can be inspected as text; other files remain metadata-only, so do not assume their contents have been inspected.

Operators with permission to manage conversations can review, recover and delete held mail. Select an existing target conversation or recover into a new ticket. Public recovery requires proven sender authority; an authenticated false-positive spam message returns as a normal customer message without retrospective AI work or acknowledgement. A failed or unproven sender can be retained only with **Recover as a private operator note**, which records it as unverified evidence rather than speaking as the customer. Private-note recovery into a new ticket keeps its requester explicitly unproven, and the message's attachments stay with the note. An agent can list, read and release held mail with the same checks; see [the agent door](AGENT-DOOR.md#find-held-mail-and-release-it-into-a-ticket). Recovery does not grant the sender authority for future mail; operators may reply normally after review.

Use **Delete email** for unwanted messages. Owners and admins use **Allow sender**, **Block sender** and **Remove sender rule** for a full address or an `@domain` in this workspace. Block rules take precedence. An allow rule does not establish identity or override failed authentication. Recovery, deletion and sender-rule changes are audited.

Messages above the 25 MB receiving limit, or with more than 20 attachments or an attachment above 20 MB, stay in Suspended rather than creating a partial ticket. An oversized raw message is retained as metadata-only `original.eml`; its sender remains unproven. Attachment-limit recovery cannot discard files to bypass the limit; retain the message as a private operator note or request a smaller replacement.

Teammates who may review held mail and are emailed about unassigned messages get one email about each held message, and one more two days before it is deleted ([Notifications](notifications.md)).

Held messages expire after **14 days**. Expiry explicitly deletes held content and records an audit event; reads and the scheduled cleanup process remove expired entries. Deleting or expiring held mail does not send a reply.

## Create an email ticket or log a call

From the inbox, open **New ticket**. Choose **Email requester**, enter the requester's email and optional name, select a mailbox and authorized sender address, and add the subject, message and any CC/BCC recipients. Leave **First comment** set to **Public reply — email requester**, review recipients and select **Create and email**. To start privately, choose **Internal note — no email**, enter your note and select **Create ticket**. This keeps the email mailbox and channel but saves only a team-visible note, without sending or queuing customer email. Open the ticket later and use **Send** for an explicit public reply; the private note is excluded from customer mail and transcripts. The customer is the requester; the operator is the submitter. CC recipients receive visible copies; BCC recipients receive hidden copies and are not automatically authorized to participate in the ticket.

Choose **Log a call** to record a subject and private call notes for a requester without emailing the customer. A caller without an email address needs only a name; put the phone number in the call notes. Each such call creates its own customer record. Call logs cannot send CC or BCC copies. These flows cover an individual email or call; bulk proactive notices and SMS/WhatsApp template creation are separate unfinished capabilities.

A send failure or unknown delivery result is visible. Retrying the same creation identity must not produce a second ticket or replay a possibly completed send. Investigate an unknown provider outcome before starting another creation.

## Replies after moving from another help desk

Move in preserves supported email threading keys from explicit export fields for Zendesk, Help Scout, Freshdesk and Intercom. These include message reference headers and supported vendor ticket tokens or reply addresses. Export the actual notification headers/reply metadata where possible; a source ticket ID alone cannot reconstruct every notification ever sent.

After you repoint the live email channel, a matching reply can find the imported conversation. Supported subject tokens include native `[H2H:id]`, Zendesk `[XXXX-XXXX]` and `[Ticket #number]` (also `[Request #number]`), Help Scout conversation `[#number]`, and Freshdesk `[#number]`. Help Scout, Freshdesk and Intercom also retain explicit reply addresses. Intercom has no subject-token scheme. Imported source Message-ID chains take priority over subject numbers/tokens, then reply addresses; vendor-header metadata is a final fallback. A key shared by multiple records still requires review, and native-thread conflicts retain their ordinary review rule. A token or reply address identifies a candidate ticket, not the sender's identity. Ambiguous matches and replies from a different or unproven customer go to review instead of being attached to another customer's history. Review the authentication evidence and requester before recovering them. Vendor tokens match only imported keys in this workspace. An authenticated reply with an unmatched token from a vendor whose keys were imported creates a new ticket tagged **Possible pre-migration reply**. Without imported keys from that vendor, bracketed order numbers and references follow ordinary new-ticket routing. Unproven or failing sender authentication still requires review.

An unmatched RFC reply chain or forwarded reply recipient can also receive the migration hint when the workspace retains a completed or undone import. Undo removes the imported keys and their authority to route to a ticket; the retained import journal only supplies context for the hint. A reviewed reimport restores the keys, and repeating a completed import creates no duplicates.

For fresh mail without a thread match or migration hint, HappyToHelp looks for the customer's most recently active open, writable conversation. It skips form submissions and the read-only source of a merge. A connected mailbox looks only at its own tickets. If nothing qualifies, the email starts a new ticket. Mail that joins an open ticket this way counts there as a question of its own, so the ticket is not [solved without naming it](tickets.md#status-and-what-customers-see). Merging two tickets does not automatically send fresh mail to the survivor.

An imported ticket can still show Open after the old desk closed it. It becomes eligible for fresh mail only after a message other than automatic inbound mail is saved here, such as a matched customer reply or a teammate's public reply. Imported comments, private notes and out-of-office notices alone do not count. The notices stay visible in the transcript. Earlier local messages still count, including replies saved before an outbound send failed. Existing mail stays where it was filed.

A customer's matched reply to a Closed ticket creates a linked follow-up. The original ticket stays Closed.

Imports do not activate the old vendor's reply addresses or send notifications. Test replies to real pre-cutover notifications from each vendor before relying on the cutover. See [Move in your history](moving-in.md) for the broader migration boundary.

Imported Zendesk tickets also retain their source ticket number. Explicit
`[Ticket #123]` and `[Request #123]` subject tags propose that imported ticket;
ordinary order numbers do not grant sender authority. Conflicting keys or a
different customer still go to Suspended for review.

Imported Help Scout conversation-number tags such as `[#1901]` use the export’s explicit `number`, independently of its API `id`. The same bracket form can also name a Freshdesk ticket; if imported keys identify multiple tickets, the message is held for review. Neither form grants sender authority, and an API ID is never guessed to be a Help Scout notification number.

## Import history only

Run Edit Run fleet, 2026-11-17.

In **Settings → Email → Add mailbox**, choose **Google Gmail**, **Microsoft 365 / Graph**, or **IMAP and SMTP**, then set **Mode → Import history only** before connecting. This mode reads selected folders into a private Move in review. It does not send, receive live mail, start automatic replies, notify anyone, run AI, create tasks, trigger workflows or start SLA clocks. Historical conversations stay hidden from customers and excluded from Reports. Nothing marks, flags, moves or deletes provider mail. There is no scheduled history polling, including after the import finishes. Adding this connection does not switch off any live receiving or forwarding you already configured.

For Gmail, history consent requests only `https://www.googleapis.com/auth/gmail.readonly`; it does not request sending or send-as settings access. See [Google's scope documentation](https://developers.google.com/workspace/gmail/api/auth/scopes). For Microsoft, history consent requests delegated `Mail.Read`, `User.Read` (to identify the connected account) and `offline_access` (to refresh its read credential). It requests neither `Mail.Send` nor `Mail.ReadWrite`. See [Microsoft's permission reference](https://learn.microsoft.com/en-us/graph/permissions-reference#mailread). Tokens use the existing encrypted mailbox custody. Register the app and install its client credentials using the setup instructions above; an administrator may need to approve consent. Register only the read permissions initially if you are importing first; add sending permissions when you choose to turn live mail on. If your organization previously granted Mail.Send to this app, ask your Microsoft administrator to remove that earlier grant, then authorize read access again from HappyToHelp.

For IMAP, history mode asks only for the existing IMAP host, TLS port, username and password. It does not ask for or store SMTP fields. Only the IMAP host and port need to be allowed for this step. It uses `EXAMINE`, UID searches and `BODY.PEEK[]`, so fetching a message does not mark it read. Folder names use the provider's IMAP wire names. The mail provider must allow IMAP reads; this mode does not change the server-side privileges of an app password.

Expand the connected mailbox, choose **Choose folders**, select the folders and click **Review history**. Gmail labels are treated as folder selections; overlapping labels do not duplicate messages. Microsoft includes child folders in the list. Each conversation carries the names of the folders its messages were found in as tags. For Gmail these are all its labels, stars and Inbox included, also the ones you did not select. The conversations themselves arrive as closed, so use these tags to find what was still to do. The selected messages are grouped by provider thread (Gmail/Microsoft) or Message-ID reference chains (IMAP). Messages outside the selection are not fetched to fill a thread. Open **Move in**, inspect the records and any refusals, and approve the import. Customers become unverified contacts. Replies from the connected mailbox’s own address, and from the email address of anybody who is already in this workspace, appear as team replies from **Unknown source author**. If your team answered from their own addresses, invite them before you read the history, or their answers arrive as a customer's. No customer account access is created. Repeat reads recognize records already held. After a completed undo, reading the same selection creates a fresh review with its own reversal journal. **Undo** in Move in reverses unchanged imported records and preserves later native edits under its existing conflict rules.

If a customer is already a contact in this workspace, every conversation they appear in is held back, including conversations where they only sent a reply. Review the affected conversations in **Move in** and keep those threads in your original mailbox, or import them into a separate workspace without that contact if you need them in HappyToHelp. Keep the existing contact and its history.

This first history reader is bounded: at most 20 selected folders, 1 MiB of source MIME and 150 provider read operations per request; the resulting export must fit Move in's 2 MiB/5,000-record limits and 960 KiB per record. A selection exceeding the reader bounds is refused before import custody. Choose smaller folders. Attachments follow the existing supplied-byte limits (48 KiB each, up to 20 per conversation; supported text, PDF, PNG, JPEG, GIF and WebP). A conversation with another kind of file, a larger one or more than 20 comes in with its words and the files that fit. The files left in the mailbox are listed in the review and named under the message. Large mailbox migrations needing checkpointed provider reads are not supported by this first reader.

### Turn on live mail later

The separate **Turn on live mail** step asks for sending and live receiving when you are ready to answer customers in HappyToHelp. Google then requests `gmail.send` and `gmail.settings.basic` alongside reading; Microsoft adds `Mail.Send`. You must complete fresh provider authorization. IMAP requires the SMTP host, TLS port and sending credentials, checked alongside IMAP. A technical person must allow the server/ports or update the provider app's permissions and installation credentials; your mail administrator may need to approve the change. Cancelling authorization leaves the mailbox in history mode.

After that step, the ordinary live connector starts its existing Inbox sync and can send replies. Existing Inbox messages can arrive as live tickets and invoke enabled automation, AI and notification rules; review that Inbox before switching. Imported history remains historical and private. Live-mail sync and backfill are different from inert history import. Existing live connections keep their original scopes and polling behavior. Disconnect stops access without deleting imported conversations; undo the import separately in Move in.

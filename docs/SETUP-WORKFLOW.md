# First-run setup

The [one-command installer](INSTALLER.md) creates your local owner account and
first workspace. Continue in the app it opens, or open the private `RER_OPEN`
link it prints to go straight to **Inbox**. To start again later, run
`cd run-happytohelp && rer dev`.

## Do you need this page?

If you installed locally, you already have an owner account. Go to
[After setup](#after-setup) to see what you can do in the app.

## Hosted or scripted setup

For a scripted setup of a fresh checkout, create a
[private answers file](INSTALLER.md#private-setup-answers) with the company website, owner's identity and optional chat greeting. With the installer’s `rer` command available, run from the checkout:

```sh
rer setup --answers .seed/local-answers.json --non-interactive
rer dev
```

Setup uses your website or email domain for the workspace name, your email for
your name, and a default colour. For a `workers.dev` address the default name
is **My workspace**. You can choose these values in the answers file or change
them later. Running setup again preserves the existing owner.

For a [hosted installation](../OPERATIONS.md#deploy-to-your-cloudflare-account),
`rer deploy` creates the owner for `OWNER_EMAIL`, which must be a real address: the deploy
refuses `example.com`, `example.net` and `example.org` addresses, `owner@run-happytohelp.test`
and any address ending in `.test`, `.invalid`, `.localhost` or `.example`. If the checkout has no saved
owner name, pass `--owner-name "Your name"`. Sign in by email. To recover
an empty installation that still needs an owner, open `/setup` on your hosted
HappyToHelp address over HTTPS. Enter your email, password, website and private
setup token. After creating the owner, sign in with that password. Keep tokens and
passwords out of shell arguments, URLs, recordings and logs.
Once the owner is created or restored from a backup, the recovery form closes.

For hosted setup with email off, the [sign-in command](../OPERATIONS.md#sign-in-without-mail) prints the first-owner sign-in link on its own line. Pass it to the business harness as `tools[].sign_in` in `session.report` and keep it out of chat and files.

Pressing **Create workspace** is your explicit action, and it may send you one
welcome email at the address you gave. It goes through the same durable send path
as every other mail, so it is never sent twice, and a send whose outcome is
unknown is reported as unknown and never replayed. Local mail uses rer dev v2;
it is suppressed without storage or external sending. Setup succeeds whatever
happens to that email.

### Your website address

The website hosting the widget is separate from the HappyToHelp app origin.
Supply an exact HTTP(S) origin: scheme and hostname, with an explicit port when
needed, but no path, query, credentials or fragment. The widget is admitted on
the saved website origin and always on the HappyToHelp app's own origin. Configure
**Your website address** in **Settings → Chat widget → Settings** or **Code**. Keep the app address
in the installation snippet. Do not expose an operator token or the server
verification secret to customer code. See [the local widget walkthrough](INSTALLER.md#try-the-customer-widget-locally).

## Messages that go out by themselves

A new workspace posts an away message in chat, emails "Request received" and
"Request solved" once email is on, and asks for a rating in a solved chat. The
satisfaction survey is off. **Settings → Workspace → Notifications** shows each one
under **Automatic messages to customers** with one switch, which stays as set.

They start off in a new installation of a Business, whatever the company's rule
on messages to customers says and whatever the setup answers say. The AI assistant
then starts in draft: it answers no customer by itself until automatic
replies are chosen on the AI page. So nothing goes to the first customer by itself, and
each switch is the owner's to turn on. What an owner has already turned on or off himself
stays. An installation already at work when it is updated keeps what it has, apart from the
case below.

That holds from the first deploy. A Business can pair an installation only once it has an
address, but the deploy that your agent runs for the Business already carries the Business's
grant, so the workspace starts quiet: a customer who writes before the pairing gets no
automatic message either. A first deploy that somebody runs without that grant looks like one
without a Business. Its messages go off at the pairing, unless a customer has written by then.
Give it `"AUTOMATIC_MESSAGES": "off"` in the [setup answers](INSTALLER.md#private-setup-answers).

Without a Business they start off when the company asks before messages to customers:
HappyToHelp reads that from the rule set
under **Agents**. An installing agent that knows the rule sooner gives
`"AUTOMATIC_MESSAGES": "off"` in the [setup answers](INSTALLER.md#private-setup-answers).
This decides only how a workspace starts, within its first 30 days: a message
somebody already turned on or off stays that way.

When you choose to be asked first later, nothing goes off by itself. That is so when
you set **AI replies** to **Draft for my team**, and when your company's rule comes to a
workspace already at work. The AI page and **Notifications** then show which messages
still go to customers by themselves. **Turn all off** ends them in one step; tick the
ones to keep first. The question stays until you answer it, and comes back only when
such a choice is made again. Emails that a workflow you published sends are named
there too. You change those in the workflow.

A company that already asks before messages to customers when HappyToHelp is updated has
chosen before. It gets the same quiet as a new one, whether the rule comes from its
Business or was set under **Agents**. Within a minute the away message, the "Request
received" and "Request solved" emails, the rating request in chat and the survey go off,
once. **Notifications** says which ones, when and why. The words you wrote for an email
are kept. Turn each one on again with its switch: it stays on, and no later update turns
it off. One that the owner had turned on with its switch before stays on too, and so does
everything in a workspace without the rule. Setting **AI replies** to **Draft for my
team** is no such rule: after an update you are asked about it as above.

## After setup

The first check after a new install is one test conversation: signed out, open `/contact` on
the installation's own address, send a message with an email address, and confirm it appears
in **Inbox**.

To publish a help-center article, open **Inbox → Knowledge → Create Article**.

The workspace is already set up when you arrive. Every new workspace (the first
owner's, one created while signed in and one created by email-verified
registration; never a demo workspace) is provisioned in one step with:

- a starter assistant, "Support assistant", as the default visitor assistant. It
  answers visitors by itself from the help articles you publish and from what we
  read on your website, within the daily AI ceilings, once an AI provider key exists on the installation. With no key, no
  assistant is assigned to a new conversation, so it stays with your team and
  nothing fails or pretends to succeed. The AI page and Setup say a key is missing
  and which secret it needs. While AI replies are automatic, the places where the key
  and the support address are connected say that the assistant then answers customers
  by itself, with a link to the switch. Setup names the mode in force and why, for
  example a rule of your Business that asks first. The key is an installation secret:
  add it to `.dev.vars` locally, or as a Worker secret, as in [Install](INSTALLER.md#private-setup-answers)
  and the README's [AI replies](../README.md#set-up-ai-replies) section;
- a reply-by-email mailbox, when the installation holds `INBOUND_EMAIL_TOKEN`,
  on `in.` plus your website's host or on `INBOUND_EMAIL_DOMAIN`;
- the installation sender for mail, until your own sending domain is verified,
  and then your own address;
- a one-time read of your website that keeps up to eight of its pages as private
  knowledge your assistant can answer from, and may fill in your name and colour
  while you have not changed them. It runs once, it is best effort (a site that
  cannot be read leaves nothing and no error), and it publishes nothing: no article
  is written and none is public. Existing drafts from earlier reads are left as
  they are.

Sign-in opens the Inbox. In **Settings → Setup**, **Needs you** lists optional connections,
starting with adding the widget to your website, then connecting
an AI service and, with a hosted email provider, the DNS records for your sending
domain. **What we've set** lists the rest, each with a **Change** link. The system
runs its own checks while the page is open: observations of mail to you, sender
DNS, inbound receipt, model access, spend ceilings, saved widget origin and an
authenticated widget visit. A published help article is not one of them: the
assistant also answers from your own site, so the article step is hidden and never
counts. The page counts what is confirmed against what can be confirmed on this
installation ("N of M confirmed"). Defaults, presets and saved configuration do
not count; a step is confirmed only when it is observed.

Each item under **Needs you** has **Skip for now**, for something you do not want
to do yet, such as connecting an AI service. A skipped item moves to **Skipped**,
with **Undo**, and leaves the count: M shrinks by one, and the heading reads "All
set" once nothing is left under **Needs you**. A skipped item is never shown as
confirmed. The skip is kept by the server for the workspace (not in your browser),
so it lasts a reload and a new sign-in; only an owner or admin can make it, and it
contacts no provider and sends no mail. If you skip something and it is later
observed (the widget is seen on your site, a working key is added), it shows as
confirmed and counts. A key the provider rejects stays under **Needs you**, because
a problem is not hidden by a skip.

Mail to you is confirmed by using an emailed sign-in link, or by the provider's
reported outcome for the welcome email or the test you send from the Email page
(**Send me a test**). Provider acceptance is pending, and suppressed local mail
never confirms delivery. On a local trial, **Email to you** shows as unavailable
and is outside the confirmation count. GET inspection performs no provider work. The page's
own checks read metadata and DNS, never send mail and never request a generation. Only your
explicit action sends mail, to your own mailbox; uncertain work is never replayed
automatically. See [the activation module](../src/modules/management/activation/README.md)
for the shape of the snapshot and the freshness windows.

Ordinary workspace creation starts with the widget snippet. **Advanced** holds
server secrets and verification examples. Empty inbox actions offer widget
installation, a link to Setup and a separate demo; demo content is
explicit and never replaces customer data. See [Workspace workflows](WORKSPACE-WORKFLOWS.md).

## Local sign-in and private state

Only trusted local configuration enables rer dev v2 owner entry and mail.
Open `RER_OPEN` to enter as the real local owner. Visitor and teammate mail use
the development transport: it validates and suppresses messages, reports
`development`, and keeps no message store or viewer. Production does not expose
this local surface, and real mail failures remain failures. Native passwords and permissions remain
in force.

Stop dev before reset/export/import. Use [Operations](../OPERATIONS.md#local-data-and-backups)
for confirmed reset and private backups. Re-running setup preserves existing
owners and settings; it never rotates secrets or erases data.

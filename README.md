<p align="center">
  <a href="https://justevery.com/#vol-happytohelp">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.webp">
      <source media="(prefers-color-scheme: light)" srcset=".github/assets/banner-light.webp">
      <img src=".github/assets/banner-light.webp" width="100%" alt="HappyToHelp: Customer Support, Solved. 100% free, open source alternative to Zendesk, Intercom, Help Scout and Freshdesk.">
    </picture>
  </a>
</p>

<p align="center"><a href="https://justevery.com">Part of Just Every</a> · <a href="LICENSE">MIT licensed</a></p>

<p align="center">
  <a href="https://justevery.com/#vol-happytohelp"><img src=".github/assets/media/preview.gif" width="800" alt="HappyToHelp: the agent reviews Codex's suggested reply, presses Send, and the customer replies that it worked"></a>
</p>
<p align="center"><a href="https://justevery.com/#vol-happytohelp"><b>Watch the full demo</b></a> · 56 seconds</p>

<p align="center">
  <img src=".github/assets/media/flow.webp" width="800" alt="Three steps: the task sent to Theo's MacBook, Resolve completed with the fix, and the customer's widget showing the reply and her thanks">
</p>

<p align="center">
  <img src=".github/assets/media/screen-1.webp" width="800" alt="HappyToHelp inbox: Codex's internal note on the fix, the reply sent to Olivia Bennett, and her answer It worked! Thank you so much, with the local agent panel beside it"><br>
  <sub>Your agent's fix, your reply and the customer's thanks, in one conversation.</sub>
</p>

<p align="center">
  <img src=".github/assets/media/screen-2.webp" width="800" alt="HappyToHelp's Move in page: a Zendesk export uploaded and ready for review, with Approve and import"><br>
  <sub>Move in from Zendesk: imports keep source details and never message your customers.</sub>
</p>

# HappyToHelp

Staying with Zendesk or Freshdesk? Start with [Keep your help desk](docs/keep-your-desk.md): your team
goes on working there, and your agent can leave drafts as private notes. With a key that you make yourself,
you choose what starts it:

- **Ask your agent to look** whenever you want. For a first try with Freshdesk,
  [draft one reply in chat without leaving a note](docs/keep-your-desk.md#try-one-freshdesk-reply-in-chat).
- **Or let your computer start it when a customer writes.** This is optional and off until you
  [turn the timer on](docs/keep-your-desk.md#start-your-agent-only-when-a-customer-waits). One start can leave several
  notes, also on older tickets, or none. Each start uses some of your Claude or Codex plan. While the computer sleeps, nothing starts.

Either way, an agent with a **Look and work** key leaves private notes only: a person on your team sends every answer.

With Freshdesk, HappyToHelp can run on your own computer for this, without a Cloudflare plan. Customer data still leaves
that computer: see [what leaves it, what stays and who could do what](docs/keep-your-desk.md#on-your-own-computer-without-a-cloudflare-plan).

HappyToHelp is an open-source support workspace with a customer chat widget,
shared inbox, AI-assisted replies, help centers, customer context and optional
work delegated to your own Codex or Claude. It works with human replies without
an AI provider. The editable React application runs on Cloudflare Workers with
Hono, D1, R2, Queues and Durable Objects.

## Releases and upgrades

For a new deployment, get the source from the [latest published release](https://github.com/just-every/run-happytohelp/releases/latest).
Use the published release notes and the tagged checkout’s `RELEASE.json` for version-specific install and upgrade steps.
For an existing installation, follow [Updates and recovery](docs/INDEPENDENT-RELEASE.md),
keep your backups and apply the migrations listed in the tagged release’s
`RELEASE.json` in filename order before its Worker serves traffic. The [changelog](CHANGELOG.md) also records changes awaiting publication.
[GitHub Releases](https://github.com/just-every/run-happytohelp/releases) lists the versions available to install.
The quick-start commands below resolve GitHub’s latest published release and check out its exact tag.

Known limits:

- Accessibility is on a confirmed owner **HOLD**; no WCAG conformance is claimed.
- `rer export` archives cover D1, R2 and **Durable Object** storage (with a
  digest); full Base-data equivalence is not yet established.
- Hosted operating costs are **unmeasured**; timed activation and paid-provider
  execution are not qualified.
- Imports and connections are qualified with **synthetic fixtures** only, without
  real vendor exports or live Slack.
- One new hosted installation has been made from these pages by an agent new to
  HappyToHelp, with email off: 0.4.119 on 22 December 2026, live in about seven
  minutes, with a test question asked and answered in the chat. Hosted email was
  not part of it. No compliance or FedRAMP qualification is claimed.
- The hosted service at **app.happytohelp.com** is separate legacy production and
  is not part of this release.

## Run it on your computer

The [install and run guide](docs/INSTALLER.md) covers
installation, local sign-in and stopping the app, step by step.
The [Run HappyToHelp page](https://happytohelp.com/run) has the quick-start command.

Start the latest published HappyToHelp release with this command. Git is
required. The installer brings Node.js and pnpm.

```sh
(repo=https://github.com/just-every/run-happytohelp; tag=$(curl -fsS -o /dev/null -w '%{redirect_url}\n' "$repo/releases/latest" | sed -nE 's|^.*/releases/tag/(v[0-9]+\.[0-9]+\.[0-9]+)$|\1|p'); test -n "$tag" || { echo 'No published HappyToHelp release found with a vX.Y.Z tag.' >&2; exit 1; }; checkout=$(mktemp -d ./.happytohelp-release.XXXXXX) && trap 'rm -rf "$checkout"' EXIT && git -C "$checkout" init -q && git -C "$checkout" remote add origin "$repo" && git -C "$checkout" fetch -q --depth 1 --no-tags origin "refs/tags/${tag}:refs/tags/${tag}" && mkdir run-happytohelp && mv "$checkout/.git" run-happytohelp/.git && git -C run-happytohelp checkout -q --detach "refs/tags/$tag^{commit}") && cd run-happytohelp && curl -fsSL https://runeditrun.com/install.sh | sh -s -- dev
```

The command clones the latest published tag into `run-happytohelp`. Rer installs
dependencies, sets up a local owner and starts the app.
To start it again later, run `cd run-happytohelp && rer dev`. If your shell
can’t find `rer`, use `~/.local/bin/rer dev` from the checkout. Run
`~/.local/bin/rer cli path` for help adding it to your PATH.

A first local start usually takes about a minute. On a busy computer it can take
longer: `rer dev` prints progress every 20 seconds, with the limit to allow.

If you already have **Node.js 22 or later** (with npm) and Git, the alternative is:

```sh
(repo=https://github.com/just-every/run-happytohelp; tag=$(curl -fsS -o /dev/null -w '%{redirect_url}\n' "$repo/releases/latest" | sed -nE 's|^.*/releases/tag/(v[0-9]+\.[0-9]+\.[0-9]+)$|\1|p'); test -n "$tag" || { echo 'No published HappyToHelp release found with a vX.Y.Z tag.' >&2; exit 1; }; checkout=$(mktemp -d ./.happytohelp-release.XXXXXX) && trap 'rm -rf "$checkout"' EXIT && git -C "$checkout" init -q && git -C "$checkout" remote add origin "$repo" && git -C "$checkout" fetch -q --depth 1 --no-tags origin "refs/tags/${tag}:refs/tags/${tag}" && mkdir run-happytohelp && mv "$checkout/.git" run-happytohelp/.git && git -C run-happytohelp checkout -q --detach "refs/tags/$tag^{commit}") && cd run-happytohelp && npx -y @runeditrun/rer dev
```

To prepare a checkout without starting it, use the [private setup answers](docs/INSTALLER.md#private-setup-answers).

A first launch can download the checkout’s headless Chromium for the owner-entry
check. Dev uses its local address for the chat widget and generates a private owner password. Continue in
the app, or open the private `RER_OPEN` link to reach **Inbox** as the owner. Plain
`rer dev` prints that link after `RER_READY` and keeps a copy, owner-readable only,
in `.rer/local/open-url`; do not start dev with `--as owner`, which stops with
"entry exchange not observed" and announces no link.
No private answers, email service or AI account are needed. Use `rer dev --stop`
from the checkout to stop the managed app.

**Browser verification:** `rer verify` downloads the Chromium and headless shell
pinned by the checkout's Playwright into your user cache when first needed.
See [Verify, reset and move data](docs/INSTALLER.md#verify-reset-and-move-data)
for running browser checks directly.

Already running 0.3? Keep your checkout and data, and follow
[Upgrading from 0.3.x](OPERATIONS.md#upgrading-from-03x) instead.
See [Install](docs/INSTALLER.md#private-setup-answers) for scripted setup and
[Local command reference](RUN-LOCALLY.md) for ports, preview and idle shutdown.

To try the customer flow, [install the widget on a local page](docs/INSTALLER.md#try-the-customer-widget-locally),
send a visitor message and reply from **Inbox**. Set that page's exact origin in
**Settings → Chat widget → Settings**; the app's own origin remains allowed. A visitor's
entered email can receive operator replies even when their identity is labelled
**Unverified**. On your own computer, the mail HappyToHelp would send to visitors and
teammates is suppressed, without storage or external sending. Nothing else is held back.
In a [help desk you connect](docs/keep-your-desk.md#on-your-own-computer-without-a-cloudflare-plan)
the tickets and your agent's notes are real, and an answer your team sends there reaches
the customer. With a hosted sender,
**Email sent to provider · delivery not confirmed** on a reply means acceptance, not confirmed inbox delivery.

## Choose how to run it

**On your own computer,** HappyToHelp answers only that computer, so the widget on your
website cannot reach it. Use it to try HappyToHelp out, or to
[keep Freshdesk with your own agent](docs/keep-your-desk.md#on-your-own-computer-without-a-cloudflare-plan).
The second works with real customer data, and we have not yet tried it with a real
Freshdesk. **An online installation** in your own Cloudflare account lets the widget on your
website reach the workspace, and runs while your computer is off.
[Personal data](docs/PRIVACY.md) says for both what is stored and what is sent.
Both use the same rer commands. An independently managed project may select its
own operating contract; this seed's CLI is not a platform admission requirement.

## Deploy to your own Cloudflare account

> **Before step one, if you want mail in:** receiving customer replies needs a
> domain you own with Cloudflare Email Routing (or SendGrid Inbound Parse) pointed
> at the Worker. A `workers.dev` address alone cannot receive mail, so replies
> there carry no reply address and customers answer through the chat link
> instead. Choose the domain, and an email sender verified for it, before you
> deploy. Without them the installation still sends and the widget still works.

For a **new** installation, select the latest published release after installing
`rer` as shown above. These commands work from the folder where you ran the local
quick start, or from inside its checkout: they create a separate
`run-happytohelp-release` folder, leaving the local copy available. Run them
once in a folder without an existing `run-happytohelp-release` directory.
Git and curl are needed, as for the quick start. Stop your local copy before
building or deploying. For an existing hosted installation, use
[Updates and recovery](docs/INDEPENDENT-RELEASE.md) instead.

```sh
(repo=https://github.com/just-every/run-happytohelp; tag=$(curl -fsS -o /dev/null -w '%{redirect_url}\n' "$repo/releases/latest" | sed -nE 's|^.*/releases/tag/(v[0-9]+\.[0-9]+\.[0-9]+)$|\1|p'); test -n "$tag" || { echo 'No published HappyToHelp release found with a vX.Y.Z tag.' >&2; exit 1; }; checkout=$(mktemp -d ./.happytohelp-release.XXXXXX) && trap 'rm -rf "$checkout"' EXIT && git -C "$checkout" init -q && git -C "$checkout" remote add origin "$repo" && git -C "$checkout" fetch -q --depth 1 --no-tags origin "refs/tags/${tag}:refs/tags/${tag}" && mkdir run-happytohelp-release && mv "$checkout/.git" run-happytohelp-release/.git && git -C run-happytohelp-release checkout -q --detach "refs/tags/$tag^{commit}") && cd run-happytohelp-release
```

The release tag comes from GitHub's latest **published** release, rather than the
newest tag or the installer's later main. Keep running the following commands
inside `run-happytohelp-release`.

Start with a local build and validation:

```sh
rer deploy --dry-run
```

This needs no provider credentials, makes no Cloudflare requests, sends no mail
and changes nothing remotely. It validates the deployment declaration and builds
the application locally. The completion report lists any inputs needed for a
real deploy; remote resources, credential validity, target secrets and remote
readiness remain unchecked.

To inspect an **existing** Worker separately, use the
[read-only provider preflight](docs/INSTALLER.md#read-only-provider-preflight):
set `CLOUDFLARE_API_TOKEN` privately in the process environment with only
**Account → Workers Scripts → Read** on the intended account, review the account
ID and Worker name, then explicitly consent:

```sh
pnpm run preflight:provider --account-id YOUR_ACCOUNT_ID --worker YOUR_EXISTING_WORKER --consent-read-only
```

It reads only the account's Workers subdomain, Worker settings and secret NAMES
(three GETs), sends no mail and changes no resources. It refuses missing consent
or a missing token. The installer guide explains private token entry, the summary
and failures. It is independent of the credential-free dry run. **Live qualification
is UNMET-EXTERNAL:** it needs the owner's scoped token and consent and has not
been done. This inspection does not prove remote provisioning or readiness.

_Preflight guidance: Run Edit Run fleet, 17 November 2026._

For a real deployment, read
[deployment prerequisites](OPERATIONS.md#deploy-to-your-cloudflare-account).
When rer says **See the deploy-kit owner-account instructions**, it means
[What you need first](OPERATIONS.md#what-you-need-first): how to make the
Cloudflare API token and find the account ID. Configure the real declaration
and private account credentials, then:

```sh
rer deploy --environment production
```

To start **without email**, put `MAIL_PROVIDER=none` and your own `OWNER_EMAIL` in
that file and add `--owner-name "Your name"`. Chat, help articles and replies in the
chat work; you sign in with a [one-time link](OPERATIONS.md#sign-in-without-mail) and
then set a password. Nothing is mailed, so look in **Inbox** for new questions. See
[Deploy with outbound email off](OPERATIONS.md#deploy-with-outbound-email-off).

If a first deploy ends with **failed at health** although your address opens, run the
same command again: it finishes what is left and keeps everything already made.

For a new installation with outbound email, also supply real `EMAIL_PROVIDER`,
`EMAIL_FROM`, `EMAIL_API_KEY` and `OWNER_EMAIL` inputs in an owned 0600 `--env-file`;
the owner email must receive sign-in mail. Existing installations retain held
secrets. The seven optional mailbox settings can stay unset.
In rer’s deploy summary, `MAIL_PROVIDER` and `MAIL_FROM` correspond to HappyToHelp’s `EMAIL_PROVIDER` and `EMAIL_FROM` ([deployment configuration](OPERATIONS.md)).

```sh
rer deploy --environment production --owner-name "Your name" --env-file ~/happytohelp-production.env
```

Deployment
provisions declared resources, applies migrations, publishes and checks health
through Base deploy-kit. After a healthy deploy, `rer deploy` claims the owner named
by `OWNER_EMAIL` (a real setup owner, or the value you supply privately) with a one-time
token it then removes. Open your Worker's address and sign in by email as that
owner to reach **Inbox**. On the first deploy, pass the owner's display name with
`--owner-name` if the checkout has no saved owner name. A Workers
hostname does not name your business: a `workers.dev` website defaults to
**My workspace** regardless of owner email. An explicitly chosen native workspace
name takes precedence; you can change it in **Settings → Workspace**.
The hosted deploy needs a real `OWNER_EMAIL`: the owner claims the installation with
that address. A reserved one has no mailbox, so nobody could sign in with it: the
local placeholder `owner@run-happytohelp.test`, any `example.com`, `example.net` or
`example.org` address (the `you@example.com` in this guide's setup commands is a
placeholder to replace), and any address ending in `.test`, `.invalid`, `.localhost`
or `.example`.
For a real deployment, supply `OWNER_EMAIL` privately in your environment or an
owned 0600 `--env-file`. The local dry run can list missing production inputs
without requiring them.
`rer signin --environment production` prints a one-time link for the first owner; see
[Sign in without mail](OPERATIONS.md#sign-in-without-mail). On a local checkout the
owner opens the private `RER_OPEN` link. If mail fails, follow the working mail recovery in
[operations](OPERATIONS.md#claim-your-new-installation).
`rer deploy --environment NAME --remove --yes`
removes that environment's created Worker, D1, R2 and queues in one pass,
including uploaded attachments in its R2 bucket, and reads back that each is gone.
Export anything you need before removal.

## What you need and what it costs

HappyToHelp is MIT licensed with no seats or subscription fees. Your Cloudflare,
email and optional AI providers bill your own accounts. On your own computer HappyToHelp
needs no Cloudflare plan. For an online installation, use Cloudflare's **Workers Paid**
plan: from US$5 a month for the whole account, as
[its price page](https://developers.cloudflare.com/workers/platform/pricing/) said on
24 December 2026. HappyToHelp is made for it and untried on the free plan, which ends a
request after 10 milliseconds of processor time. Agent calls, moving in, a kept help
desk and an owner's yes from Today in a Business can need more. Enable R2 and the account
capabilities required by the declaration before deployment. An email sender must
be verified. Local development needs no external mail or AI credential.

Configure optional model keys, the Apify crawler (for website sources larger than
the built-in reader's 40 pages; see [Website knowledge](docs/website-knowledge.md)),
Qdrant search, GitHub and email only when you need them. See [Optional features and their settings](OPERATIONS.md#optional-features-and-their-settings)
and [Measure local usage and costs](OPERATIONS.md#measure-local-usage-and-costs).
The optional [local agent](local-agent/README.md) runs on the computer doing the
support work and has its own runtime prerequisites. To have your own agent read
what waits and leave replies for you to send, see
[Let your own agent in with a key](docs/AGENT-DOOR.md#let-your-own-agent-in-with-a-key). That works
with a Zendesk or Freshdesk you keep, too: see
[Keep your help desk](docs/keep-your-desk.md#with-your-own-key-without-a-business). An agent that does not speak
MCP takes the older way:
[Let your own agent draft replies](docs/connected-applications.md#let-your-own-agent-draft-replies).

## After you install

Your workspace is already set up when you first sign in. It has a starter
assistant for visitors, a reply-by-email mailbox when the installation holds an
`INBOUND_EMAIL_TOKEN`, and mail that leaves from the installation's own sender
until your sending domain is verified. The inbound token authenticates incoming
mail; configure your email provider's domain routing and webhook before replies
can arrive. Creating the workspace may send you one welcome email. Use **Setup**,
the first entry in **Settings** (its row there counts what still needs you; an empty inbox links to it): **Needs you** lists what cannot be done for you (the widget on your website, an AI key and, with a hosted
email provider, your sending domain's DNS records), and **What we've set** lists
the rest. Anything under **Needs you** can be skipped for now and picked up later
from **Skipped**. The system runs its own checks while Setup is open, and what it
confirms is counted ("N of M confirmed", without what you skipped): mail to you,
sender DNS, inbound mail, model access, spend ceilings, widget origin and an
authenticated widget visit. Saved settings alone do not complete them. Add the widget through **Settings →
Chat widget**, set its exact [website origin](docs/SETUP-WORKFLOW.md#your-website-address),
publish useful articles and invite teammates through **Settings → Team**. Fresh installs ask widget visitors
for an email before sending a message. To turn this off, open **Settings → Chat widget
→ Settings → Required contact details** and disable **Require email**. An explicitly
saved choice is retained. When an address is collected, operator replies can then use it on a hosted
installation with email sending configured.

**If a Run Edit Run Business is linked,** decide whether it may enter before you connect a mailbox or a help desk. As
installed, what it signs lets agents read your tickets. `pnpm run business-access ask` changes that: then nothing it signs
opens HappyToHelp or loosens your rules. While it can still use your Cloudflare account, Run Edit Run can read what is
stored there, and undo this choice. See
[Let your Business ask, and not enter](docs/AGENT-DOOR.md#let-your-business-ask-and-not-enter).

Away messages, received and solved emails and the rating request go to customers by
themselves. In a new installation paired to a Business, or where your company asks before
messages to customers, they start off until the owner turns them on. See and switch
each one under **Settings → Workspace → Notifications**
([how they start](docs/SETUP-WORKFLOW.md#messages-that-go-out-by-themselves)).

The first check after a new install is one test conversation: signed out, open
`/contact` on the installation's own address, send a message with an email address,
and confirm that conversation appears in **Inbox**. `/contact` answers "Contact
support unavailable" until the installation has its owner.

## Set up AI replies

Your starter assistant answers visitors by itself, from the help articles you
publish and from what we read on your website, and within your daily limits, as soon as the installation has a key from
an AI provider. Until then, new conversations stay with your team and the AI page
and Setup say a key is missing.

1. **Get an API key** from OpenAI, Anthropic, Google, DeepSeek, xAI or
   OpenRouter. The provider bills you for what you use.
2. **Add the key to your installation** under the name for that provider:
   `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY` (or
   `GEMINI_API_KEY`), `DEEPSEEK_API_KEY`, `XAI_API_KEY` or
   `OPENROUTER_API_KEY`. The setup answers can store one at install time (see
   [Install](docs/INSTALLER.md#private-setup-answers)).
   - **On Cloudflare:** in the Cloudflare dashboard, open your Worker, go to
     **Settings → Variables and Secrets** and add the key as a secret. You can
     also set it in your terminal before you run `rer deploy --environment production` (see
     [Optional features and their settings](OPERATIONS.md#optional-features-and-their-settings)).
   - **On your own computer:** add a line such as `OPENAI_API_KEY=your-key` to
     a file named `.dev.vars` in the `run-happytohelp` folder, then restart the app.
3. **Setup notices the key.** While the starter assistant is untouched it uses a
   model of whichever provider's key is installed. Setup confirms the connection
   when the model returns a short test reply with the assistant’s tools attached. To use a different assistant, open **Settings → AI**, add one
   (or choose **Customize** on an existing one), enter the **Model** it uses and
   keep it **Enabled**. Then, under **Responder defaults**, choose which assistant
   answers visitors, and with **AI replies** whether its replies are sent
   automatically, kept as drafts for your team to send, or turned off.
   If your Business asks before anything goes to a customer, AI replies are drafts
   while that rule stands, and the page says so. When you lift the rule, new messages
   are answered automatically again. Your own later choice here counts too: see
   [When the Business asks before customer messages](docs/AGENT-DOOR.md#when-the-business-asks-before-customer-messages).
   In draft, a reply your local computer agent prepares waits in its report for
   you to use and send, and a visitor who writes while your team is away gets
   your away message, as if no assistant were assigned. Such a visitor's
   conversation also appears in **Open** and **Unassigned**.

Keep key values out of chat messages and the browser. To cap what visitors can
spend, see [Limits and AI ceilings](docs/PUBLIC-LIMITS.md).

## Try a demo inbox

When your workspace has no conversations yet, the inbox greets you with one
next action and a quiet **Try a demo inbox** link under it. The link creates a
separate, clearly labelled workspace called **Demo inbox · Northstar Outfitters**,
with:

- fictional customer conversations
- a drafting assistant you can edit
- three published FAQ articles

Creating the demo makes no AI, email or other provider calls. To see AI drafting,
open a demo conversation and press **Generate**. HappyToHelp then drafts
suggested replies for you to review, using your AI provider. The demo's
assistant uses OpenAI's `gpt-5.6-luna` model, so this needs `OPENAI_API_KEY`
unless you change the assistant's model (see
[Set up AI replies](#set-up-ai-replies)). Generate never sends a reply to a
customer.

When you are done, delete the demo workspace from its settings.

## Support history, feedback, Reports and connections

Staying with Zendesk or Freshdesk? [Keep your help desk](docs/keep-your-desk.md): your
agent answers the open tickets there through HappyToHelp, and nothing is moved.

Owner/admin **Move in** reviews five kinds: conversations, contacts, tags, saved
replies and articles. Inspect per-kind plans, rejections, omissions, conflicts and
publication changes; approve, resume a stopped batch, follow report links, repeat
or undo through the same current role checks. An import is finished when its own row
under **Your imports** reads `<file> — Complete` (a space, an em dash and a space between
them); while it runs the row reads `<file> — Importing`. Original source IDs, timestamps and
private notes remain attributed; published articles stay published and drafts stay
drafts. Apply and undo are inert: no mail, widget messages, model work, assignment
or connection notifications. [The moving-in guide](docs/moving-in.md) explains
formats, source custody and conflict-safe undo. Validation is **documented-format,
synthetic-only; realExport: not-supplied**. The 9 October owner ruling requires exact business-state equality on repeat and
undo. Platform counters/sequences, audit and import journals are excluded; business
notes, source links, identities and native contact content remain checked.

A resolved widget conversation asks **Did this answer your question?** with thumbs
up/down and an optional comment up to 1,000 characters. Only its owning visitor
session can rate its current closed cycle; widget action limits apply and changes
retain history. Native records
store AI, assisted, human or unknown provenance. A visitor message reopens the
conversation; another resolution gets its own record. Reports uses the workspace
timezone and 7/30/90-day or custom calendar ranges for volume, median/p90 first
response and resolution times, AI resolution and satisfaction counts/rates, daily
series and latest comments with conversation links. Conversation and summary CSV
exports guard formula-leading cells. Imports are excluded and Reports calls no
model. [The Reports guide](docs/reports.md) and
[workspace workflows](docs/WORKSPACE-WORKFLOWS.md) explain the denominators.

Settings offers seven explicit token scopes, optional expiry, one-time secret
display, hashed storage, revoke, last use and audit. [The API guide](docs/api.md)
contains thirteen Bearer-only operations. Webhooks support four signed events,
explicit test sends and safe attempt logs; public HTTPS destinations are checked
against SSRF. Slack has incoming-webhook and bot-plus-channel modes. Both have
recorded-response checks only; **live Slack: not-supplied**. Deliveries use ordinary platform HTTPS fetch with manual redirects. Every 3xx fails without following its Location. Requests are limited to 1 MiB, responses (including streams) to 64 KiB, and the entire request/response to 10 seconds. Public HTTPS destination syntax and literal IP validation remain enforced; this edition does not claim DNS pinning. Base HTTP 500 remains uncertain without automatic replay; 429 retains four bounded attempts with the same logical identity and exact body.

Installed owners land in the Inbox. Setup in Settings shows optional connections and
their observed status. New workspaces created from the dashboard lead with the widget
snippet, with secrets and verification controls under **Advanced**. Empty
inboxes offer widget installation, a link to Setup and a demo. Workspace
headers follow the selected workspace; visitors intentionally see the operator's
display name. Local development suppresses HappyToHelp's own email without storing it.



## Export conversations

In **Reports**, choose **Export workspace conversations (JSON)**. The `transcripts.json`
download covers all dates and imports. The owner's export includes every workspace
conversation (`all_workspace_conversations`). A role with a ticket selection gets
only permitted conversations (`permitted_conversations`). Each includes messages,
private notes and attachment metadata. Save the files separately from the
conversation page or use the portable backup. Exports ask for recent
confirmation: accounts without a second factor can choose **Email me a sign-in link**,
press **Sign in** from their mailbox in the same browser, then return and press
**Continue**. This also works for older email-claimed owners whose generated
password was never known. After mailbox confirmation, **Profile → Security** lets
you set a new password without the old one. Enrolled second factors remain required.
Reports and its analytics CSVs exclude empty widget conversations.

## Contributor setup

For source work, install Node **22.20.0** and pnpm **10.12.4** in your
development environment. From the repository checkout root, install the locked
dependencies and run the repository scripts:

```sh
pnpm install --frozen-lockfile
pnpm run describe --json
pnpm run check --profile first-party
```

## Verify

```sh
rer verify
```

The complete target checks the contract, real build, typecheck, native runtime,
command journey, current workflows and selected Base copies. For a change, run
its touched tests plus `pnpm run typecheck`; CI is the full wall. Browser suites
and full verification run on the designated remote runner. Provider fixtures
prove local protocol behavior; hosted acceptance and paid-provider execution
require separate evidence. Preserve [the current holds](HANDOVER.md#acceptance-boundaries).

### Local size check

From the contributor checkout after `pnpm run build`, run
`pnpm run rer size --write-statements .local-evidence/size/statements`.
The seed-owned [declaration](size-check.json) uses disposable local D1 installs of
the built application, native owner and widget sessions, and the declared minute
schedule. It checks inbox/list/search, conversation and transcript reads, message
admission, sockets, reports, knowledge, outbound tickets and the AI draft route.
`pnpm run check --profile first-party` validates the declaration.

The large fixture carries 162,000 contacts, 161,893 conversations, 27,000 messages
and outbox rows, 2,835 media rows and 3,034 pending workflow events. The small
fixture carries roughly one hundredth; both retain 644 published documents and
373 reply blocks with the historical source-occurrence skew. These are synthetic
counts from the 11 November K24/K26/M2 observations, refreshed against migrations
through 332. Document text lengths and attachment byte-size distributions remain
missing; generated text and 2,048-byte media metadata are placeholders.
The fixture moves the bootstrapped owner's native session to its synthetic workspace.

The default 90 FROM-item/expression-depth margin and 10% + 200 rows growth check
remain. Reports have initial engineering ceilings of 1M/1.5M rows and explicitly
allow cohort growth because they aggregate a selected 90-day window. Those are
budgets, not measured provider limits. Existing flows retain the historical
working ceilings; added routes have initial engineering budgets. No credentials or real conversations are used. The published 0.2.112 command let
consumer work enter the meter, and report statements exceeded the 90-item margin.
With the previously qualified rer 0.2.117, all 17 unchanged control flows pass
(inbox reads 2,359 to 2,403 rows); the copied-build full-table-query fault is
refused solely for ceiling and growth. Queues are held. Scheduled knowledge refresh and legacy importer
fixtures target admission/wakes; consumer completion is not qualified. The two legacy run rows are discovery fixtures without R2
package custody. The no-key draft flow expects 409 and does not qualify generation.

Verify runs size once nightly and on query/migration changes, using its shared
build. External **statement-only** handoff: download
`size-statements-<full-commit>-rer-<installed-version>-<run-id>-<attempt>`;
`identity.txt` identifies the exact checkout and package, and
`statements/{small,large}.json` are the stable inputs for separately credentialed
real-D1 statement checks. Do not transfer application data.

To prove rejection, run `node tests/size-check/proof.mjs` after building. It requires
all original flows to pass, then adds an unbounded conversation read only to a
disposable built Worker copy and requires the same public `rer size` command to
fail the inbox growth and ceiling checks. Application source stays clean.

## Where to go next

Development lives in [just-every/run-happytohelp](https://github.com/just-every/run-happytohelp); the private repository is retained for research and evidence only.

- [Install](docs/INSTALLER.md): private answers and the rer journey.
- [First-run setup](docs/SETUP-WORKFLOW.md): one-screen first run and the Setup page.
- [Operations](OPERATIONS.md): configuration, data movement, deployment and recovery.
- [Updates and recovery](docs/INDEPENDENT-RELEASE.md): owner customizations and backups.
- [Product contract](CONTRACT.md) and [acceptance](ACCEPTANCE.md): requirements and proof.
- [Authoring](docs/AUTHORING.md): source selection and exact Base copies.

## License

[MIT](LICENSE). Third-party asset notices remain under [docs/licenses](docs/licenses).

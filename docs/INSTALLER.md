# Install HappyToHelp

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

The first launch downloads Playwright’s headless Chromium if it is missing from
your browser cache. Rer uses it to check that the owner can enter the app. Dev
uses its local address for the chat widget and generates a private owner password.
Continue in the app, or open the private `RER_OPEN` link to enter as the owner.
The owner arrives in the Inbox. The optional connection checks are under **Settings → Setup**.
No private answers, email service or AI account are needed. Use `rer dev --stop`
from the checkout to stop the managed app.

## Importing the repository as a project

For a new project, use an account with a verified email address. The importer
assigns it privately to the first owner. Enter a nonblank public display name and the website
where the widget will run. Choose mail off and AI later to start without a
provider. For direct mail, enter the sender and provider key in private fields.
The mailbox issuer supplies conversation ingress separately.

Leave generated values blank when saving again. Do not enter a local password
in project answers. A new email setting cannot replace an existing owner.
The private answers below are for the native installer.

## Expert / contributor alternatives

If you already have **Node.js 22 or later** (with npm) and Git, check with
`node --version`, then start the same app with:

```sh
(repo=https://github.com/just-every/run-happytohelp; tag=$(curl -fsS -o /dev/null -w '%{redirect_url}\n' "$repo/releases/latest" | sed -nE 's|^.*/releases/tag/(v[0-9]+\.[0-9]+\.[0-9]+)$|\1|p'); test -n "$tag" || { echo 'No published HappyToHelp release found with a vX.Y.Z tag.' >&2; exit 1; }; checkout=$(mktemp -d ./.happytohelp-release.XXXXXX) && trap 'rm -rf "$checkout"' EXIT && git -C "$checkout" init -q && git -C "$checkout" remote add origin "$repo" && git -C "$checkout" fetch -q --depth 1 --no-tags origin "refs/tags/${tag}:refs/tags/${tag}" && mkdir run-happytohelp && mv "$checkout/.git" run-happytohelp/.git && git -C run-happytohelp checkout -q --detach "refs/tags/$tag^{commit}") && cd run-happytohelp && npx -y @runeditrun/rer dev
```

To prepare a checkout without starting it, use [private setup answers](#private-setup-answers).

### Contributor checkout

For source work, install Node **22.20.0** and pnpm **10.12.4** in your
development environment. From the repository checkout root, install the locked
dependencies and run the repository scripts:

```sh
pnpm install --frozen-lockfile
pnpm run describe --json
pnpm run check --profile first-party
```

This installs frozen dependencies without creating an owner or starting the app.

## Private setup answers

For scripted setup of a fresh checkout, create `.seed` with mode 0700 and
`.seed/local-answers.json` with mode 0600 using
your editor. Keep the file inside the checkout. The company agent can supply the owner's
identity, the company profile and the first text customers will see in chat. For example,

```json
{
  "WIDGET_ORIGIN": "https://harbor.example",
  "OWNER_EMAIL": "mira@harbor.example",
  "OWNER_NAME": "Mira Vale",
  "WORKSPACE_NAME": "Harbor Lantern Repairs",
  "PRIMARY_COLOR": "#285c68",
  "WELCOME_MESSAGE": "Tell us which lantern needs a repair."
}
```

Use the installation owner's email. If you also give `--owner-email`, both addresses must match.
A fresh local setup generates a private native password. The agent can finish without asking for it.
Choose the installation’s own loopback address with no AI provider to use the local chat trial. A visitor can send a message at `/contact` before the owner signs in.
The following answers are optional.

| Answer | Left out |
| --- | --- |
| `WORKSPACE_NAME` | named from the website or company email domain, otherwise `My workspace`; change it in **Settings → Workspace** |
| `PRIMARY_COLOR` | a colour is chosen for you; change it in Widget settings |
| `OWNER_NAME` | taken from the first part of the owner email |
| `WELCOME_MESSAGE` | the default chat greeting is used |
| `AUTOMATIC_MESSAGES` | `on`: away messages, received and solved emails, the rating request and, with an AI key, the assistant's answers go out by themselves. `off` starts with none of them. A new installation paired to a Business turns them off when it is paired, so give `off` where the first deploy comes before the pairing |
| `OWNER_PASSWORD` | a private local password is generated. An owner who supplies their own password can still use it |
| `AI_PROVIDER` | `later`: no AI key is stored and no provider is contacted |

If the company's rule is to ask before messages to customers, the installing agent gives `"AUTOMATIC_MESSAGES": "off"` and
tells the owner that none of these goes to a customer until they turn it on under **Settings → Workspace → Notifications**,
**Automatic messages to customers**, one switch each, and that the AI assistant writes only drafts until they choose
automatic replies on the AI page.

Setup writes a given `WORKSPACE_NAME` and `PRIMARY_COLOR` to `src/branding.json`. A hosted deploy builds from that
file, so its first owner claim names the workspace from them; a workspace already claimed keeps its name. rer setup
commits the file on your company branch (never on an upstream branch or a tag), and the next setup offers it as its
answers.

Add a `company` object to the same file to fill the help center and mailbox.
For example, a bicycle workshop can supply
the following public information alongside its private setup answers.

```json
{
  "company": {
    "name": "Maple Bicycle Repair",
    "about": "We repair commuter bikes by appointment.",
    "website": "https://maple.example.com",
    "email": "repairs@maple.example.com",
    "hours": { "mon": ["09:00-12:00", "13:00-17:00"], "sun": "closed" },
    "timeZone": "America/Toronto",
    "offers": [{ "name": "Brake adjustment", "description": "We check pad alignment and cable tension." }]
  }
}
```

Open `/help` for the public help center or `/contact` to reach the team. The
original workspace gets its greeting, contact details and opening hours.
An untouched article library gets published guides from the supplied offers.
Owners can edit those guides under **Articles**, the greeting under **Appearance**,
and the public details under **Settings → Workspace → General → Help Center**.
**Settings → Email** shows the public support email alongside the delivery settings.
Repeat setup preserves edited or cleared contact details and retired articles.
Existing owner claims from earlier releases keep their current help center and
settings when upgraded.
The people list does not create accounts or invitations. Mail routing and
sender verification use the normal email setup.

To store an AI key now, set `AI_PROVIDER` to `openai`, `anthropic`, `google`,
`deepseek`, `xai` or `openrouter` and add one key answer for that provider:
`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY`, `DEEPSEEK_API_KEY`,
`XAI_API_KEY` or `OPENROUTER_API_KEY`. The key lands in the private `.dev.vars`
under that name and nowhere else; a key for a provider other than the chosen one
is refused. Setup does not contact the provider.

`rer-setup.json` owns field names and conditional requirements. Secrets belong in
the private answer file, never command arguments, logs or source. Native password
identity is retained. Local setup selects rer dev v2 mail and refuses to
overwrite a saved remote provider.

## Generated and optional settings

Automatic `rer dev` setup uses the selected local origin as `WIDGET_ORIGIN`. Both local setup commands
generate `OWNER_PASSWORD` when unanswered. The password is stored only in the
checkout's private `.dev.vars`, never printed. Supplied private answers and saved
settings take precedence; an `OWNER_PASSWORD` environment value is used when no
password was saved or answered. Hosted bootstrap binds the configured owner email. The owner uses
email sign-in or the installation’s mail-off sign-in link.

Setup generates three private secrets in `.dev.vars`: `H2H_SETUP_TOKEN`,
`INTEGRATION_ENCRYPTION_KEY` and `INBOUND_EMAIL_TOKEN`. None is printed in
command output or logs. `INBOUND_EMAIL_TOKEN` is the bearer value your email
provider's inbound routing presents when it forwards replies to
`/api/integrations/email/inbound`. Deployment supplies the generated token to the
hosted Worker. A token and a provisioned mailbox do not route email by themselves:
configure your provider's inbound domain, forwarding and webhook for the deployed
endpoint, with the matching bearer token. Cloudflare secrets cannot be read back,
so keep a private copy from `.dev.vars` before configuring the provider.

Rerunning setup keeps an existing `.dev.vars` as it is. The one exception: a
checkout set up before `INBOUND_EMAIL_TOKEN` existed gains that single generated
line on its next setup, and no existing value is changed or rotated. New answers,
such as an AI key, are not applied to an existing `.dev.vars`; add the key there
yourself or deploy it as an installation secret. After editing `.dev.vars`,
[restart your local copy](getting-started.md#restart-after-changing-a-local-setting)
so it reads the new value.

`INBOUND_EMAIL_DOMAIN` is an optional variable for hosted installations: the domain
that workspace reply mailboxes are created under (for example `in.example.com`).
Without it, mailboxes default to `in.` followed by the workspace's website host. The
delivery packaging declares the domain as a public variable and the generated
token as a deploy secret. Rer supplies the token to the hosted installation and
retains an existing secret; older archives still import. A Workers deployment
hostname does not become your workspace name: a `workers.dev` website defaults
to **My workspace** regardless of owner email. An explicitly chosen native workspace
name takes precedence; you can change it in **Settings → Workspace**.

## Run a scripted setup

```sh
rer setup --answers .seed/local-answers.json --non-interactive
rer dev --foreground
```

Setup builds, applies local migrations, prepares private settings and the first
owner and stops its temporary runtime. Creating the owner provisions the
workspace; local email is suppressed without storage or external sending. Reruns
preserve the same owner, data and exact existing private settings. Conflicting
saved email or origin is refused; preserve data before any recovery or reset.

Dev reports `RER_READY` after real health checks. Open `RER_OPEN` to enter as
the local owner; do not start dev with `--as owner`, which stops with "entry exchange
not observed" and announces no link. Native password sign-in remains available. Use `rer dev --stop`
to stop the managed app, or `rer dev --foreground` to keep it in the terminal and
stop with Ctrl+C.

Choose an explicit loopback port with `--port 8788` when you start a fresh
checkout. For an existing installation with a busy port, follow the
[local restart guidance](../RUN-LOCALLY.md). For the optional connection checks, see [First-run setup](SETUP-WORKFLOW.md).

## Try the customer widget locally

Use a real page to send a customer message, then reply from your workspace inbox:

1. In **Settings → Chat widget → Code**, copy the installation snippet. It already
   points at this HappyToHelp app and contains the workspace's public widget key.
2. Create an `index.html` in a separate test folder with a normal HTML document
   and paste the snippet before `</body>`. Serve that folder with your website's
   development server. For example, if Python 3 is installed, run this from the
   test folder. It picks a port nothing else is using and prints the page's
   address:

   ```sh
   PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')
   echo "Test page: http://127.0.0.1:$PORT"
   python3 -m http.server "$PORT" --bind 127.0.0.1
   ```

3. In **Settings → Chat widget → Settings**, set **Your website address** to the
   address it printed, such as `http://127.0.0.1:52817`, and save. Use the actual origin if your server differs:
   scheme, hostname and optional port, without a path. `localhost` and `127.0.0.1`
   are different hosts, and different ports are different origins.
   Fresh installs ask widget visitors for an email before sending a message.
   To turn this off, open **Settings → Chat widget → Settings → Required contact
   details** and disable **Require email**, then save. An explicitly saved choice
   is retained.
4. Open that address in another browser profile or private window. Open
   the widget and send a message. In your signed-in app,
   open **Inbox**, choose the conversation and reply. Check the reply in the
   visitor's widget. Local visitor and teammate email is suppressed without
   storage or sending. On any new install, the quickest first check needs no test
   page: signed out, open `/contact` on the installation's own address, send one
   message with an email address and confirm it appears in **Inbox**.

The website origin is where your customer page runs. The app origin is the
`RER_READY` address serving HappyToHelp, its API and `widget.js`; keep that app
address in the copied snippet. Saving a website origin replaces the previously
allowed external website, while the app's own origin always remains allowed.
An online website needs an online HappyToHelp installation reachable by its visitors.

**Unverified** on the contact means the website has not signed the visitor's
identity with the optional server secret. It does not prevent an operator reply
from being emailed to the address the visitor entered. Local mail uses rer dev v2
and is suppressed without storage or external sending. On a hosted installation
with sending configured, **Email sent to provider · delivery not confirmed** on a reply records provider acceptance,
not confirmed inbox delivery. Inbound mail routing is configured separately.

## Verify, reset and move data

Stop dev, then run `rer verify`. Verification downloads the Chromium and headless
shell pinned by the checkout's Playwright into your user cache the first time
they are needed. To install them before running a browser journey directly, such
as `pnpm run test:docs-browser`, run this from the checkout:

```sh
pnpm exec playwright install chromium
```

This command downloads Playwright's Chromium into your user cache if it is not
already installed. On Linux, `pnpm exec playwright install --with-deps chromium`
also installs the system libraries the browser needs.

Export before destructive reset
if you need the data. Reset requires `rer reset --yes` after
reviewing its printed inventory. Export uses `--output FILE`. Import with
`--input FILE` requires an empty destination. Native owners survive restore.
Re-enter private configuration before setup/dev. See
[Operations](../OPERATIONS.md#local-data-and-backups).

## Deploy and inspect

Decide about mail in before you start. Receiving customer replies needs a domain you
own with Cloudflare Email Routing (or SendGrid Inbound Parse) pointed at the Worker;
a `workers.dev` address alone cannot receive mail and gets no reply address. See
[Hosted installation](email.md#hosted-installation).

NATIVE-001 requires two independent steps: a **zero-outbound dry-run** that
explicitly reports no outbound requests and needs no provider credentials, then a
separately started **read-only provider preflight** with owner consent and the
owner's scoped Cloudflare token. The preflight has its own acceptance: only the
account's Workers subdomain and the Worker's settings and secret names (three
GETs for an existing Worker), no mail and no mutations. Neither step is a mock of
the other. Both commands are implemented; live provider qualification remains
**UNMET-EXTERNAL** and needs the owner’s scoped token and authorization.

From the installed checkout, run the credential-free local check:

```sh
rer deploy --dry-run
```

It validates the input shape and builds locally. It makes no provider requests,
sends no mail and makes no deployment. No Cloudflare credentials, mail provider,
verified sender, sending token or real `OWNER_EMAIL` are required. The completion
report explicitly says no Cloudflare requests were made and nothing was changed
remotely and lists missing production inputs. Check the owner name separately
from this report. If a first deploy has no saved owner name, pass
`--owner-name "Your name"`.
Remote resources, credential validity and existing secret bindings remain unchecked
by the dry run. The separate command below can inspect an existing Worker. `rer deploy --environment
production` requires owner authorization and the private credentials/declaration
in Operations. Local development still needs no email account.
Stop `rer dev` first (`rer dev --stop`): while it runs it owns the checkout's local
state, and `rer deploy`, including `--dry-run`, refuses with "An active local
operation owns the state".
`rer describe` lists the remaining commands and real flags.
All new verbs accept `--help`, `--cwd PATH`, `--non-interactive` and `--json`;
release has its own preserved parser. No command implies provider acceptance.

### Read-only provider preflight

From the installed checkout, explicitly start this separate command for an
**existing** Worker. It does not build, deploy, send mail or repair anything.
It never runs as part of `rer deploy --dry-run` or any setup/build command.

1. In the Cloudflare account that owns the Worker, create a custom API token with
   **Account → Workers Scripts → Read**, restricted to **that one account**.
   This is the minimum permission set for all three reads. Do not add Edit,
   D1, R2, Queues, zone, user or membership permissions for this command.
2. Copy that account's ID and the existing Worker's exact name from the dashboard.
   Replace `YOUR_ACCOUNT_ID` and `YOUR_EXISTING_WORKER` below and review both.
   The explicit `--consent-read-only` flag authorizes reads of those named targets;
   omitting it refuses before any request. A token alone is not consent.
3. Supply the token only in the process environment as `CLOUDFLARE_API_TOKEN`.
   For example, in Bash, read it without terminal echo or a history entry:

   ```sh
   read -r -s -p 'Scoped Cloudflare read token: ' CLOUDFLARE_API_TOKEN
   printf '\n'
   export CLOUDFLARE_API_TOKEN
   pnpm -s run preflight:provider --account-id YOUR_ACCOUNT_ID --worker YOUR_EXISTING_WORKER --consent-read-only
   unset CLOUDFLARE_API_TOKEN
   ```

The command does not open credential files, use `--env-file`, discover accounts,
request token verification, or contact the Worker itself. It uses the token only
in the Authorization header. It does not print or save the token, binding values
or raw provider errors. Keep the environment private and do not enable shell
tracing around credential entry. Use `pnpm -s` to suppress pnpm’s argument echo
and trailing lifecycle error; plain `pnpm run` can echo a credential mistakenly
pasted into an argument before the command refuses it. The command itself
refuses credential-bearing identifiers and redacts its own output at either door.

For an existing readable Worker it makes exactly these three HTTPS GETs, in order,
on `https://api.cloudflare.com/client/v4`, with no body, retries or redirects:

| Read | Path | Cloudflare API documentation |
| --- | --- | --- |
| Account Workers subdomain | `/accounts/{account_id}/workers/subdomain` | [Get a Workers Subdomain](https://developers.cloudflare.com/api/resources/workers/subresources/subdomains/methods/get/) |
| Worker settings and binding names/types | `/accounts/{account_id}/workers/scripts/{script_name}/settings` | [Get Worker Script and Version Settings](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/script_and_version_settings/methods/get/) |
| Worker secret names | `/accounts/{account_id}/workers/scripts/{script_name}/secrets` | [List secrets bound to a Worker script](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/secrets/methods/list/) |

The summary compares compatibility date/flags, declared resource binding
names/types, public setting binding presence and required/optional secret NAMES
with `deploy.json`. Optional absent names are informational. Owner-claim token
fields are taken from `rer-setup.json` and treated as lifecycle-optional: an
absent token is reported as "absent, spent after owner claim" without failing
the preflight. Its absence alone does not prove a claim occurred. Every other
required secret name remains required. A missing required name or setting gives
exit 9; the report never reads secret values or proves that a value works.
Schedules, queue consumer configuration, resource contents, health, sending and
edit permissions remain unchecked. This is an inspection, not a deployment
readiness certificate.

Every run ends with `No mail was sent and nothing was changed.` It stops on the
first failed read, without retrying or following a redirect. Exit codes are:

| Exit | Meaning |
| --- | --- |
| 0 | Help, or completed reads with no required difference |
| 2 | Invalid arguments or unreadable edition declaration/setup manifest |
| 3 | Missing explicit read-only consent |
| 4 | Missing or whitespace-only environment token |
| 5 | HTTP 401/403: check token validity, account scope and Workers Scripts: Read |
| 6 | HTTP 404: account subdomain or Worker missing |
| 7 | Network failure or timeout |
| 8 | Other HTTP, protocol, response-shape or unexpected failure |
| 9 | Missing or mismatched declared settings or required secret names |
| 10 | A target identifier contains the environment token |

A 401/403 cannot by itself distinguish an invalid token from a missing scope.
A missing Worker is never created.

**Live qualification: UNMET-EXTERNAL.** The command is covered with a fake at the
network edge. It has not been qualified against a real Cloudflare account;
that requires the owner's scoped token and explicit consent in a separate run.

_Preflight guidance: Run Edit Run fleet, 17 November 2026._

### Outbound email off

Set `MAIL_PROVIDER=none` with a real `OWNER_EMAIL` in the private `--env-file` (or
environment) to deploy an installation that sends nothing. Supply `--owner-name`
if the checkout has no saved owner name. The mail-off choice excludes additional
`EMAIL_*`, `MAIL_*`, `MAILGUN_*` and mailbox settings.
To let the owner answer an agent here without a Business, choose the
[owner's sign-in email](email.md#send-only-the-owners-sign-in-link) in place of `none`:
it mails that one link and nothing else. With `none` the owner signs in with a password,
or with `node scripts/hosted-signin.mjs`, described under Sign in without mail in
Operations, which opens the inbox and answers no agent. Turning mail on later is one
`rer deploy --set-secret` of the provider inputs, described in the email guide.

A deploy that chooses nothing about mail (no `MAIL_PROVIDER` or other mail input)
from a computer connected to a Business takes Run Edit Run's owner-only relay: rer's
deploy asks the Business for a sender and binds `MAIL_PROVIDER=rer` with its sender
settings and key. With no conversation mailbox assigned, the Worker starts that relay
owner-only: sign-in links and owner alerts go to the Business owner's verified
address only, and customer conversation mail stays off until a managed mailbox is
provisioned (see [Reply to customers from a Business](email.md#reply-to-customers-from-a-business)).
Without a connection, choose `MAIL_PROVIDER=none` or a provider: rer refuses a deploy
that names no way to send sign-in mail. A Worker that already holds mail someone
chose keeps it; rer refuses a deploy that would mix other mail beside it and names
the `--set-secret` step that switches it.

### Isolated deploy

`rer deploy` from the checkout, with no `RER_DEPLOY_TRUST`, offers the isolated
route: it prints the private deploy folder to make (the checkout's `deploy.json`,
`rer-setup.json`, a `target.json` and a `settings.env`) and the commands that check
and then run the deploy. The deploy hook is rer's own `ownerDeploy`, so the same
declarations and settings serve an isolated and an operator-trusted deploy. The
settings file chooses mail: `MAIL_PROVIDER=none`, a Business's relay sender
(`MAIL_PROVIDER=rer`, `MAIL_FROM`, `MAIL_RELAY_URL`, `MAIL_API_KEY`) or your own
provider (`MAIL_PROVIDER=resend`, `sendgrid` or `cloudflare` with `MAIL_FROM` and
`MAIL_API_KEY`). With mail off, the owner signs in with `rer signin`.

### Custom application origin

Attach your hostname to the deployed Worker in your Cloudflare account, then add
`H2H_PUBLIC_ORIGIN=https://support.example.com` to the same private 0600 env file
you use for `rer deploy --environment production --env-file <file>`. Supply an
exact HTTPS origin with no trailing slash, credentials, path, query or fragment.
The Worker holds it as a setting and uses it in place of its workers.dev
`APP_ORIGIN` when it starts; return to workers.dev with
`rer deploy --environment production --unset-secret H2H_PUBLIC_ORIGIN`. A value
that is not an exact HTTPS origin makes every request answer 503 naming the
setting, so fix it and deploy again. Resource names stay the same. This origin governs sign-in, invitation and
notification links, widget URLs, file links, help citations and OAuth callbacks.
Register `https://support.example.com/api/management/github/callback` with your
GitHub OAuth app if you enable that integration. Browser entry on workers.dev
redirects to the public address; health and API endpoints remain available for
rer. Cookies are host-only, so sign in again on the custom hostname. Customer
website origins remain a separate setting under **Settings → Chat widget**.

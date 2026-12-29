# HappyToHelp operations

Do you keep Zendesk or Freshdesk, and use your own agent with a key you made? You can ask it to look yourself, or
[let your computer start it when a customer writes](#start-your-agent-when-a-customer-writes).

## Run it on your computer

Use the [getting-started guide](docs/getting-started.md) to install the published release.
To start it again later, run `cd run-happytohelp && rer dev`.

Dev uses its local address for the chat widget and generates a private owner
password. Wait for `RER_READY`, then open the `RER_OPEN` address to enter as the
real local owner and reach **Setup**. No private answers, email service or AI
account are needed. Use `rer dev --stop` from the checkout to stop the managed app.

The checkout pins **`@runeditrun/rer`** to the version in
[`package.json`](package.json), resolved in `pnpm-lock.yaml`. The launcher you run
(npx or a global install) may have a different version; inside the checkout it provisions the tools and delegates to the pinned
local package. Updating the launcher does not change the project's pin.
For scripted setup, prepare [private answers](docs/INSTALLER.md#private-setup-answers),
then run `rer setup --owner-email you@example.com --answers .seed/local-answers.json`.
Setup reruns preserve owner, data and private settings; conflicting saved email
or origin is refused. See [contributor setup](README.md#contributor-setup) for
working directly with pnpm.

### Find your way around

The inbox, knowledge, customer context and workspace settings use the same native
actor/project authority. Setup, the first page under Settings, runs its own checks and records
observed provider and widget behavior; saved defaults do not pass it. Every new
workspace starts with a starter assistant, a reply-by-email mailbox (when
`INBOUND_EMAIL_TOKEN` exists) and the installation sender. Workspace creation starts
with the widget snippet, and Advanced holds secrets/verification examples.

See [Local command reference](RUN-LOCALLY.md) for loopback ports, production
preview, explicit stop and idle shutdown. An occupied explicit port refuses;
rer never chooses another silently. Saved remote mail is preserved: use a
separate checkout for a local development trial.

For a visitor-to-inbox-to-reply check, follow
[Try the customer widget locally](docs/INSTALLER.md#try-the-customer-widget-locally).
The external customer page needs its own exact **Widget website origin** under
**Settings → Chat widget**. The HappyToHelp app origin always remains
allowed; saving an external website origin does not change the app or script address.

## Local data and backups

Canonical D1/R2/KV/DO state is `.wrangler/state`. Private generated settings are
`.dev.vars` and its declared recovery copy `.dev.vars.previous` (0600);
installer drafts/logs are `.seed/installer` and CLI bookkeeping is `.rer/local`.
Secret directories are 0700. Never commit these, answers or private archives.
Ambiguous prior state, symlinks and unsafe placement require explicit recovery;
rer never silently moves or removes it.

Before a local transfer, pause new agent uploads and settle [mail with
files](docs/AGENT-DOOR.md#send-a-file-with-a-mail) on the original installation.
Open each waiting request and its files. Reject unwanted requests or have the
agent withdraw a waiting reply. Approve only mail you intend to send. Check the
ticket and delivery record for an interrupted send and never repeat it to unblock
a backup. Leave the original running for scheduled maintenance. Unused uploads
normally expire after a day, waiting requests can keep them longer, and a later
pass removes the bytes. Local export refuses while this work remains.

Committed attachments travel with their messages. Temporary uploads and the
ability to use them stay local. An older archive can have matching checksums
and still contain unclaimed files or a waiting request without its upload.
If import refuses it, keep it private and make a fresh export from the settled
original. If the original is unavailable or the files still disagree, preserve
the installation and backup for investigation. Never edit storage to bypass
the check.

Stop dev before export or import. On the stopped source run the export. On the empty destination run the import and setup.

```sh
rer export --output exports/support.rer
rer import --input exports/support.rer --yes
rer setup --owner-email you@example.com --answers .seed/local-answers.json
```

### Check a recovered desk before opening it

**Keep the original stopped and intact.** Stop all writers, timers, scheduled work and delivery.
Keep both copies isolated from customers, agents and providers. Use the latest intact backup you
can verify from the stopped source, taken after the last erasure, contact request and pause.
Check the source, date and digest against your records. Import that file alone into a fresh,
empty destination. Skip reset. If the file is damaged or the history is uncertain, keep the desk
closed. Obtain a verified current backup or export again from the stopped original. Never use a
pre-erasure copy.

**An older input plus `--journal` is a limited recovery option.** On 0.4.149 a successful import
could lose a later contact restriction, Pause or the AI stop. Updating the code cannot repair a
previous restore. Isolate any such copy and reconcile it against the stopped original, including
work that may already have left the desk.

- The normal command delegates to this checkout’s rer 0.2.282. It refuses a journal before
  restoring data, even when a global launcher says 0.2.283. You may see `invalid_policy_module`.
  Keep the pin. Do not drop the journal and retry the older input.
- With a dispatcher that supports carrying these fields (tested directly with 0.2.283), a
  matching later backup supplies the current **Asked not to be written to** mark, including a
  correction, local Pause and the paired AI stop. The earlier backup supplies the ticket history,
  audit history and unrelated settings. A mark on a message needs that same customer request on
  the same ticket and project in both files. If only the later copy has it, import that copy alone.
- A change to a stop request imported from another tool, a different format, a later erasure,
  changed authority, a missing link or a less restrictive AI choice can also stop the import.
  Some versions show only a command failure. Keep a failed target closed. A journal does not merge all later work, audit entries, external opt-out history or settings.
  Read the result for omissions, including `laterStops.notCarried`. Check against your own records
  even when the command reports success.

**Preserve the later backup and its audit evidence.** A journal can apply a stop without adding
the later audit entries for the contact request and the AI stop. A restore job can say complete
while the inbox is still rebuilding. Keep the destination isolated until the import command itself
finishes successfully and a person has checked the result. If interrupted, keep it stopped.

**Have a person check the destination in isolation** before reconnecting anything. Check the owner,
workspace and access, erasures, inbox counts, retained cases and files, and each restriction or correction. Follow
the contact’s **Since** link to the actual message and author. Verify **Agents are paused**, AI off
and the mode that would return on resume. Check automatic messages, waiting jobs, approvals,
scheduled replies and delivery records. Repeat after startup and restart. An agent pause leaves
human actions available. A contact restriction still allows some direct replies. Turning off
email leaves chat available.

Outside desk connections, colleague choices and write records stay with the original. A note or
notification may already exist there. Check the other desk and reconcile every uncertain effect
without replaying it. Do not restore credentials, restart the timer, resume agents or open traffic
until the person responsible has confirmed it is safe. If anything disagrees, stop the target.
Keep one writer and preserve any later work before considering a return to the original.

Export creates a new owner-only archive with integrity and explicit exclusions.
It includes supported domain rows, native identities/password hashes and FILES
objects. Sessions, one-use links, private configuration,
provider/integration credentials, outbound execution queues and local-computer
pairing/grants/jobs are excluded. Signed visitor verification is reconfigured.
Archives contain sensitive data and must be protected as backups.

Two-factor factors, roles and the security log travel with the archive: passkeys
as public keys, recovery codes as hashes, and authenticator-app keys encrypted
under `INTEGRATION_ENCRYPTION_KEY`. Restore with the same key and authenticator
apps keep working; with a different key, sign in with a passkey or recovery code
(or use [owner recovery](docs/account-security.md#owner-recovery)) and set the app
up again. Sessions and their step-up proofs are not exported.

The inbox's entries, tallies, unread and waiting rows, the contacts' tally and the Cutover page's sets are derived
from the conversations, messages and contacts the archive carries. They are not exported; every import rebuilds them
from the restored rows, so a restored installation's counts and lists equal a freshly computed result.

Import validates integrity and resource coverage before atomic restore into an
empty destination. It preserves native owners; setup does not claim a new owner
over them. Re-enter private configuration and external integration credentials.
Restore sends no mail, model request or connection notification. Remote transfer
is unsupported and refuses with exit 4.

Archives carry Durable Object storage too. Export reads every stored record of
every `ConversationSocket` instance into the archived `durable_object_snapshots`
table with its schema (`happytohelp.durable-objects/1`) and a SHA-256 digest, and
the receipt names them. This release's socket keeps no records (messages live in
D1), so the snapshot proves an empty store. Import checks the schema and digest
before anything is restored and refuses records it cannot put back, rather than
dropping them. Exporting a restored copy reproduces the original content hash.
Full Base-data equivalence (resizable ArrayBuffer preservation) remains held.

For local export, each stopped ConversationSocket SQLite file must be a complete
checkpoint. If a nonempty rollback journal, WAL or shared-memory file remains,
the exporter refuses before recording the snapshot. Preserve the entire file
set together. Open the original installation with its own storage, let it
finish checkpointing, stop it, and export again. If the files’ origin is
uncertain, use a verified backup of the original installation.

Reset prints its inventory and requires explicit confirmation. It removes only
local state, owners/sessions, `.rer/local`, `.seed/installer` and declared
private settings/recovery copies. Source, dependencies, lockfiles, manifest,
export archives and `.rer/deploy` receipts survive. Active operations refuse.
A second reset succeeds with an empty inventory, and subsequent setup creates
an empty installation. Keep answers outside `.seed/installer` if needed after reset.

### Hosted D1 and R2 backups

Use this checkout's supported SQL export helper:

```sh
node scripts/export-d1.mjs --database <prefix>-db --config wrangler.jsonc --remote --output private-backup.sql
```

Arrange a maintenance window before starting: stop application traffic,
scheduled jobs, queue consumers and other writers until the helper has finished
rebuilding search and you have copied R2 objects with their metadata. There is
no built-in hosted pause switch, and the helper cannot stop remote writers.
It temporarily drops the derived conversation search table to satisfy D1's
virtual-table export restriction; message rows and triggers remain in place.
Plain `wrangler d1 export` is unsuitable for this database. Keep the SQL,
configuration and encryption key private.

[Back up your data](docs/INDEPENDENT-RELEASE.md#back-up-your-data) gives the
complete procedure, interruption recovery and restore checks. For a local SQL
backup, stop dev/preview and use `--local`; `rer export` above remains the local
portable archive command.

## Portable archive from a hosted installation

`rer export --target remote --output exports/hosted-support.rer` produces the same
versioned D1/R2 archive that local `rer import` validates. First stop the source
application, queue and cron writers. Set `H2H_EXPORT_WRITERS_STOPPED=yes` only
once they are stopped; the exporter cannot stop them for you. Supply the owning
account's `CLOUDFLARE_API_TOKEN` privately. Select the actual deployed resources
with `H2H_EXPORT_CONFIG`, an owned regular 0600 JSON/JSONC file containing
`account_id`, the `d1_databases` entry bound as `DB` (including `database_id`)
and the `r2_buckets` entry bound as `FILES` (including `bucket_name`). Resource
identities must come from that installation, never from this checkout's local
placeholder configuration. No application vars or secrets are loaded from it.

D1 queries and R2 reads use Cloudflare's API directly. The exporter temporarily
spools one object at a time in its private output directory, then removes it.

The command refuses missing or incompatible migration history, existing outputs,
changed attachment inventory and changed erasure fences. It checks the complete
archive before publishing a new 0600 file. Base writes and removes transfer
bookkeeping and snapshot copies in the source D1 database; it does not change
product rows, send mail, run jobs or write R2 objects. Restore remains a separate
explicit command into a clean local installation and keeps actions inactive.
Current ConversationSocket business state is reconstructible from D1; live
sockets, presence and alarms are excluded. Nonempty unsupported Durable Object
snapshots refuse. Keep the archive private and re-enter excluded credentials
and connector authority on the receiving installation. Local remote-binding
fixtures establish the command boundary, not a live hosted-provider receipt.

## Deploy to your Cloudflare account

Use the real `deploy.json` declaration with Base deploy-kit. Start with local
validation before configuring a live deployment.

### Credential-free dry run

From the installed checkout, stop dev first (`rer dev --stop`), then run:

```sh
rer deploy --dry-run
```

This validates the declaration and builds locally. It needs no Cloudflare account
or token, mail provider, verified sender, sending token or real `OWNER_EMAIL`.
It sends no mail and changes nothing remotely. The completion report says:

```text
deploy: local dry run complete; no credentials were needed, no Cloudflare requests were made and nothing was changed remotely. Target secrets and remote readiness were not checked.
```

Missing production inputs are listed as **needed for a real deploy**, without
blocking the dry run. Remote resources, credential validity and existing secret
bindings remain unchecked by the dry run. The independent read-only inspection
below is implemented. Neither command establishes remote provisioning readiness.

### Read-only provider inspection

For an existing Worker, follow the
[installer preflight instructions](docs/INSTALLER.md#read-only-provider-preflight).
Supply `CLOUDFLARE_API_TOKEN` only in the process environment, using a custom token
with **Account → Workers Scripts → Read** restricted to the named account. This
one read permission covers all three endpoints; no Edit, D1, R2, Queues, zone,
user or membership permission is needed. Review the account ID and existing
Worker name before explicitly authorizing them:

```sh
pnpm run preflight:provider --account-id YOUR_ACCOUNT_ID --worker YOUR_EXISTING_WORKER --consent-read-only
```

The command refuses missing consent (exit 3) or a missing token (exit 4), opens no
credential file and writes no report or state. It makes exactly three HTTPS GETs
on api.cloudflare.com for an existing readable Worker: the account's Workers
subdomain, the Worker's settings and its secret NAMES. It does not retry, follow
redirects, send mail or mutate anything. The installer guide links the documented
paths and explains every exit code, including 401/403, 404 and network failures.
Its summary compares only selected settings, bindings and names to `deploy.json`;
optional missing names are informational, required differences give exit 9.
A spent setup token can be absent after owner claim; no secret should be restored
just to turn this inspection green. Names do not prove values, resource contents,
queue consumers, schedules, health, edit permission or mail delivery. Every run
ends with `No mail was sent and nothing was changed.`

**Live qualification is UNMET-EXTERNAL:** only network-edge fakes have exercised
this command. A real Cloudflare-account qualification needs the owner's scoped
token and explicit consent and has not been done. No live provisioning is claimed.

_Preflight guidance: Run Edit Run fleet, 17 November 2026._

### What you need first

These prerequisites apply to a **live deployment**. They are the deploy-kit
owner-account instructions that rer's deploy message points to.

The command derives resource names and the application origin from the
project/environment and the owner's account. Set both `CLOUDFLARE_ACCOUNT_ID`
and `CLOUDFLARE_API_TOKEN` together in the process environment or together in one
private `--env-file`. Rer rejects Cloudflare credentials split between those
sources. Keep the token out of command arguments and output. The token needs
the declared Workers, D1, R2 and Queues capabilities. Enable R2 before provisioning. Commit source before a
real deployment.

1. In the [Cloudflare dashboard](https://dash.cloudflare.com/), open the
   account you will deploy to, then **Manage Account → Account API Tokens →
   Create Token → Create Custom Token**.
2. Add the four account permissions below, keep **Account Resources** on that
   one account, and let the token end tomorrow: choose tomorrow's date as its end. A date counts from
   00:00 UTC, so today's date would be over already. If your evening is close to that hour, take the day after.
   Create the token and copy it. HappyToHelp does not keep it: delete it once the deploy is done, and make a new one for the next deploy.
3. Copy the **Account ID** (see [Find your account ID](#find-your-account-id)).
4. If you’re using an env file, put both values in a file only you can read. Clear any exported Cloudflare credentials before running the command:

   ```sh
   umask 077
   cat > ~/happytohelp-deploy.env <<'EOF_ENV'
   CLOUDFLARE_ACCOUNT_ID=paste-the-account-id
   CLOUDFLARE_API_TOKEN=paste-the-token
   EOF_ENV
   rer deploy --environment production --env-file ~/happytohelp-deploy.env
   ```

   The same file holds the mail and owner values described below.

Use an account-owned API token pinned to the intended account, with account
permissions **Workers Scripts: Edit**, **D1: Edit**, **Workers R2 Storage: Edit**
and **Queues: Edit**. This declaration does not need KV or zone permissions.
An account-owned token does not need or support **User Details** or
**Memberships** for this flow. Keep the token in private environment input.
The account also needs an enabled R2 service and a workers.dev subdomain.

### Find your account ID

Copy the intended account ID from the Cloudflare dashboard and explicitly set
`CLOUDFLARE_ACCOUNT_ID` in the same private environment as
`CLOUDFLARE_API_TOKEN`. Rer uses this pinned account directly: no user discovery
or `wrangler whoami` is required. Check that the dashboard account, token scope
and supplied ID agree before deploying.

For a **user-owned** token only, optional user/account discovery with
`pnpm exec wrangler whoami` may require User Details and Memberships read
permissions. That discovery is a convenience for choosing an account; it is
not a prerequisite for an account-owned token or a reason to broaden its scope.

The declaration names DB, FILES, CONVERSATIONS, JOBS, its dead-letter queue and
scheduled recovery. Declared secret bindings include `OWNER_EMAIL`,
`H2H_SETUP_TOKEN`, `INTEGRATION_ENCRYPTION_KEY`, `INBOUND_EMAIL_TOKEN`,
`EMAIL_PROVIDER`, `EMAIL_FROM` and `EMAIL_API_KEY`. For a live deployment with
outbound email, supply the selected mail provider, verified sender address and
sending token in private environment variables or an owned 0600 `--env-file`;
see the [email state table](docs/email.md#installation-email-choice) for each
provider's inputs. To deploy without sending, use
[Deploy with outbound email off](#deploy-with-outbound-email-off). Provider and
sender are stored as secret bindings too, so the deployment declaration contains
no account-specific values. Rer supplies the owner email (`OWNER_EMAIL`) from real local setup, or from the environment
when you set it. Deploy refuses the local placeholder `owner@run-happytohelp.test`,
any `example.com`, `example.net` or `example.org` address, and any address ending in
`.test`, `.invalid`, `.localhost` or `.example` because they cannot receive sign-in mail; it stops before deploying anything. Supply
a real owner email privately in `OWNER_EMAIL` or an owned 0600 `--env-file` for
live deployment. The credential-free dry run can list that missing input without
requiring it. Rer generates missing setup/encryption secrets. It also deploys
the generated `INBOUND_EMAIL_TOKEN` for reply-mailbox authentication. Existing
Worker secrets are retained except provider credentials explicitly switched Off; use `rer deploy --set-secret <name>` to change one
deliberately. Rer keeps the values it generates (`INBOUND_EMAIL_TOKEN`,
`INTEGRATION_ENCRYPTION_KEY`, `H2H_OWNER_RECOVERY_KEY`) in the private 0600 file
`.rer/deploy/<environment>.secrets.env` beside `.rer/deploy/<environment>.json`.
Back up both with the installation; to deploy from another checkout, copy both
there. Without the secrets file, a redeploy still keeps every secret the live
Worker already holds and sends only ones it lacks.

### A roll that adds the company mailbox

A Worker first installed with Run Edit Run's owner-only relay keeps that relay's
mail settings on every later deploy, even after the private `--env-file` gains
the company mailbox (`mail.mailbox`'s nine settings and two keys). The roll exits
0, rer prints "this Worker keeps the … it holds", and replies stay owner-only.
After that roll, run one more deploy with the same file, under the same grant and
environment, that replaces every mail setting together:

```sh
rer deploy --environment <environment> --env-file <file> --non-interactive \
  --set-secret MAIL_PROVIDER,MAIL_FROM,MAIL_RELAY_URL,MAIL_API_KEY,MAIL_MODE,MAIL_RECIPIENTS,H2H_RER_MAIL_VERSION,RER_MAILBOX_ID,RER_MAIL_ADDRESS,RER_MAIL_CONTROL_URL,RER_MAIL_INGRESS_KEY
```

If the file also holds `mail.sender`'s `TEXT_RELAY_URL` and
`MAIL_SUBSCRIBE_SITE_KEY`, add both to the list. rer refuses a list that leaves
out a mail setting the file holds, changes nothing, and prints the complete list
to run. On Run Edit Run's hosting, prefix it with `rer business run --grant <grant> --`
as for the roll itself. It sets these values as one new version of the code
already running: nothing is built or migrated. Do not call `mail.mailbox` again
for this: a new call rotates both keys. Within a few minutes the workspace binds
its mailbox; `happytohelp.integrations.read` then answers `email.is_enabled` 1
and **Settings → Email** shows the receiving route active.

The declaration maps native `EMAIL_PROVIDER`, `EMAIL_FROM` and `EMAIL_API_KEY`
inputs to rer's shared `MAIL_PROVIDER`, `MAIL_FROM` and `MAIL_PROVIDER_API_KEY`
preflight bindings as well as HappyToHelp's native bindings. The deploy adapter
resolves the setup choice `MAIL_MODE=own` (or legacy `direct`) to the selected native provider
before preflight. Cloudflare also uses `EMAIL_ACCOUNT_ID`; the adapter supplies
its native token to the shared `MAIL_API_KEY` binding. Managed deployments use
their assigned `MAIL_*` inputs, independently of native credentials. Real
deployment requires the selected transport's mail inputs. NATIVE-001 requires a **zero-outbound dry-run** that explicitly
reports no outbound requests and needs no provider credentials. A separate,
explicitly started **read-only provider preflight** requires owner consent and
the owner's scoped Cloudflare token. Its own acceptance permits only three GETs
for an existing Worker: the account's Workers subdomain and the Worker's settings
and secret names, with no mail or mutations. Neither step is a mock of the other.

The candidate implements the zero-outbound dry-run: it validates and builds without
provider credentials, sends no mail and changes no resources. Its report leaves
remote resources, credential validity and existing secret bindings unchecked.
The separately started owner-consented preflight is available through the
[installer command](docs/INSTALLER.md#read-only-provider-preflight). Its live
qualification remains **UNMET-EXTERNAL**, requiring the owner's scoped token and
consent.

Cloudflare Email Sending additionally needs `EMAIL_ACCOUNT_ID`, the Cloudflare
account ID the Worker reads as `env.EMAIL_ACCOUNT_ID`. The declaration already binds
it (`{"binding":"EMAIL_ACCOUNT_ID","environment":"EMAIL_ACCOUNT_ID","optional":true}`),
next to `MAIL_ACCOUNT_ID`, the same value under rer's shared mail name, which the
Worker itself does not read. Supply the account ID privately before deploying with
Cloudflare mail; with `EMAIL_PROVIDER=cloudflare` and no account ID the Worker
reports outbound mail unavailable. It is optional, so Resend and SendGrid deploys
and the pinned rer's rule that a new Worker needs every declared non-optional
secret for a live deployment are unaffected.
`node scripts/delivery/secret-declarations.mjs` (part of `verify:build`) fails when an `EMAIL_*` name the Worker reads is not bound in `deploy.json` or
`management/integration/managed-deploy.json`.

### Deploy with outbound email off

Before moving history or cutting over mail, choose **Email off** in native setup or the platform's **Settings → App settings**. Native setup stores `MAIL_MODE=off`; deployment accepts `off`, `none` or `disabled` and binds the canonical `MAIL_PROVIDER=none`. Keep a real `OWNER_EMAIL` in the environment or your owned 0600 `--env-file`:

```sh
rer deploy --environment production --env-file ~/happytohelp-deploy.env
```

A deploy with no mail input at all takes this off state, or Run Edit Run's owner-only relay when the deploying computer is connected to a Business (see the installer guide, Outbound email off). A Worker already holding mail someone chose is never switched by a deploy that omits it.

Run a full deploy when changing the provider choice. Off removes existing mail provider credentials, sender configuration and `MAILGUN_WEBHOOK_SIGNING_KEY` from the Worker. Private saved values may remain for later, but are withheld from the deployment. A secret-only update overrides Off only when it names `MAIL_MODE`; see [Turn email on after setup](docs/email.md#turn-email-on-after-setup). The dry-run makes no outbound requests and lists no mail input as missing for Off; live binding-name verification requires a real deployment.

The installation sends no sign-in links, password resets, invitations, notifications, email replies, test email or surveys. **Setup** and **Email settings** show how to enable it. Owners use their password or the one-time sign-in command below. Imports and work that does not send remain available; incoming Mailgun forwards refuse while its signing key is withheld.

To enable Mailgun, explicitly choose **Your email provider** (`MAIL_MODE=own`, with legacy `direct` accepted), then set `EMAIL_PROVIDER=mailgun`, `EMAIL_FROM`, `MAILGUN_DOMAIN`, `MAILGUN_REGION` (`us` or `eu`) and `MAILGUN_SENDING_KEY` in the private file. Add `MAILGUN_WEBHOOK_SIGNING_KEY` for receiving. `EMAIL_API_KEY_NAME=MAILGUN_SENDING_KEY` is accepted but optional; omission selects that same binding. Run the full deploy above. For a platform installation, save the choice and fields under **Settings → App settings**, then use the normal owner Publish flow once the platform carries this contract. Saving keys alone cannot activate mail.

Resend, SendGrid and Cloudflare use their corresponding inputs in the [email state table](docs/email.md#installation-email-choice). RER uses its assigned relay/mailbox configuration. Platform adoption and actual installed binding verification are separate from the seed declarations.

To switch back off, set `MAIL_PROVIDER=none` and run the full deploy, or choose Off and Publish on the platform. All sending credentials and Mailgun's verification-only signing key are absent from the resulting deployment. The generic `INBOUND_EMAIL_TOKEN` may remain for non-Mailgun receiving; it grants no sending authority. Point a live Mailgun route elsewhere first: Mailgun retries refused forwards for 8 hours before dropping them. To stop only Mailgun receiving on an active installation, remove its signing key:

```sh
rer deploy --environment production --env-file ~/happytohelp-deploy.env --unset-secret MAILGUN_WEBHOOK_SIGNING_KEY
```

### Sign in without mail

An installation that sends no mail cannot email a sign-in link. Let it send
[only the owner's sign-in link](docs/email.md#send-only-the-owners-sign-in-link)
where the owner has no password and has to answer an agent: the link below opens the
inbox and shows who holds the deployment, not that it is the owner. There is one
exception. Where no email reaches the owner and no Run Edit Run Business deployed the app, an owner
who never had a password or another proof here sets the first password with the link, under
**Profile → Security**, within 15 minutes after opening it. That password then shows that it is
the owner. No later link sets or changes it. An owner who
already set a native password can use it. To issue a one-time link, run the
command printed by `rer deploy` from the checkout that deployed the app. Supply
the deployment's `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in the
process environment or in an operator-owned 0600 file passed with `--env-file`.

```sh
node scripts/hosted-signin.mjs
node scripts/hosted-signin.mjs --environment production --project <workspaceId> --env-file ~/happytohelp-deploy.env
node scripts/hosted-signin.mjs --environment production --email <memberEmail> --env-file ~/happytohelp-deploy.env
```

With no selectors, the command requires one app deployment in this checkout and
one owner membership across the installation's live workspaces. Rer site
receipts can coexist with the app deployment receipt. If the checkout has more
than one app deployment, pass `--environment`. Use `--project` to select a
live workspace with exactly one owner, or `--email` to select an address
that identifies exactly one owner or admin membership in a live workspace.
Missing matches, ambiguous matches and blank selector values produce an error
before a link is issued. The selected deployment must match the live Worker.

The command writes one single-use grant, valid for 15 minutes, into the
deployment's D1 and prints the link to stdout. D1 stores only its hash.
`--json` prints
`{"link":…,"email":…,"expiresAt":…}` with `expiresAt` in epoch milliseconds, and
`--open` opens the link in your default browser and prints only the email and
expiry. The link is never written to disk, a log or a receipt, nothing is sent,
and its use appears in the member's security log like an emailed link. Open the
link privately and confirm sign-in in your browser before it expires. It works
whether mail is on or off. Keep the link out of reports, shell logs, support
messages and receipts. Use `--open` on a machine with your browser to keep the
link off stdout.

From the checkout that deployed the Worker, `rer signin --environment production`
prints a one-time link for the native first owner and opens **Setup** after
confirmation, or **Profile → Security** where the first password has to be set. `rer signin --environment production --as operator` issues a distinct
link for the reserved rer agent account. Its first confirmation adds the native
operator to that workspace and opens **Inbox**. That account can read
and answer conversations. It cannot see or change settings, or pair a computer, until
you make it an Admin under **Settings → Agents**. `rer signin --as operator` refuses an
Admin: sign it in with `node scripts/hosted-signin.mjs --email operator@rer.invalid`
instead. As a Collaborator it can only read and leave internal notes. Both links expire
after 15 minutes and native two-factor policy applies. The operator link uses the
installation's generated `SESSION_SECRET`.


### Mailgun domain sending

The native outbound adapter accepts `EMAIL_PROVIDER=mailgun`. Configure
`EMAIL_FROM` as the installation support sender, `MAILGUN_DOMAIN` as the
actual Mailgun sending domain (a DNS name, without a URL or path), and
`MAILGUN_REGION` as `us` (default) or `eu`, matching that domain's region.
Workspace and connected forwarding-mailbox sender, recipient, signature,
attachment and reply-thread settings still apply.

`EMAIL_API_KEY_NAME=MAILGUN_SENDING_KEY` explicitly selects the installation's
native secret binding; omitting it selects the same `MAILGUN_SENDING_KEY`. Its value
must be a **domain-scoped sending key** for `MAILGUN_DOMAIN`. An unknown selector,
unavailable key, invalid domain or invalid region leaves mail unconfigured. The adapter never reads `EMAIL_API_KEY` as a fallback.
Keep the separate time-limited Mailgun Routes key outside this provider; no
Routes/account/DNS permissions or changes are needed to build it.

The adapter posts multipart message fields to `/v3/{domain}/messages` at the
US or EU Mailgun endpoint with HTTP Basic authentication. It preserves native
To/CC/BCC, text/HTML, attachments and `h:` reply/thread headers. A returned
message ID records provider acceptance, not recipient delivery. Rejections are
failed; server errors, lost responses, redirects and receipts without a message
ID remain uncertain. Existing durable command identities prevent replay,
including after an uncertain result; reconcile before composing a new send.
Configuring this provider grants no new send authority: agents draft and an
authorized owner sends under the existing policy. Imports remain silent.

This source adapter must ship with the same qualified release as the import door
and cutover status. Native setup now offers Mailgun. This source change does not establish a
qualified fresh hosted deployment or change the shared production-mail preflight. The native binding declarations are present for the
qualified release's installation configuration. Do not substitute another
provider to satisfy preflight. No real sending key or live delivery has been
tested here: automated coverage uses HTTP-edge fakes only. The owner supplies
the sending key during the planned key configuration; live proof remains a
separate authorized check.

#### Receiving from a Mailgun route

A Mailgun route can forward your support mail to HappyToHelp. Set
`MAILGUN_WEBHOOK_SIGNING_KEY` to the account's **HTTP webhook signing key** (never the
sending key or the Routes key; it is a runtime secret, never a plain variable), and
point a route's `forward()` action at
`https://<your HappyToHelp address>/api/integrations/email/mailgun/inbound`
(`POST`; form-urlencoded, or multipart/form-data with attachments, up to 30 MB). The
URL carries no secret: Mailgun posts `timestamp`, `token` and `signature`, the hex
HMAC-SHA256 of `timestamp + token` under the key, and HappyToHelp compares it in
constant time. A forward is refused with 403, writing no record, when the key is unset
or empty, the signature is missing, malformed or wrong, the timestamp is more than five
minutes ahead or older than nine hours (Mailgun retries for 8 hours and may keep its
first timestamp), or the token was already used. Each token is used once, and is freed
again when the forward is not answered 200, so Mailgun's retry of the same request can
succeed. The key appears in no response, log line, stored row or export.

The workspace that receives the recipient address gets the mail, with the same
threading, attachment limits, automatic-mail classification, Suspended policy and
Closed-ticket handling as the other inbound doors. Received, repeated, Suspended and
Closed-ticket mail is answered 200, the only answer Mailgun accepts; an address no
workspace receives is answered 404 and Mailgun retries it. Sending and receiving are
separately configured while email is active: removing the signing key stops
Mailgun receiving. The explicit Off state withholds both sending and receiving
authority, including the signing key. See Deploy with outbound email off above.

Protocol references: [message sending](https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/messages/post-v3--domain-name--messages),
[domain sending keys](https://documentation.mailgun.com/docs/mailgun/user-manual/api-key-mgmt/rbac-mgmt)
and [regional endpoints](https://documentation.mailgun.com/docs/mailgun/api-reference/api-overview).

Preserve existing keys and owner data. Configure other optional mail/model inputs
through the supported runtime declaration and native workspace settings. Local
development needs no mail account: its development transport suppresses email
without storing it or sending externally. A live deployment with outbound email
requires a real sender; the explicit Off path above sends nothing.

```sh
rer deploy --dry-run
rer deploy --environment production
```

Default environment is production. Dry run validates the declaration and real
build locally without provider requests or credentials. Real deploy
builds, provisions, applies migrations, publishes and checks health in the owner
account. It is an external change requiring owner authorization. Release produces
source/artifacts with its existing `--repo` and `--output` arguments and never
pushes or deploys.
Inspect `rer describe` and per-command `--help` for other flags.

### Receiving mail that Amazon SES stores in S3

A company whose support address receives mail through Amazon SES can have that mail read from an S3 bucket and admitted as conversations. The reader is **off** until `LEGACY_MAIL_S3_BUCKET`, `LEGACY_MAIL_S3_PREFIX`, `LEGACY_MAIL_S3_MAILBOX`, `LEGACY_AWS_REGION`, `LEGACY_AWS_ACCESS_KEY_ID` and `LEGACY_AWS_SECRET_ACCESS_KEY` are all set; `LEGACY_MAIL_S3_REPLAY_PREFIX` is optional. With any required input missing it makes no request and writes nothing, so a release carrying it can be deployed before the bucket exists. What each input means, the receipt rule, the bucket policy that makes the SES prefix trustworthy, the read-only IAM policy and how mail is bound, judged and held are in [Receive mail that Amazon SES stores in S3](docs/email.md#receive-mail-that-amazon-ses-stores-in-s3).

Turn it on from the checkout that deployed the installation, with the inputs in your private `--env-file`. The key halves are runtime secrets, never plain variables. A deploy refuses a partial set and a malformed bucket, region, address or prefix. Nothing else changes, and a secret change makes one new Worker version from the live one without rebuilding, so the installation must already run this release first:

```sh
rer deploy --environment production --env-file <file> --set-secret LEGACY_MAIL_S3_BUCKET,LEGACY_MAIL_S3_PREFIX,LEGACY_MAIL_S3_REPLAY_PREFIX,LEGACY_MAIL_S3_MAILBOX,LEGACY_AWS_REGION,LEGACY_AWS_ACCESS_KEY_ID,LEGACY_AWS_SECRET_ACCESS_KEY
```

Set `LEGACY_MAIL_S3_MAILBOX` as the inbound address of the workspace that should receive the mail (**Settings → Email**). Mail that arrives first waits as `pending_mailbox` and is admitted within a minute of that address being set. Check **Settings → Email**, or `GET /api/management/projects/:projectId/email-settings`, for `legacyMailS3`.

Turn it off by removing the required inputs from the Worker; the optional replay prefix may go too. Receipts and everything already admitted stay, and nothing further is listed or read:

```sh
rer deploy --environment production --env-file <file> --unset-secret LEGACY_MAIL_S3_BUCKET,LEGACY_MAIL_S3_PREFIX,LEGACY_MAIL_S3_REPLAY_PREFIX,LEGACY_MAIL_S3_MAILBOX,LEGACY_AWS_REGION,LEGACY_AWS_ACCESS_KEY_ID,LEGACY_AWS_SECRET_ACCESS_KEY
```

Then remove the seven inputs from your `--env-file`. To rotate the key, put the new halves in the file and run `--set-secret LEGACY_AWS_ACCESS_KEY_ID,LEGACY_AWS_SECRET_ACCESS_KEY` alone.

### If setup fails at the R2 step

Enable R2 in the account, confirm permissions and inspect the deploy-kit failure
before resuming. Preserve existing resources and uncertain provider outcomes;
never automatically replay ambiguous work or switch resource targets to hide it.

### Claim your new installation

There is nothing to claim by hand. After a healthy deploy, `rer deploy` claims the
owner named by `OWNER_EMAIL` on the hosted app with the one-time `H2H_SETUP_TOKEN`
and then removes the token. It prints the address and a line such as
*Claimed the hosted owner (the OWNER_EMAIL already set on the Worker)*. Open that
address and sign in as the owner. With outbound email enabled, choose **Email me
a sign-in link** and open the message in that owner's mailbox. With
`MAIL_PROVIDER=none`, run the command printed by `rer deploy` with the deployment
credentials available. See [Sign in without mail](#sign-in-without-mail) for
credential inputs and explicit selectors. A native password already set also
works. Sign-in opens **Inbox**.
On the first deploy, pass the owner's display name with `--owner-name` if the
checkout has no saved owner name. A `workers.dev` website defaults to **My workspace**.
An explicitly chosen native workspace name takes precedence. You can set the
business website and name in **Settings → Workspace**. Running `rer deploy` again preserves the existing owner and workspace.

If you intend to send sign-in mail and it fails after the owner was claimed,
repair the sender using the
same Cloudflare credentials and checkout that deployed it. Supply the correct
private `MAIL_MODE=own`, `EMAIL_PROVIDER`, `EMAIL_FROM` and the selected provider key in an owned
0600 environment file, then run a full deployment:

```sh
rer deploy --environment production --env-file private-mail.env
```

Return to `/login` and request a new email link for the original owner. Changing
`OWNER_EMAIL` after claiming does not rename the native account. If the claimed
email was mistyped, an account owner with D1 edit access can first back up the
installation, then correct that user's `users.email` in the deployment's recorded
D1 database using Cloudflare's D1 console. Select the user by their existing email
and verify their `memberships.role` is `owner` before changing exactly that row;
preserve the user id, memberships and all other data. Then request a fresh link
to the corrected mailbox. This is account-admin recovery, not a public setup bypass.

The native `/setup` form with the private setup token is **recovery only**: use it
if the deploy could not claim the owner (for example the claim step was interrupted
before it removed the token). Keep the token out of URLs, logs and recordings. Claim
closes permanently and never bypasses tenant authority. See
[First-run setup](docs/SETUP-WORKFLOW.md).

### Start your agent when a customer writes

This is for a Zendesk or Freshdesk that you keep and an agent with
[a key that you made](docs/keep-your-desk.md#with-your-own-key-without-a-business). You can always ask that agent to look
yourself. If it should also start without you, turn on the timer that comes with HappyToHelp, on the computer where your
agent runs. It is off until you do. It works on a Mac or Linux, with Claude Code or Codex, and needs Node 20 or newer.
Ask your agent to look once yourself first. Check the address and replace `NAME` below with the exact
connection name in your client. For Codex add `--agent codex`. In the folder you deployed from, run

```sh
node scripts/desk-watch/main.mjs on --server NAME
node scripts/desk-watch/main.mjs status    # what it did last, and what is wrong
```

Each `on` needs `--server NAME` from 0.4.156. Repeat all desired options, even without cards or
notices. [After replacing a key](docs/keep-your-desk.md#replace-a-key), use its new connection name.
Check the client and name in `status`. Use `node scripts/desk-watch/main.mjs off` only to remove
the timer and forget its history.

- **What starts it.** A customer's message that HappyToHelp learnt of in the last 7 days and that has neither an answer nor a
  note. Each starts your agent once, and again only if that start failed. After five failed starts it is not tried again:
  [look yourself then](docs/keep-your-desk.md#when-five-starts-have-failed). Who already waited when you connected the desk
  starts nobody until they write again.
- **Job cards are optional.** With Claude Code, [choose individual reading tools](docs/keep-your-desk.md#let-your-agent-check-a-job-card)
  only after checking the service's permissions and who can see the information. First check your desk rules, `--words`
  and `CLAUDE.md` for older rules against reading cards or telling customers what their own cards record.
  You need both permissions. The timer never changes your rules. The timer can share
  a waiting ticket number with each selected tool. Your model can see the card. Codex cannot isolate this access.
  Run `on` without the card options to remove them and preserve history.
- **What it then works on can be more.** Without job cards or desktop notices the usual words send your agent through the list of known waits, older tickets too:
  up to 100, on tickets that the person who connected the desk can see. One start can leave several notes or none. The guide says
  [how to narrow that](docs/keep-your-desk.md#start-your-agent-only-when-a-customer-waits).
- **If someone writes while your agent works,** the timer checks again after a successful run. It can start your agent again
  for a new message. If your desk is slow to report it, the message can still wait until a later check.
- **What it costs.** Each start uses some of your Claude or Codex plan. A look that finds no new message starts nobody.
- **When your agent stays off.** While the computer is off or asleep, or while you **Pause agents** on `/agents`.
- **If HappyToHelp runs on this same computer,** it stays off after a restart until you start it. Adding `--app` lets the timer
  [bring it back](docs/keep-your-desk.md#bring-happytohelp-back-after-a-restart), unless you stopped it yourself.
  The app can respond to the timer before it reads your desk. If the timer brings it back and finds no work to start, it checks the
  queue once more after a short wait. A slow desk can still miss that check. Pause lets the app come back and keeps
  the agent from starting.
- **What it cannot do.** A **Look and work** key leaves private notes only. A person on your team sends every answer.

An existing timer keeps its program and connection until you update it. While agents are paused,
prepare the exact name and all the options you still want. When ready, resume agents, then run
`on --server NAME` with those options from the version you are using, even on return to 0.4.155.
Check `status`. The timer can start work immediately. Avoid the Claude Code setup command from
0.4.155 or earlier. [Keep working settings private](docs/keep-your-desk.md#replace-a-key).

On return to 0.4.153 [remove the card options](docs/keep-your-desk.md#let-your-agent-check-a-job-card) first and repeat `on` from that version. Before going back to 0.4.152, [take one file along](docs/keep-your-desk.md#if-you-go-back-to-04152). Do not run `off` first: the timer then forgets which messages
it already started your agent for.

### Remove a deployment

`rer deploy --environment NAME --remove --yes` removes the Worker, D1 database,
R2 bucket and queues that this environment's deploy record says rer created.
It removes uploaded attachments and other objects in the owned bucket, detaches
owned queue consumers and deletes the resources in one pass, then reads back that
each is gone. It touches nothing else. Run it again and it finds nothing to do.
Export what you need first: removal deletes the installation's data.

### What `/health` does and does not tell you

Every `/health` response includes `release: {version, sourceCommit}`. `version`
is the committed `package.json` release version, baked into the Worker bundle.
At build time, a managed copy takes `sourceCommit` from the schema-1
`rer-upstream.json` record's `commit` (the upstream release tag commit), rather
than either of its installation commits. A publisher checkout uses its Git HEAD.
A source archive without that record or its own Git history reports
`sourceCommit: null`; a direct source harness without a Vite build does too.
Malformed upstream provenance refuses the build instead of using installation
history. Rebuild after changing source or release metadata; requests never read
Git or the provenance file. These fields need no platform environment bindings.

The existing `ok` and `deployment: {sourceSha, fingerprint, versionId}` fields
retain rer deploy's binding-based comparison unchanged. Missing deployment
bindings remain null, even when the baked release source is known. Release
identity is available on the 503 response too; it does not imply healthy storage.

Health means the native Worker can reach D1 and R2. It does not qualify queues,
sockets, email delivery, provider access, custom domains, compliance or product
acceptance. Confirm those through their public flows on the intended installation.

### Finish a disposable hosted proof

Before provisioning, save a complete account inventory and a private owned
resource list for the authorized disposable run. Record the exact planned
Worker name, DB database name/ID, FILES bucket name, JOBS queue name/ID,
JOBS_DEAD_LETTER queue name/ID, and the derived CONVERSATIONS Durable Object
namespace name/ID for class `ConversationSocket` after upload. Get identities
from the deployment receipt and provider readback, rather than guessing names
from a prefix. Refuse collisions with pre-existing resources. Record the
Worker's schedules and queue consumers too. Retain this inventory and all
observations outside product source; never include tokens or customer content
in public evidence.

After observations are complete, stop the journey and any other producers.
Run the normal removal command for the disposable environment:

```sh
rer deploy --environment NAME --remove --yes
```

The command removes the recorded resources, including uploaded attachments.
Compare complete post-removal Worker, D1, R2, Queue and Durable Object namespace
inventories with the saved inventory. Confirm the owned names and IDs are absent,
including the derived namespace, and account for unrelated resources without
changing them. Keep removal output and readback outside product source. Incomplete
inventories are not teardown proof. Removal is destructive and applies only to
the explicitly authorized disposable installation; it is not an upgrade procedure.

## Optional features and their settings

Runtime allowlists live in `scripts/deployment/environment.mjs`; native secrets
remain private. Local settings changes need an explicit restart. For online
changes update the real declaration and private inputs, then use rer deploy.
Do not rotate encryption keys without migrating encrypted stored connections.

### Which settings matter for a small team

Most single-team installations only need a few rows of the table below:

- **AI replies:** one provider key, then an assistant chosen in the dashboard
  (see [Set up AI replies](README.md#set-up-ai-replies)).
- **Email, sending and receiving:** for invitations, password recovery and email
  conversations.
- **Customer widget:** set in the dashboard; nothing to configure here.

The rest are for specific needs. In the table, *Ensemble* is the AI library
HappyToHelp uses for replies; *training and evaluation* runs appear in the
dashboard as **Evaluation runs**; and *lead research* drafts outreach emails for
platform administrators (see [the integrations guide](src/modules/integrations/README.md#lead-outreach)).
*Project* is the name the configuration and API use for a workspace.

| Feature | Variables and other configuration | Secrets |
| --- | --- | --- |
| Owner access and sign-up | `APP_ORIGIN` (deployment derives it), `REGISTRATION_ENABLED`, optional `H2H_SETUP_OWNER_EMAIL` | `H2H_SETUP_TOKEN` (used once by `rer deploy` to claim the owner; `/setup` recovery only); optional `TURNSTILE_SECRET` |
| AI replies, assist, profiles and monitoring (Ensemble) | The installer's `AI_PROVIDER` answer (`openai`, `anthropic`, `google`, `deepseek`, `xai`, `openrouter` or `later`, the default) chooses which key to store at setup; models are selected in workspace and AI configuration (the dashboard's **AI** page); `CONTEXT_MODEL` for widget-triggered context work. Every new workspace's starter assistant answers visitors by itself once any provider key is installed, within `AI_DAILY_CEILINGS`; with none, new conversations stay with the team | Selected `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY`/`GEMINI_API_KEY`, `DEEPSEEK_API_KEY`, `XAI_API_KEY`, `OPENROUTER_API_KEY`; the key is optional at setup and never stored with `later` |
| Knowledge crawl and semantic search | `APIFY_CRAWLER_ACTOR_ID` (`apify~website-content-crawler`), `QDRANT_URL`, `KNOWLEDGE_EMBEDDING_MODEL` | `APIFY_TOKEN`, `QDRANT_API_KEY`, `OPENAI_API_KEY`. Website sources need none of these: without the two Apify values HappyToHelp reads up to 40 pages of a public site itself ([Website knowledge](docs/website-knowledge.md)). Keyword search needs none of these providers. |
| Help center import from another provider (Intercom or Freshdesk; Zendesk articles come through Move in's Zendesk connection) | Platform/subdomain and destination workspace chosen for each import | `INTERCOM_TOKEN` or `FRESHDESK_TOKEN` for the selected provider; Zendesk uses `INTEGRATION_ENCRYPTION_KEY` for its stored sign-in |
| Email, sending and receiving | `EMAIL_PROVIDER` (`resend`, `cloudflare`, `sendgrid` or `mailgun`), `EMAIL_ACCOUNT_ID` for Cloudflare, the Mailgun inputs (`MAILGUN_DOMAIN`, `MAILGUN_REGION`, `MAILGUN_SENDING_KEY`, and `MAILGUN_WEBHOOK_SIGNING_KEY` for receiving), optional `INBOUND_EMAIL_DOMAIN` (the domain new workspaces' reply mailboxes are created under; default `in.` plus the workspace's website host), workspace email settings; built-in inbound endpoints | `EMAIL_API_KEY`, `EMAIL_FROM` (the installation sender every new workspace uses until its own domain is verified), `INBOUND_EMAIL_TOKEN` (generated by local setup and deployed for inbound authentication; with it every new workspace gets a reply-by-email mailbox; provider domain routing and a webhook still need configuration) |
| Receive mail that Amazon SES stores in S3 | `LEGACY_MAIL_S3_BUCKET`, `LEGACY_MAIL_S3_PREFIX`, optional `LEGACY_MAIL_S3_REPLAY_PREFIX`, `LEGACY_MAIL_S3_MAILBOX`, `LEGACY_AWS_REGION`; off unless every required input is set (see [Receiving mail that Amazon SES stores in S3](#receiving-mail-that-amazon-ses-stores-in-s3)) | `LEGACY_AWS_ACCESS_KEY_ID`, `LEGACY_AWS_SECRET_ACCESS_KEY` (a key that can only list and get under the two prefixes) |
| Lead research and reviewed outreach | `LEAD_MODEL`; each lead is saved and reviewed before sending | `OPENAI_API_KEY`, selected email configuration |
| GitHub | `GITHUB_CLIENT_ID`, optionally `GITHUB_PROJECT_ID` for one fixed credential | `GITHUB_CLIENT_SECRET`, `INTEGRATION_ENCRYPTION_KEY`; optional `GITHUB_TOKEN` or JSON `GITHUB_TOKENS` map keyed by project ID |
| Brand image generation | Explicit `BRAND_IMAGE_MODEL`, `BRAND_IMAGE_SIZE`, `BRAND_IMAGE_QUALITY` | `OPENAI_API_KEY` |
| Signed-in website preview | `PREVIEW_ORIGIN` (separate custom domain); an owner or admin creates a scoped grant for a workspace | None; preview grants enforce scope, expiry and request limits |
| Customer widget | The workspace's widget key and exact allowed origin; installed on the website the owner chooses | None; never expose an operator token |
| Public request limits and daily AI ceilings | Optional JSON `RATE_LIMITS` and `AI_DAILY_CEILINGS` overriding any subset of the defaults (see [Limit public traffic and AI spending](#limit-public-traffic-and-ai-spending)) | None |
| Training and evaluation | Explicit model and budget per run; `TRAINING_PRICE_CEILINGS` bounds raw provider usage; local-only `ENABLE_SYNTHETIC_EVALUATION=true` to admit synthetic test cases | The selected model provider's credential |

### Sign-up and password recovery

Self-service sign-up (`/register`) and password recovery need the email
settings. Without them, `/register` shows that sign-up is closed, and
`/forgot-password` tells the visitor that the workspace owner must reset the
password. An owner with two-factor sign-in on can issue a teammate a one-hour
reset link with `POST /api/identity/password-reset` (`{"userId":…}`); it needs the
owner's own second factor within 15 minutes and is recorded in the security log.
A password belongs to the account, so the link is issued, and accepted, only while
that owner's workspace holds the account's sole membership and the account does
not administer the installation; otherwise the answer is `409`. An account that
belongs to more than one workspace is reset only after an owner of its other
workspace removes it there (`DELETE /api/management/projects/<workspace id>/agents/<user id>`),
and the same rule applies to an owner's two-factor reset. With the email settings
off, `/forgot-password` answers `503` for every account, so such an account has
no email route either, and `node scripts/hosted-signin.mjs` signs in only an owner
or an admin.

`REGISTRATION_ENABLED=true` turns on self-service sign-up at `/register`, where
anyone can create an account and their own workspaces on your installation. It
is off unless you set it, and it also needs email and `APP_ORIGIN`. An
installation for your own team doesn't need it: invite teammates from
**Settings → Team** instead. If you do turn it on, read the warning in
[Cap daily AI work](#cap-daily-ai-work) first.

### Notes on individual features

**Email.** Email setup, including the Cloudflare Email Sending prerequisites and SendGrid
Inbound Parse, is covered in [the integrations guide](src/modules/integrations/README.md).
Configure inbound email webhooks with the actual deployed URLs and the matching
`INBOUND_EMAIL_TOKEN`. The generated token authenticates inbound requests; it
cannot configure your provider's domain, mail forwarding or webhook. A provisioned
reply mailbox starts receiving only after you configure that routing.

A customer who types an email in the widget can receive operator replies there,
even while online and without a signed identity. Outbound sending needs a configured
sender, not an inbound token or reply mailbox. **Unverified** means the customer's
identity has not been signed by your server; it does not block replies to their
entered email address. For each reply, **Sent to email provider** means the provider
accepted the send; it does not confirm delivery to the customer's inbox. A provider
failure or unknown outcome remains visible and is not automatically replayed.
The local development transport reports `development`: it suppresses visitor and
teammate email, stores no messages and sends no external email.

**Import an existing help center.** Open Knowledge → Import. The form chooses the
provider and subdomain; the credentials come from the server secrets in the
table above.

**Website preview.** Preview must use a hostname separate from the application's origin. Never run
untrusted proxied pages under the origin where owners sign in.

**GitHub and stored connections.** `INTEGRATION_ENCRYPTION_KEY` is private installation configuration. Rer setup generates it; deployment reads it privately. Do not rotate it without migrating the encrypted stored connections. Configure
GitHub OAuth redirects with the actual deployed URLs.

**Work on a local computer.** Handing support work to a local computer additionally needs the local agent
(packaged separately from the Worker), a fresh device pairing and an explicit
delegated grant (see [the local agent guide](local-agent/README.md)). It never
runs as a Worker subprocess.

## Limit public traffic and AI spending

The widget key and allowed origin are public, and a client outside a browser can
send any `Origin`. So HappyToHelp limits visitor, registration and
workspace-creation requests with counters stored in D1 (the `abuse_counters`
table). You do not need a Cloudflare rate-limit binding. Full tables are in
[Limits and AI ceilings](docs/PUBLIC-LIMITS.md). In the setting names below,
`Project` means a workspace.

### What happens when a limit is reached

A refused request gets HTTP 429 with a `Retry-After` header and this body:

```
{"error": "<visitor-readable message>", "code": "rate_limited", "limit": "<name>", "retryAfter": <seconds>}
```

The widget shows the message and never resends the refused message on its own.
Signed-in workspace members are not limited on conversation, message or upload
routes.

### Change the request limits

`RATE_LIMITS` is a JSON object that overrides any subset of these defaults. Each
value must be a positive integer.

| Limit | Default |
| --- | --- |
| `widgetSessionsPerIpHour` | 30 |
| `widgetSessionsPerProjectHour` | 5000 |
| `conversationsPerContactHour` | 10 |
| `conversationsPerIpHour` | 30 |
| `conversationsPerProjectHour` | 5000 |
| `messagesPerConversationMinute` | 15 |
| `messagesPerContactHour` | 120 |
| `widgetEventsPerContactMinute` | 120 |
| `uploadsPerContactDay` | 30 |
| `uploadBytesPerContactDay` | 100000000 |
| `uploadsPerProjectDay` | 5000 |
| `uploadBytesPerProjectDay` | 5000000000 |
| `registrationsPerIpDay` | 5 |
| `projectsPerIpDay` | 10 |
| `projectsPerAccountDay` | 10 |
| `helpReadsPerIpMinute` | 300 |
| `helpReadsPerProjectMinute` | 20000 |
| `deviceAuthorizationsPerIpHour` | 20 |
| `deviceAuthorizationsPerInstallationHour` | 500 |
| `verificationMailsPerIpHour` | 30 |
| `verificationMailsPerRecipientHour` | 10 |
| `verificationMailsPerProjectHour` | 200 |
| `verificationMailsPerInstallationHour` | 1000 |
| `channelAutoRepliesPerConnectionHour` | 200 |
| `channelAutoRepliesPerInstallationHour` | 2000 |
| `voiceCallsPerNumberHour` | 200 |
| `voiceCallsPerInstallationHour` | 1000 |
| `brandImagesPerProjectDay` | 20 |
| `brandImagesPerInstallationDay` | 200 |
| `setupModelChecksPerProjectDay` | 30 |
| `setupModelChecksPerInstallationDay` | 300 |

Visitors behind one shared address (an office network or a mobile carrier) share
the per-address session and conversation limits. For audiences like that, raise
`widgetSessionsPerIpHour` and `conversationsPerIpHour`.

The `…PerProject…` ceilings cap what many changing client addresses can create
in one workspace: widget sessions (and the visitor contacts they create), new
conversations, and attachment count and bytes. The widget opens a session and a
conversation for each new visitor, so the hourly ceilings are the number of new
visitors a workspace can take per UTC hour; raise them if your site gets more.
Past a per-workspace ceiling, new visitors in that workspace see "This chat is
very busy right now" (or that attachments are unavailable) until the window
resets. Returning visitors keep their sessions and conversations, and other
workspaces are unaffected.

### Cap daily AI work

`AI_DAILY_CEILINGS` caps the automatic AI work that visitors can cause, per UTC
day. Values must be positive numbers; `spendUsdPerProject` may be fractional.

| Ceiling | Default | What it caps |
| --- | --- | --- |
| `repliesPerProject` | 200 | Automatic replies in one workspace |
| `spendUsdPerProject` | 10 | Estimated AI spend in one workspace, in US dollars |
| `repliesPerInstallation` | 2000 | Automatic replies across all workspaces in the installation |
| `contextRunsPerProject` | 500 | Context runs in one workspace |

Past a ceiling:

- Visitor messages are still saved and delivered to operators, but no automatic
  reply is generated until 00:00 UTC. The transcript shows
  **Automatic AI reply skipped**, and the skipped reply is never replayed.
- A visitor who explicitly asks the widget for a reply gets HTTP 429, with
  `Retry-After` set to the seconds until 00:00 UTC and a generic "assistant is
  not available" message. Only operators see which ceiling was reached and the
  workspace's spend.

The spend figure is an estimate based on the cost the provider reports for
completed rounds, so replies already in progress can overshoot it. Set spending
limits with your AI provider too. Workspace members can read the day's usage,
ceilings and reset time with
`GET /api/dashboard/projects/:projectId/ai-usage`.

Invalid values are rejected at deployment and make requests fail visibly at
runtime; they never silently remove a limit.

> [!WARNING]
> **Before you set `REGISTRATION_ENABLED=true`:** every self-registered
> workspace uses the installation's provider keys, so total automatic AI spend
> can reach the per-workspace ceiling times the number of workspaces. Only
> `repliesPerInstallation` caps the total. `registrationsPerIpDay`,
> `projectsPerIpDay` and `projectsPerAccountDay` only slow new sign-ups; they do
> not stop a sign-up campaign spread across many addresses. Before enabling
> registration, set `TURNSTILE_SECRET`, set `repliesPerInstallation` to a daily
> amount you are willing to pay, and set spending limits with your providers.

## Contact erasure

Use this when a customer asks you to remove their personal data. In
HappyToHelp, a *contact* is the record of a customer who has talked to you.
Owners and admins can erase a contact's personal data; operators cannot.

**From the dashboard:** open Contacts, select the contact, choose
**Erase personal data…** and type `ERASE` to confirm.

**From the API:**
`POST /api/management/projects/:projectId/contacts/:contactId/erase`

Erasure removes:

- the contact's name, email, identifier and metadata;
- its widget sessions;
- the content of messages in its conversations;
- attachments and their R2 objects;
- customer context and internal notes;
- AI and delegated-work text;
- imported bucket summaries;
- its address in the email delivery log;
- inbound email evidence (only the classifier's reasons remain);
- legacy import copies.

Conversations and message rows (ID, author role, revision, time) remain with
their content removed. A `contact_erasures` record, which does not identify the
contact, notes who erased it, when, and how much was removed. Running an
erasure again is safe and finishes one that was interrupted.

Keep in mind:

- The contact **Delete** button only hides and blocks a contact; it does not
  erase anything.
- Erase contacts **before** deleting a workspace. Deleting a workspace removes
  every membership, after which nobody can erase through the product.
- Erasure cannot reach data already sent to AI, email, GitHub or embedding
  providers or to paired computers, or D1 Time Travel backups (up to 30 days).

See [Personal data](docs/PRIVACY.md) for the full list of what is stored, sent
and erased.

## How automatic email is handled

Email that says a machine wrote it is added to the conversation transcript but
is never answered automatically. This covers:

- out-of-office and other autoresponder replies that carry a standard mark;
- bounces and delivery reports;
- mailings that carry both a bulk mark and one-click unsubscribe.

It does not reopen a Solved ticket, start a follow-up to a Closed one, count as a
customer turn or show as waiting. A standard delivery report about mail sent
from here joins that ticket as **Not delivered to** the address, with the mail
server's reason, and marks that exact message as bounced. A report that does not
return HappyToHelp's own mail stays in Suspended.

Other mailing-list and bulk mail, mail from a `no-reply` address and mail whose
subject starts with an autoresponder prefix may come from a person. It reopens
tickets and waits for a reply like any other mail, but gets no AI reply and no
automatic customer notice. So does an absence notice without a mark; an agent
can say that [nobody waits on it](docs/AGENT-DOOR.md#mail-nobody-waits-on).

An automatic message is labelled **automatic** in the dashboard. It requests no AI
reply and sends no operator or contact notification, both when it first arrives
and when the scheduler replays pending work. The classification is recorded
before the message is added and survives recovery and redelivery. Its reasons
appear in the message's `origin`, and owners and admins can read the stored
evidence with `GET /api/management/projects/:projectId/inbound-emails/:messageId`
(see [Inbound email recovery](docs/INBOUND-EMAIL-RECOVERY.md)).

- **Mail with no envelope sender is added as automatic**, under its `From`
  header. Customer identity always comes from the `From` header (verified by
  DKIM, DMARC or aligned SPF, otherwise labelled **unverified sender**; a
  possible forgery of a widget-verified customer, or mail the provider reported
  as failing, or with no usable From, gets its own **Unverified sender**
  conversation; an address only typed into the widget receives only answers sent
  through its notification's reply address), never
  from the envelope, so forwarding and bounce-address rewrites do not create
  contacts. See [Receive email](src/modules/integrations/README.md#receive-email).
- **If you use your own email gateway**, have it forward the optional
  `envelopeFrom`, `subject` and `headers` (an object) fields when it posts to
  `POST /api/integrations/email/inbound`. Without them, automatic mail arriving
  through the gateway may be treated as customer mail.
- **Outgoing notifications** sent through Resend or SendGrid carry
  `Auto-Submitted` (`auto-replied` for AI replies, `auto-generated` otherwise)
  and `X-Auto-Response-Suppress: All`, so other systems do not auto-reply to
  them. Cloudflare Email Sending does not carry these headers yet, because its
  allowed custom headers have not been verified.

This behavior is checked with local D1, provider fixtures and a locally built
Worker. No live mail loop has been exercised. The full rules are in
[Email and integrations](src/modules/integrations/README.md#out-of-office-replies-bounces-and-other-automatic-mail).

## Stop work on a paired computer

You can hand a conversation to the local agent on a paired computer. That work
runs only in the local agent on that computer, which is packaged separately and
never runs inside the Worker.

In short: revoking a computer (or the permission it works under, called a
*grant*) stops HappyToHelp from accepting more from it straight away, and you can
delegate the conversation again at once. But HappyToHelp can't see whether a run
already going on that computer actually stopped, so check the computer yourself.

The details, for reference:

- **What revoking affects.** Revoking a device also revokes the other devices
  under the same grant, and revoking a grant revokes every device it backs.
  Queued work is cancelled. Started work becomes `revoked`, with
  `delivery_state` `authority_revoked`, or `membership_lost` when a heartbeat
  finds that the operator has left the workspace. Work on other devices,
  including devices revoked earlier, is not touched, and the conversation can be
  delegated again straight away.
- **What you see.** The dashboard shows such work as
  **Authority revoked · local outcome unconfirmed**, or
  **Workspace access ended · local outcome unconfirmed** after membership loss.
  Check the paired computer yourself; only the device can report that it
  cancelled the work.
- **If the local agent reconnects.** A local agent that reconnects with the
  claim ID of a job that has since finished or been revoked gets no assignment
  (`data: null`), then claims fresh work under a new claim ID.
- **Follow-up effects after authority is lost.** If authority is lost before a
  completed report's follow-up effects (an internal note or a legacy reply) have
  run, the effect is `blocked` and the job records `delivery_state`
  `authorization_lost`; the report stays completed and is never reopened. A reply
  that fails delivery gets a `needs_review` receipt and `delivery_state`
  `review`, and the report is reopened for input only when no replacement
  delegation holds the conversation.
- **Retries.** The once-a-minute schedule retries each pending result effect on
  its own. A failing one is logged
  (`Local result effect recovery failed for job …`), stays pending for the next
  run, and does not stop the scheduled recoveries after it.
- **Imported delegations.** An import from the original HappyToHelp application
  (see [Import data from the original HappyToHelp service](#import-data-from-the-original-happytohelp-service))
  brings started delegations in as `revoked` with `delivery_state`
  `authority_revoked`, completed at the export time unless the export records a
  completion time, and queued ones as `cancelled` and `held`.

See [the local agent guide](local-agent/README.md) for pairing and revoking a
computer.


## Upgrade an existing installation

Back up the selected database, private FILES objects and configuration before
upgrading. Keep applied migration names and bytes immutable. Read RELEASE.json
for the revision's additive migration order and buyer recovery obligations.
Update source while preserving owner customizations and private settings, then
use the rer setup/build path locally or authorized rer deploy remotely before
serving updated code. Never reset as an upgrade mechanism.

Test restoration in separate resources before switching traffic. Retain private
Move in originals and journals, erasure fences, rating cycles/history, unknown
provenance, encrypted credentials/keys and uncertain delivery state together.
Imports and replay must not restore erased identities or send external work.
See [Updates and recovery](docs/INDEPENDENT-RELEASE.md).

### Upgrading from 0.3.x

0.3 ran on Node.js 26.8.1 or newer through `node scripts/install.mjs`,
`pnpm run setup -- --local` and Vite on port 5173. 0.4 runs on Node.js
**22.20.0** through `rer`; `pnpm run setup` and `pnpm run dev`
now call rer. Owners, passwords, members, pending invitations, workspaces,
appearance, contacts, conversations, attachments, articles and categories carry
over unchanged.

On your computer:

1. Stop the app with Ctrl+C in the installer or `pnpm run dev -- --foreground` terminal.
2. Back up local state and private settings outside the checkout:

   ```sh
   cp -a .wrangler/state ../happytohelp-0.3-state
   cp -p .dev.vars ../happytohelp-0.3.dev.vars
   ```

   Skip the second line if you have no `.dev.vars`. Keep both copies private.
3. Update to current public main and keep your own commits, for example
   `git fetch origin main && git merge origin/main`. Resolve conflicts only in files
   you changed.
4. Switch to Node.js 22.20.0 and run `pnpm install --frozen-lockfile`.
5. If `.dev.vars` sets `EMAIL_PROVIDER` to a real provider, setup refuses to
   replace it. Local development suppresses email without storage or sending.
   Move the `EMAIL_*` lines into your private backup and
   configure provider mail on your deployed installation instead.
6. Create `.seed/local-answers.json` as in
   [private setup answers](docs/INSTALLER.md#private-setup-answers), with your
   existing workspace name, widget website origin, colour, owner name and owner
   password. Then run setup with your existing owner email:

   ```sh
   rer setup --owner-email you@example.com --answers .seed/local-answers.json
   rer dev --foreground
   ```

   Setup applies `0110_move_in.sql` to `119_local_portability.sql` to the local
   database, reports **Existing owner and workspace preserved**, and adds this
   release's local settings after the lines already in `.dev.vars`, which stay
   unchanged. A different owner email is refused.
7. Open the address dev prints, normally `http://127.0.0.1:8787` rather than port
   5173. Open `RER_OPEN` for automatic local owner entry; your existing native
   password remains valid. Sessions from the old address do not carry over.
   Pending invitation and password-reset links point at the old address; use **Copy link** on a pending invitation to
   issue a fresh one.

On Cloudflare, back up the D1 database, every R2 object with its metadata and
your Worker secrets, including `INTEGRATION_ENCRYPTION_KEY`, as in
[Back up your data](docs/INDEPENDENT-RELEASE.md#back-up-your-data). Then run
`rer deploy --dry-run` and
`rer deploy --environment production`, which applies the
migrations before publishing. This release's upgrade evidence covers local
installations; a hosted upgrade is not part of it.

To go back, stop 0.4, check out your 0.3 commit and restore both copies:
replace `.wrangler/state` with `../happytohelp-0.3-state` and `.dev.vars` with
`../happytohelp-0.3.dev.vars`. Never run 0.3 against a database migrated by 0.4.
The local state copy and rer archives include Durable Object storage; a raw
D1/R2 backup does not.

From 0.4 on, Move in keeps private import originals in R2 and their journals in
D1. Back up and restore them together, with the encryption key, so resume and
undo can verify original bytes.

## Import data from the original HappyToHelp service

### HappyToHelp export package

In **Settings → Workspace → Move in**, choose **HappyToHelp (the original service)**. The Business Move in link at `/app/move-in` opens this section in your current workspace, continuing after password sign-in and any required second factor. Without a selected workspace, choose or create one on the existing Projects page, then reopen the Business link.

Choose the flat chunked export folder produced by `scripts/export-legacy.mjs`, including `manifest.json`, row chunks, context parts and attachment files. You can choose the same files individually instead. Review the source and destination workspace IDs and manifest fingerprint before uploading. AI usage history (`ai_usages`) is omitted by default and its row count remains visible; required context is always included.

This door accepts a manifest up to 2 MiB, JSON parts up to 4 MiB, attachment objects up to 16 MiB and at most 20,000 file descriptors. Prefer new exports with 1 MiB JSON parts. Larger parts require a fresh export. Nested, duplicate and unlisted filenames, changed bytes, wrong sizes/counts and credential-bearing rows are refused. Keep the original manifest bytes: their SHA-256 identifies the package.

**Upload package** sends one file at a time. Uploading retains private immutable files only; it creates no imported history, journals or background import work. After interruption or reload, reselect the same folder and choose **Continue upload**. Status checks every required file pagewise and uploads only missing files; accepted files cannot be replaced.

When all required files are present, **Import history** approves that exact manifest fingerprint. The separately installed import runner supplies Stop, Resume and the result table. A missing runner is shown as unavailable, never as a completed import. Results distinguish package, omitted, required and imported rows, attachment checksums and work-count changes. **Copy result note** supplies counts for the Business step.

Different workspace IDs require an adoption approval door before import; that door is not part of this uploader. This uploader never remaps rows, creates a workspace or grants membership. New staging-package custody still needs verified erasure integration before real customer remote use. This round qualifies synthetic local upload only; it does not establish a fresh platform installation or end-to-end migration.

### Command-line import

This open-source project is a new edition of the original HappyToHelp
application. If you have an export of your data from that original service, you
can bring it into a local installation. If you are starting fresh, you can skip
this section.

1. Plan the import without writing anything:

   ```sh
   node scripts/import-legacy.mjs --file /absolute/export.json
   ```

2. Import into the migrated local D1/R2 state by adding `--apply` (and,
   optionally, `--persist-to .wrangler/state`, which is the default):

   ```sh
   node scripts/import-legacy.mjs --file /absolute/export.json --apply
   ```

The importer runs locally only and never reads a production database. Use a
consistent export with exact IDs, decimal money and the original object
bytes/hashes kept; see `src/modules/legacy-import/README.md`.

**How imports behave:**

- Imports resume using the export file's SHA and a receipt for each row; they
  are not atomic across the whole database.
- Running the same export again skips rows already committed, and conflicting
  rows or objects stop the import without overwriting anything.
- Inspect `legacy_import_rows`, the run records and `legacy_import_holds`.
  Rows kept only as an archive do not mean the matching feature is live.
- Historical financial rows remain read-only records, and ambiguous generation,
  training or provider work needs reconciling before any new provider attempt.
- No imported session, password token or device grant is trusted as authority.

## Measure local usage and costs

These docs don't give a typical monthly bill, because hosted costs haven't been
measured. What there is: a meter you can run on your own computer to see how
much work typical conversations cause.

The [local usage guide](docs/usage/README.md) describes the opt-in meter and its
synthetic test input. It runs three visitor messages, two owner replies, a 1 MiB
upload/download and a socket reconnect/replay against the locally built Worker.
Run it on the exact build you are evaluating when you need current
measurements.

What the measurements cannot tell you:

- Local wall time, SQLite size and partial D1 metadata do not establish hosted
  CPU, total row usage, Durable Object duration/storage or billing.
- Missing values stay unknown, including AI usage when no configured provider
  ran.

The summary reports setup, static assets, scheduled recovery and individual
conversation workloads separately. Its dated price assumptions and 30-day
retention scenario are examples, not current quotes, total bills or automatic
expiry in the product. Get actual hosted metrics and current provider prices
before you budget.

`pnpm run test:usage` prepares generated migrations and runs the saved usage
summary regression plus real local request-limit checks. These keep the
429/`Retry-After` refusals and the workspace and installation daily AI ceilings
working without calling a provider. Configured limits are guards, not measured
capacity.


## What has and has not been verified

Results belong to the exact source tested. Local native/browser and fixture
checks do not establish a hosted installation or real model/mail/Slack acceptance.
Version 0.4.119 was installed new on Cloudflare once with email off, on 22 December
2026, by an agent new to HappyToHelp. Hosted operating costs and paid execution
remain unqualified.
Accessibility is **FAIL / confirmed owner HOLD** and full portable-storage
fidelity (Base-data equivalence) remains held. rer archives carry Durable Object
storage with a digest; a raw D1/R2 backup does not.
[HANDOVER.md](HANDOVER.md#acceptance-boundaries) records current limits.

## For developers and maintainers

### Check that everything works

```sh
rer check --profile first-party
rer verify
```

Verify runs the real build, typecheck, selected module tests, native runtime,
command journey, workflow checks and source checks. Internal `verify:app` is a
nonrecursive adapter target. Locally run only touched tests and `pnpm run typecheck`;
full verification/browser runs belong on the designated remote runner and CI.
Refresh the source lock with `pnpm run source:lock` and check it with
`pnpm run source:check`. Inspect the source graph with `pnpm run source:inspect`.

### Change the database schema

Add an immutable migration in its owning module. `scripts/migrations.mjs` collects
selected migrations for the real build/setup/transfer paths. Prove upgrade and
prior-data custody through native D1/R2 flows; never edit applied SQL.

### Local owner entry and email

`rer dev` uses a local-only native identity wrapper. After `RER_READY`, open the
private `RER_OPEN` address to enter as the real owner. It exchanges a per-checkout
fragment key for a gate cookie before issuing a native dev session. The key and
session are required together, and neither the wrapper nor its bindings belongs
in deployed output. Native passwords, prior accounts, tenant checks and roles
are retained. Preview serves production output. Its private `RER_OPEN` link
exchanges a single-use grant for the native setup owner's session. The grant
expires within 15 minutes. For ordinary password sign-in, open `/login`.

Trusted local setup selects the development email transport. Visitor and teammate
mail is validated and suppressed with status `development`, without storage,
a viewer or external sending. Production requires its configured provider;
missing credentials and uncertain sends remain explicit failures. Native hosted
magic links require a single-use confirmation POST; scanner GETs do not consume
them. Keep entry URLs, message contents, cookies and sign-in tokens private.

### Security headers

Preserve the native CSP, scoped preview origin, frame protections, content-type
and cache policies, and origin/permission checks. Provider and customer content
is untrusted. Keep secrets out of assets, build metadata and source archives.

### License, source tools and reproducible builds

Keep asset provenance and third-party notices with selected source. The
[authoring guide](docs/AUTHORING.md) describes exact Base copies and source graph
checks. Reproducible artifact and prior-data checks have their own public paths;
a source lock is not product or provider acceptance.

### Operating description before installation

The operating declaration is available in `OPERATIONS.json`. The current pinned global `rer` launcher bootstraps the checkout’s locked dependencies before it dispatches `rer describe`, including in a fresh clone. NATIVE-001’s before-dependency inspection point remains blocked on a Base launcher change. Published rer 0.2.79 has the same ordering. A successful description after bootstrap does not establish dependency-free inspection.

## Business cutover activity read

`POST /api/rer/cutover-status` accepts only `{ "since": "<ISO timestamp>" }`
and returns the status object directly: `created_since` contains `conversations`
and `messages`, `events_since` counts retained `conversation_outbox` message
events committed strictly after `since`, and `last_event_at` is the latest retained
event's ISO timestamp (or null). Counts cover only the native workspace linked in
`h2h_business_project`. Only events whose message and conversation remain stored
count; content erasure retains transcript skeletons and their aggregate counts.
An outbox event counts once regardless of delivery or retry. Imported messages without an
outbox event contribute only to their honestly timestamped creation counts.

This read requires a Base-verified ES256 RER grant with action `cutover-status`,
the configured owner-claim issuer, public keys, installation and app origin, and
the current linked native owner's email. Missing/conflicting trust or a missing,
deleted or suspended linked workspace refuses the read. Import grants and native
session tokens do not authorize it. Base permits repeat reads within the grant's
short lifetime without recording a nonce. The route writes nothing, initiates no
provider work, and sends `Cache-Control: no-store`.

Opening a widget page alone creates no general durable event. Business can check
real message activity here; a page-open-only check still needs separately agreed
widget instrumentation. Real Business linkage, owner-claim release evidence and
minted grants remain the Business installation's responsibility. This endpoint
does not switch widgets, approve a cutover or deploy a release.

## Managed conversation mail v1

The application declares its RER relay capability with `mail.providers: ["rer"]` and `H2H_RER_MAIL_VERSION=1`. When the installation explicitly chooses RER, routing is assigned by the platform through `MAIL_PROVIDER`, `MAIL_FROM`, `MAIL_RELAY_URL`, `RER_MAILBOX_ID`, `RER_MAIL_ADDRESS` and `RER_MAIL_CONTROL_URL`. Keep `MAIL_API_KEY`, `RER_MAIL_INGRESS_KEY`, `INBOUND_EMAIL_TOKEN` and the existing `INTEGRATION_ENCRYPTION_KEY` private. They are application authority/data keys; no provider credential is requested for the RER choice. The own-provider choice uses `EMAIL_*` and the selected provider's inputs, including `MAILGUN_*` for Mailgun. Off withholds provider sending and Mailgun receiving credentials, even when values remain saved; see the [state table](docs/email.md#installation-email-choice).

Migration 249 retains mailbox bindings, an idempotent control outbox, encrypted MIME object references and redacted command/thread receipts. Provisioning seeds the reserved default in the workspace transaction and binds it after commit. The native queue/schedule retries control work with bounded backoff, surfaces conflicts, refreshes route status and retires deleted workspaces. A new installation cannot choose a mailbox owned by another installation; platform enforcement and live qualification remain required.

The frozen transport signs `POST`, the ingress path, canonical metadata and the exact MIME bytes with HMAC-SHA256. Metadata includes protocol version, delivery/mailbox/workspace identities, generation, envelope, provider verdict, timestamp and body SHA-256. The app rejects stale, tampered or foreign requests and stores content before acknowledgment. Retrying a delivery keeps its identity. Never route this through the bearer JSON gateway as a substitute for sender authentication.

HTTP 202 records provider acceptance only. Native outbound commands never replay failed, sending or uncertain attempts. One refusal is held instead: a conversation notification (a scheduled reply’s included) or a problem reply refused at authenticate with `mail_credential_revoked` or `mail_credential_required` (a `MAIL_API_KEY` rotation before the rebuilt release serves traffic) has no relay send row, so it stays pending and the conversation outbox resends the same command, with the same `messageKey`, using the key the running release holds. About an hour after the first refusal it fails as an unavailable authority. The scheduled reply or problem attempt then records the resend’s or the failure’s outcome. Other mail is not held. An authorized reconciliation reads `send/:messageKey`; it never posts another send. During disconnect/leave, platform revocation remains responsible for its durable authority boundary. Hosted complete export and the real-mail gate remain pending; this change does not promote PORTABILITY-001 or MAIL-001. See [support email](docs/email.md#managed-email).


### Legacy package adoption and source custody (v2)

New installed-app package uploads use the v2 custody registry. The original
manifest and exporter ordinal filenames stay unchanged. The original native
installation owner reviews the setup and source workspace IDs in Move in,
explicitly approves that exact fingerprint with a recent sign-in proof, then
starts bounded preflight. An existing destination without this package's
adoption provenance conflicts even when its fields look equal. Missing native
owner binding or schema refuses; a workspace admin or Business credential does
not substitute for the original native owner.

The source ID becomes a separate historical workspace. Setup, native accounts
and the Business workspace link stay intact. Only the approving native owner
receives a new membership. Source people and memberships are archived history;
old roles, matching email addresses and original staff IDs grant no access.
Normal native invitations remain the later access door.

Source originals are private and have no download entitlement. Upload, paused,
stopped and completed-source windows are at most 24 hours; committed progress
is bounded by seven days from first admission. Polling never extends retention.
Erasure invalidates the whole package across setup/source/destination scopes,
including before start, and cleanup proceeds without the importing session or
an active workspace. A source cleanup failure remains pending erasure. Same-SHA
closure is terminal, and any erasure or unfinished erasure lease prevents a
fresh legacy package in that scope. Canonical history for other contacts stays.
Results distinguish historical verification from current source status and
resume availability. Installation-wide work diagnostics are visible only to
the original installation owner.

Existing v1 artifacts retain their synthetic interpretation; they cannot gain
historical-adoption authority merely through a Worker update. Real customer
remote source remains held for combined ordering/restart/browser qualification,
the independent lane gate, signed migration-before-Worker delivery and the
fleet's COMPLETE publication scan. This integration is not release, deployment,
mail activation, production import or cutover authorization.

### Retiring old synthetic importer v1 staging

After the normal backup, install `331_legacy_cleanup_seeding.sql` followed by
`332_legacy_cleanup_inventory_lazy.sql` before serving this Worker; keep the prior Worker stopped during upgrade. Migration 330 remains
reserved for platform recovery. The bounded inventory and cleanup queue retire
old synthetic pre-start prefixes without upgrading them to v2. For a known
package, the first installation owner may use the step-up-protected
`POST /api/move-in/projects/:setupProjectId/legacy-import/:sha/cleanup-v1` door
with `{}`. It is terminal source cleanup, not native-history undo. Contact erasure
uses the same durable seed/purge cursors and returns `source_cleanup_pending`
until all coordinates are registered and purged. Unreadable/orphaned manifests
remain pending; do not bypass the completion guard or reclassify customer bytes
as synthetic. Migration 332 preserves empty native restore targets by removing
only an untouched inventory marker when no package or run exists. Discovery
creates missing inventory lazily; missing state still means cleanup is pending.
Existing cursors remain intact. No customer enablement or account backfill follows
from cleanup.

Fresh owner setup now records counts before provisioning as the original
installation work baseline. Existing installations are not backfilled. Import
baseline, work delta and samples remain distinct, and only the original first
owner can read installation-wide diagnostics.

# HappyToHelp 0.4.75

HappyToHelp now deploys isolated, the route shared hosting requires for code its operator did not write. A plain `rer deploy` from the checkout offers the isolated route and prints the private deploy folder it needs, and the isolated controller's dry run accepts this release's declarations and deploy hook (the build itself needs Docker). The deploy hook is rer's own `ownerDeploy`, the same for an isolated and an operator-trusted deploy, so HappyToHelp's own deploy step and its deploy-time mail policy are gone. What they did now comes from settings declared in `deploy.json` and from the Worker when it starts. See [Isolated deploy](docs/INSTALLER.md#isolated-deploy).

Mail is chosen with `MAIL_PROVIDER` in the private settings file: `none`; a Business's relay sender (`MAIL_PROVIDER=rer` with `MAIL_FROM`, `MAIL_RELAY_URL` and `MAIL_API_KEY`); or `resend`, `sendgrid` or `cloudflare`, with the sender and key under Base's names (`MAIL_FROM`, `MAIL_API_KEY`) or HappyToHelp's (`EMAIL_FROM`, `EMAIL_API_KEY`). Relay mail without an assigned conversation mailbox now starts owner-only, so a Business's relay sender reaches a hosted HappyToHelp as settings alone, with or without `MAIL_RECIPIENTS=owner`. rer checks sign-in mail itself: away from a Business, a deploy that names no way to send is refused (choose `MAIL_PROVIDER=none` for mail off), and so is a deploy whose only provider is Mailgun until rer accepts Mailgun. Switching a Worker from the relay to a Business mailbox is the one `rer deploy --set-secret` step rer names. No setup manifest generates a managed mail key any more, so an isolated deploy never binds a made-up one.

A custom public address, `H2H_PUBLIC_ORIGIN`, is now a setting the Worker holds and applies when it starts. It stays until removed with `--unset-secret H2H_PUBLIC_ORIGIN`. A value that is not an exact HTTPS origin makes the Worker answer every request with a 503 that names the setting. Company answers saved in a local trial (workspace name, welcome message) are no longer copied into a hosted deploy; set them in the workspace after signing in.

A support-draft poll no longer reads more of a workspace's history each time the installing agent asks for work. The poll's search for waiting requests started from every customer message the workspace has ever kept, so on a workspace with a long history it read rows in proportion to that history. It now starts from open tickets and reads their waiting set in one page, so what it reads follows the number of requests waiting for the team. On a synthetic workspace, a poll with 10 waiting requests and 1,000 solved ones read about 700 rows instead of 4,700, and a poll with 200 waiting requests read about 4,100 instead of 25,800. The support specialist's waiting-conversation search uses the same query.

### Upgrading from 0.4.74

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying: `MAIL_PROVIDER=none`, `MAIL_PROVIDER=rer` with the relay or mailbox settings and keys it already uses, or `MAIL_PROVIDER=resend`, `sendgrid` or `cloudflare` with the sender and key it already uses (either `MAIL_FROM` and `MAIL_API_KEY` or `EMAIL_FROM` and `EMAIL_API_KEY`). An installation on Mailgun stays on 0.4.74 until rer accepts Mailgun, or moves to another provider first. Keep `H2H_PUBLIC_ORIGIN` in the file if the installation uses a custom address.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

To move an installation deployed in operator-trusted mode to the isolated route, make the private deploy folder that a plain `rer deploy` prints, and copy the deploying checkout's `.rer/deploy/<environment>.json` and `.rer/deploy/<environment>.secrets.env` into that folder's `.rer/deploy/` (0600) before the first isolated deploy. rer refuses to replace kept keys it does not hold (reasoned: no installation was moved).

Open Settings → Email and check the mail state, sign in as the owner, and check the existing conversations and drafts.

### Returning to 0.4.74

Pause draft work and reconcile any in-flight draft call. Restore the recorded 0.4.74 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.74 source for any dry run. This release adds no migration and changes no stored row. A 0.4.74 deploy reads `H2H_PUBLIC_ORIGIN` and its mail choice from the private settings file, as before. A Worker that sends through the owner-only relay needs `MAIL_RECIPIENTS=owner` in that file under 0.4.74, which does not start relay mail owner-only by itself. Confirm the owner can sign in and check the existing conversations, drafts and delivery count before resuming (reasoned: no return from 0.4.75 to 0.4.74 was run).

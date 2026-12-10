# HappyToHelp 0.4.76

A Business's HappyToHelp now binds its conversation mailbox. With the Business's `mail.mailbox` answer in the private settings file, `rer deploy` now binds `MAIL_MODE`, `H2H_RER_MAIL_VERSION`, `RER_MAILBOX_ID`, `RER_MAIL_ADDRESS` and `RER_MAIL_CONTROL_URL` beside the settings and keys it already bound (`MAIL_RECIPIENTS`, `RER_MAIL_INGRESS_KEY` and the relay sender). Under 0.4.75 the deploy left these five out without a word, because `deploy.json` did not declare them, so the Worker never learned its mailbox, its scheduled check never bound the workspace and the address stayed reserved. Each is declared optional, with the same empty public default the checkout's own `wrangler.jsonc` gives it (`H2H_RER_MAIL_VERSION` defaults to `1`): an installation without a mailbox is asked for nothing new and its Worker behaves as before.

### Upgrading from 0.4.75

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.75. A Business installation whose mailbox stayed reserved under 0.4.75 puts the whole `mail.mailbox` answer in that file: its nine settings (`MAIL_MODE`, `MAIL_PROVIDER`, `MAIL_FROM`, `MAIL_RELAY_URL`, `MAIL_RECIPIENTS`, `H2H_RER_MAIL_VERSION`, `RER_MAILBOX_ID`, `RER_MAIL_ADDRESS`, `RER_MAIL_CONTROL_URL`) and both keys (`MAIL_API_KEY`, `RER_MAIL_INGRESS_KEY`).

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings: with a mailbox answer the secret list now names the five mailbox settings. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

If rer then names one `rer deploy --set-secret` step to switch the Worker to the mailbox, run it as printed. Within a few minutes the Worker's scheduled check binds the workspace and the mailbox turns active in the Business (exercised once on a test company: 0.4.75 with the five settings bound by hand, then the one `--set-secret` step; the route was active about a minute later).

Open Settings → Email and check the mail state, sign in as the owner, and check the existing conversations and drafts.

### Returning to 0.4.75

Restore the recorded 0.4.75 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.75 source for any dry run. This release adds no migration and changes no stored row. A 0.4.75 deploy does not bind the five mailbox settings; if the Worker no longer holds `RER_MAILBOX_ID`, HappyToHelp sends to the owner only and customer replies stop until the mailbox settings are bound again. Confirm the owner can sign in and check the existing conversations and drafts before resuming (reasoned: no return from 0.4.76 to 0.4.75 was run).

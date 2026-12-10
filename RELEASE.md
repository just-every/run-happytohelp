# HappyToHelp 0.4.83

A company's own agent can now stage a legacy HappyToHelp package itself, so moving in an older workspace's history needs no owner action. `happytohelp.import.legacy.stage` puts one file of the package into the workspace's private custody per call: `manifest.json` first, then each file it lists. A file goes inline as base64 up to 64 KiB, or as raw bytes with `PUT /api/rer/agent-import/legacy/<manifestSha256>/<file>` and the agent door's own bearer, up to 2 MiB for the manifest, 4 MiB for a rows or context file and 16 MiB for an object. Each file passes the checks the owner's upload under Move in applies: its digest and size against the manifest, one source workspace, row counts and the source secret policy. AI usage history stays omitted. The policy and its audit see only each file's name and digest, and each newly held file is recorded as the agent's operation. Staging approves nothing: review, approve, start and result work as in 0.4.82. The tool needs the `happytohelp.import` scope and the Business import door (`RER_IMPORT_DOOR=on`). Bytes that differ from the package, a caller without the scope, another Business and a revoked consent each leave nothing in custody. The owner's own upload under Move in is unchanged. See [Move in your support history](docs/moving-in.md#business-import-door).

A workspace set up on Run Edit Run's hosting now takes the name, website, colour and welcome message given in setup's answers. `rer deploy --answers` bound none of them, because the deploy declaration did not list them, so the owner claim named the workspace from its workers.dev address and its help center read "My workspace". The declaration now binds `WORKSPACE_NAME`, `OWNER_NAME`, `WIDGET_ORIGIN`, `PRIMARY_COLOR` and `WELCOME_MESSAGE` when they are answered, and a company name that a deploy writes into `src/first-run.json` names the workspace when no name is answered. They apply only at the first owner claim: an existing workspace, including one its owner renamed, keeps its name. The one-time read of the company's website no longer reads the installation's own address, which had renamed a fallback-named workspace after its own help center ("My workspace Help Center").

The operator guide now gives the one `rer deploy --set-secret` step for a roll that adds the company mailbox to an installation first set up with the owner-only relay. Until it runs, the Worker keeps the relay's settings and replies stay owner-only. See [A roll that adds the company mailbox](OPERATIONS.md#a-roll-that-adds-the-company-mailbox).

### Upgrading from 0.4.82

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.82. A Business installation with a company mailbox keeps the whole `mail.mailbox` answer in that file: its nine settings and both keys. A Business-linked installation whose agent will move history in keeps `RER_IMPORT_DOOR=on` there.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings. The secret list gains five optional inputs, `WORKSPACE_NAME`, `OWNER_NAME`, `WIDGET_ORIGIN`, `PRIMARY_COLOR` and `WELCOME_MESSAGE`; a deploy without `--answers` binds none of them, and an installed workspace never reads them again. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

If the Worker was first installed with Run Edit Run's owner-only relay and the settings file now holds the company mailbox, the deploy keeps the relay's settings and says "this Worker keeps the … it holds". Then run one more deploy with the same file, environment, trust and grant:

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive --set-secret MAIL_PROVIDER,MAIL_FROM,MAIL_RELAY_URL,MAIL_API_KEY,MAIL_MODE,MAIL_RECIPIENTS,H2H_RER_MAIL_VERSION,RER_MAILBOX_ID,RER_MAIL_ADDRESS,RER_MAIL_CONTROL_URL,RER_MAIL_INGRESS_KEY
```

Add `TEXT_RELAY_URL,MAIL_SUBSCRIBE_SITE_KEY` to the list when the file holds them; rer refuses a shorter list, changes nothing and prints the complete one. On Run Edit Run's hosting, run it as `rer business run --grant <grant> -- rer deploy …`, like the roll. Do not call `mail.mailbox` again: a new call rotates both keys. Within a few minutes `happytohelp.integrations.read` answers `email.is_enabled` 1.

Sign in as the owner and check the existing conversations, Settings and Move in. One new tool appears in the agent door, `happytohelp.import.legacy.stage`, under the existing `happytohelp.import` scope; an adopted policy classifies it as `standard`. Existing grants and policies are unchanged.

### Returning to 0.4.82

Restore the recorded 0.4.82 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.82 source for any dry run. This release adds no migration and changes no stored row shape. Files an agent staged stay in custody like a package the owner staged; under 0.4.82 the agent can still review, approve, start and follow it, and the owner can finish staging it under Move in. `happytohelp.import.legacy.stage` leaves the agent door, and calls to it are refused as an unknown tool. A workspace keeps the name its claim gave it. Confirm the owner can sign in and check the existing conversations and Settings before resuming agent work (reasoned: no return from 0.4.83 to 0.4.82 was run).

# HappyToHelp 0.4.80

A company's conversation mailbox now binds even when Run Edit Run's mailbox control is unreachable for a while or refuses the Worker while a deploy settles. Before, a bind that met any error other than an assignment conflict stopped for good after eight attempts, about eight minutes, and neither the cron nor a redeploy ran it again. The mailbox stayed reserved and customer mail never routed to the workspace. Now such a bind keeps retrying, backing off to once an hour, until the control accepts it. A bind that an earlier release stopped is taken up by the first scheduled pass after the upgrade, with no Retry to press. The outbox row records the control's own error, and the Worker logs it. An assignment conflict still waits for Run Edit Run.

### Upgrading from 0.4.79

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration. Its first scheduled pass sets a mailbox bind that an earlier release stopped back to pending, and changes no other stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.79. A Business installation with a company mailbox keeps the whole `mail.mailbox` answer in that file: its nine settings and both keys.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings; this release changes none of them. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Sign in as the owner and open Settings → Email. A company mailbox that stayed reserved, or that showed it could not be activated, turns active within a few minutes of the upgrade once the control accepts the bind. If it does not, the error on its row in `rer_mailbox_outbox` names the control's answer.

### Returning to 0.4.79

Restore the recorded 0.4.79 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.79 source for any dry run. This release adds no migration and changes no stored row shape. Under 0.4.79 a bind that is still retrying stops for good after its eighth attempt again, and the owner's Retry in Settings → Email runs it once more.

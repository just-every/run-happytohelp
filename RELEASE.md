# HappyToHelp 0.4.76

The hosted deploy dry run now shows supplied relay mail settings under secret bindings. An omitted optional input appears under public bindings when the upload uses its declared public default. The report covers the local deployment plan. Existing Worker secrets still require a provider check.

### Upgrading from 0.4.75

Back up the installation and verify an archive restore separately. Record the serving Worker, bindings and import setting. Keep the same D1, R2, encryption keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.199. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials.

Set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists. Compare the lists with the recorded Worker bindings. The dry run leaves existing secrets and remote readiness unchecked. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Check the existing owner, conversations and drafts. For a Business with a conversation mailbox, verify the assigned mailbox and return route in Settings → Email.

### Returning to 0.4.75

Use the recorded 0.4.75 source for the dry run. If you also uploaded 0.4.76, restore the recorded 0.4.75 Worker version and bindings together on the same D1 and R2. Preserve the migration ledger, private settings and installer signer. Check the existing owner, conversations and drafts before resuming.

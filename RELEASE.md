# HappyToHelp 0.4.74

The one-time sign-in command printed by `rer deploy` for a hosted installation with mail off now runs as printed. It selects the checkout’s sole app deployment and the sole owner across its live workspaces. If either choice is ambiguous, use `--environment` to name the deployment or `--email` or `--project` to select the sign-in account. Missing matches and blank selector values produce an error before a link is issued.

### Upgrading from 0.4.73

Back up the installation and verify an archive restore separately. Record the serving Worker, bindings and import setting. Keep the same D1, R2, encryption keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.199. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials.

Set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice and required inputs. The dry run leaves remote bindings and readiness unchecked. For the authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Check the existing owner, conversations and drafts. With mail off, run `node scripts/hosted-signin.mjs` from the deploying checkout with the deployment credentials in the process environment. Use explicit selectors if the checkout has several app deployments or the installation has several workspace owners. Keep the one-time link private.

### Returning to 0.4.73

Redeploy the recorded 0.4.73 release with the same bindings and private settings. Keep the migration ledger intact. Check the existing owner, conversations and drafts. With mail off, use the 0.4.73 sign-in command with explicit `--environment` and `--email` or `--project` values.

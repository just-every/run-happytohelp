# HappyToHelp 0.4.72

On a self-hosted installation, the installer can now use the verified Business owner claim to obtain its draft grant and prepare a private, unsent reply. The installer must sign the grant request with its configured key. On managed hosting, the installation ID must still match the claim.

### Upgrading from 0.4.69

Back up the installation and verify an archive restore separately. Record the serving Worker, bindings and import setting. Keep the same D1, R2, encryption keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.199. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice and required inputs. The dry run leaves remote bindings and readiness unchecked. For the authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Check the existing owner, conversations and drafts, and confirm the import setting and binding types against the recorded installation.

### Returning to 0.4.69

Hold the draft watcher under its pass lock and reconcile in-flight calls. Keep the installer signer, grant, pending keys and saved results together. Restore the recorded 0.4.69 Worker and bindings against the same D1 and R2 with the migration ledger intact. Check the native owner, conversation, saved draft and delivery count before resuming specialist writes.

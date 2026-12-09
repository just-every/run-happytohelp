# HappyToHelp 0.4.75

A support-draft poll no longer reads more of a workspace's history each time the installing agent asks for work. The poll's search for waiting requests started from every customer message the workspace has ever kept, so on a workspace with a long history it read rows in proportion to that history. It now starts from open tickets and reads their waiting set in one page, so what it reads follows the number of requests waiting for the team. On a synthetic workspace, a poll with 10 waiting requests and 1,000 solved ones read about 700 rows instead of 4,700, and a poll with 200 waiting requests read about 4,100 instead of 25,800. The support specialist's waiting-conversation search uses the same query.

### Upgrading from 0.4.74

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and import setting. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Check the existing owner, conversations and drafts, and confirm that the installer or specialist can still discover waiting work and create an unsent draft.

### Returning to 0.4.74

Pause draft work and reconcile in-flight calls. Restore the recorded 0.4.74 Worker version and its bindings together on the same D1 and R2, with the migration ledger intact. This release adds no migration and changes no stored row, so nothing else needs to be undone. Check the existing drafts and delivery count before resuming draft work.

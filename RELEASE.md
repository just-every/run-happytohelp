# HappyToHelp 0.4.77

The support specialist's discovery resource now also lists up to ten waiting conversations in order, so a conversation the specialist is holding, including one whose write awaits approval, no longer blocks the next. The `happytohelp.specialist-drafts` contract is now revision 2. It also states what a late approval does: approving a write after another write already saved that conversation's draft executes with zero draft and delivery counts and changes nothing. Callers read those counts, not the approval state. A specialist write that names a key other than one of its grant's wake keys is now refused before the sponsor is asked to approve it. See [Installer-issued specialist drafts](docs/AGENT-DOOR.md#installer-issued-specialist-drafts).

### Upgrading from 0.4.76

Back up the installation and verify an archive restore separately. Record the serving Worker, bindings and import setting. Keep the same D1, R2, encryption keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.199. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials.

Set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Check the existing owner, conversations and drafts. A caller that implements only revision 1 of `happytohelp.specialist-drafts` must adopt revision 2 before it uses the specialist job on this release. Grants, scopes and policies are unchanged.

### Returning to 0.4.76

Restore the recorded 0.4.76 Worker version and bindings together on the same D1 and R2. Preserve the migration ledger, private settings and installer signer. This release stores nothing new, so drafts and approvals already recorded stay as they are. Check the existing owner, conversations and drafts before resuming.

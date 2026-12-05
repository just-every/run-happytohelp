# HappyToHelp 0.4.67

An application with the workspace draft-preparation grant can check for waiting work and use its wake key to prepare one unsent Inbox draft. Repeated checks leave conversations and drafts untouched. Draft preparation skips conversations with a saved reply draft or an active editor reservation.

Zendesk uploads and connected imports accept records up to 960 KiB. New reviews group records within bounded custody chunks, and each apply transaction commits at most 20 entries. Reviewed and approved plans retain their stored grouping. The import report shows progress across all plans.

### Upgrading from 0.4.64 or 0.4.65

Back up the installation and verify an archive restore in a separate installation. Record the serving Worker, bindings, private settings and import setting. Keep the same D1, R2, encryption keys, private deploy receipts, installer signer and mail settings across the upgrade and put-back. Retain the existing environment's private deployment state alongside the upgrade checkout.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including public rer 0.2.199. Its default isolated path requires an operator-owned deployment control directory and refuses this HappyToHelp hook. The public upgrade path requires the installation operator to approve the exact first-party source, local changes, frozen dependencies and install scripts before granting them access to settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

From the upgrade checkout, set `environment` to the name in your existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For preflight, use a copy of the retained settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment. Select the trusted path on the deploy invocation only.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice and required inputs against your installation. A successful dry run validates and builds locally. It leaves provider credentials, remote bindings and readiness unchecked.

From 0.4.64, apply `356_agent_reply_approval_erasure.sql` and `357_agent_reply_approval_upgrade.sql` first. From either 0.4.64 or 0.4.65, apply `358_reply_draft_editors.sql`, `359_agent_owner_sponsor.sql`, `360_agent_owner_sponsor_custody.sql`, `361_draft_work_wakes.sql` and `362_installer_draft_grants.sql` in that order. Finish the missing migrations before the new Worker receives requests or queue messages and before admitting installer grants or starting the draft watcher. Resubmit any prerelease Business reply approval that migration 357 closed because its original recipients could not be verified.

For the authorized upload, supply the installation's scoped Cloudflare credentials for this command and use the retained private settings.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Check that the native owner can sign in, existing conversations and unsent drafts are intact, and the import setting matches the recorded setting. Ask staff to reload existing Inbox tabs so their editors can register reservations.

### Returning to the recorded Worker

Hold the draft watcher under its pass lock. Stop polling and preparing drafts, preserve the installer signer, grant, pending keys and saved results together, and reconcile in-flight calls. If you are reversing an import, complete its reviewed Undo before restoring the Worker. Restore the recorded Worker, bindings and settings against the same D1 and R2. Retain the forward schema and migration ledger.

On a 0.4.64 put-back, check the native owner, original conversation, saved draft and a new requester message, and confirm the delivery count stays unchanged. Keep specialist writes held. On retake, verify that the existing grant reads eligible new work before releasing the hold.

An older exporter can refuse the forward schema. To recover writes made after put-back, stop the application and preserve a consistent copy of its complete storage and private settings. Use the compatible 0.4.67 exporter on that copy, then import into a fresh 0.4.67 installation. Verify the owner, conversations, unsent drafts and files. A fresh installation needs a new grant and observation. The pre-upgrade archive recovers data up to the time it was taken.

Before exporting locally, stop the managed app with `rer dev --stop` or `rer preview --stop` using this release's pinned rer. Local export requires checkpointed ConversationSocket storage. If export reports SQLite recovery files, keep the original files together.

### Hosting the release demo

Publishing the release from verified `main` in `just-every/run-happytohelp` triggers **Run demo**. The workflow checks out the exact release commit, installs frozen dependencies and selects rer's trusted hooks for the synthetic demo at `demo.run-happytohelp.com` through the existing `run-demo` GitHub environment. A manual dispatch on `main` or a version tag can deploy or remove the public demo or the separate test demo at `demo.test.run-happytohelp.com`. The test host uses Turnstile test keys.

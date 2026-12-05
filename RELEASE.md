# HappyToHelp 0.4.67

An application with the workspace draft-preparation grant can check for waiting work and use its wake key to prepare one unsent Inbox draft. Repeated checks leave conversations and drafts untouched.

### Upgrading from 0.4.66

Back up the installation and verify the archive in a separate installation. Record the serving Worker, bindings, private settings and import setting. Keep the same D1, R2, keys and mail settings. Run `pnpm exec rer install` and `pnpm exec rer deploy --dry-run` with the retained settings.

From 0.4.66, apply `359_agent_owner_sponsor.sql`, `360_agent_owner_sponsor_custody.sql`, `361_draft_work_wakes.sql` and `362_installer_draft_grants.sql` in order before enabling the updated Worker or starting the draft watcher. The first two migrations record the signed Business owner binding and retire it when native custody changes. The third seeds grant-specific wake keys for existing work. The fourth binds each installer grant to the claimed workspace. Retain the private deploy state and signer across updates and put-back. Check that the native owner can sign in and existing Inbox drafts are intact.

Before returning to 0.4.66, hold the watcher under its pass lock. Stop polling and preparing drafts, retain pending keys and receipts, and reconcile in-flight calls. The older Worker treats a wake key as an ordinary idempotency key. Restore the recorded Worker and settings against the same storage, retaining the forward schema and migration ledger. Keep bound calls on hold until the compatible Worker is restored and pending work reconciled.

An older exporter may refuse the forward schema. To recover writes made after put-back, stop the app, preserve a consistent copy of its storage and private settings, and run the compatible 0.4.67 exporter on that copy. Restore into a fresh 0.4.67 installation and verify the owner, conversations, unsent drafts and files. A fresh installation needs a new grant and a fresh observation.

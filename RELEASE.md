# HappyToHelp 0.4.66

Zendesk uploads and connected imports accept records up to 960 KiB. A review can group up to 100 entries in a stored plan. Each apply transaction commits at most 20 entries. The import report shows progress across all plans.

An authorized connected application can prepare one unsent reply for an eligible waiting conversation. HappyToHelp saves it in the Inbox reply composer for the sponsoring operator to review and skips conversations where an operator already has a draft or an active editor reservation.

### Upgrading from 0.4.64 or 0.4.65

Back up the installation and record the serving Worker version, bindings and settings. Keep the same D1, R2, encryption keys, local mail authority and import setting. Run `pnpm exec rer install` and `pnpm exec rer deploy --dry-run` using the retained settings.

From 0.4.64, apply `356_agent_reply_approval_erasure.sql`, `357_agent_reply_approval_upgrade.sql` and `358_reply_draft_editors.sql` in that order. From 0.4.65, apply `358_reply_draft_editors.sql`. Apply the missing migrations before the new Worker receives requests or queue messages. Resubmit any prerelease Business reply approval that the cleanup closed because its original recipients could not be verified.

Migration 358 lets operators reserve open reply editors for their signed-in sessions. Ask operators to reload existing Inbox tabs after the upgrade so their editors can register.

Apply `359_agent_owner_sponsor.sql` and then `360_agent_owner_sponsor_custody.sql` before serving the updated Worker. These migrations record the signed Business sponsor binding and retire it when native owner custody changes.

To reverse a move, complete its reviewed Undo before rolling back the Worker. To return to 0.4.64, restore the recorded 0.4.64 Worker, bindings and settings against the same D1 and R2. Keep the forward migration ledger and schema, including the editor reservation table. Verify that the native owner can sign in and the installation has its recorded import setting.

Before exporting locally, stop the managed app with `rer dev --stop` or `rer preview --stop` using this release’s pinned rer. Local export requires checkpointed ConversationSocket storage. If export reports SQLite recovery files, preserve the original files together. Use a verified backup of that installation if file origins are uncertain.

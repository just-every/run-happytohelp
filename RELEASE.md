# HappyToHelp 0.4.66

Zendesk uploads and connected imports accept records up to 960 KiB. A review can group up to 100 entries in a stored plan. Each apply transaction commits at most 20 entries. The import report shows progress across all plans.

### Upgrading from 0.4.64 or 0.4.65

Back up the installation and record the serving Worker version, bindings and settings. Keep the same D1, R2, encryption keys, local mail authority and import setting. Run `pnpm exec rer install` and `pnpm exec rer deploy --dry-run` using the retained settings.

From 0.4.64, apply `356_agent_reply_approval_erasure.sql` and `357_agent_reply_approval_upgrade.sql` in order. From either version, apply `358_reply_draft_editors.sql` before the new Worker receives requests or queue messages. It reserves open reply editors for their signed-in sessions. Operators with an existing Inbox tab should reload it to register their editor. Resubmit any prerelease Business reply approval that the cleanup closed because its original recipients could not be verified.

To reverse a move, complete its reviewed Undo before rolling back the Worker. To return to 0.4.64, restore the recorded 0.4.64 Worker and bindings on the same D1. Keep the forward migration ledger.

Local export requires checkpointed ConversationSocket storage. If export reports SQLite recovery files, preserve the original files together. Use a verified backup of that installation if file origins are uncertain.

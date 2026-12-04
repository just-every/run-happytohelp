# HappyToHelp 0.4.65

Zendesk move-in accepts ticket records up to 960 KiB. Owners and authorized agents can discard an unapplied Ready review. Re-importing an unchanged record keeps its identity when the source filename changes. Business agents can submit support replies and Help Center articles under the installation’s approval policy.

### Upgrading from 0.4.64

Record the serving Worker version and bindings, and back up the installation. Use rer 0.2.194 and the retained settings for `rer install` and `rer deploy --dry-run`. Preserve the paired installation, its import setting, D1, migration ledger, local mail authority and encryption custody. Apply 356_agent_reply_approval_erasure.sql and then 357_agent_reply_approval_upgrade.sql before serving the update. Resubmit any prerelease Business reply approval closed because its original recipients could not be verified. To reverse an import, use its reviewed undo on this version. To return to v0.4.64, restore the recorded serving Worker version and bindings on the same D1 with the forward migration ledger intact.

Local export requires checkpointed ConversationSocket storage. If SQLite recovery files remain, the export stops before writing its snapshot or archive. Preserve the files together. Open the original installation with its own storage, let it finish checkpointing, stop it, and run the export again. If the files’ origin is uncertain, use a verified backup of the original installation.

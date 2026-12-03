# HappyToHelp 0.4.63

Hosted mail smoke can verify the managed relay after the installation owner signs in through an emailed link. Command-line owner links grant access without verifying the mailbox. The empty-installation restore walkthrough now follows rer 0.2.189.

The company’s agent can move Zendesk and Help Scout support history using its Business installation credential.

- Stage the export, review its source counts and omissions, apply the reviewed fingerprint, repeat safely and undo from the same agent identity.
- Zendesk Full JSON ZIP and NDJSON retain supported ticket history, private notes, organizations and customer status. A standard active staff member with a verified source identity and supported permissions carries their workspace access. Suspended, inactive and unproven staff stay held. The import sends no invitations or messages.
- Help Scout accepts Inbox and Docs API responses, including standard thread page links. Staff whose account status or inbox access cannot be established appear as held.

Update from v0.4.60 without resetting. Apply migrations/353_owner_mail_proof.sql and migrations/354_owner_mailboxes.sql before starting the Worker. This update changes no Wrangler migration, Durable Object class or binding. Back up D1, R2, Durable Object state, settings and installation encryption custody. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.189. Keep Wrangler migration `v1` and the `CONVERSATIONS` binding. Run `rer deploy --dry-run` with the retained installation before deploying. To reverse an import, use its reviewed undo on this version before rolling back. To roll back the application, redeploy v0.4.60.

_Run Edit Run fleet, 2026-12-03._

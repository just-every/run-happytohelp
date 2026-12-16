# HappyToHelp 0.4.91

Ticket Summary now shows past SLA breaches when no deadlines remain open. It says “Every target met” only when the ticket has completed targets and met them all. With no targets, it shows “No open deadlines”. An open deadline still takes priority. Schedules keeps the full history. Opening an older closed ticket now keeps its saved SLA targets and results even if the team has since edited or disabled the policy.

### Upgrading from 0.4.90

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required. This update does not restore lost snapshots or remove previously recorded breaches. Existing history checks still run.

### Returning to 0.4.90

Pause and drain again. Preserve the complete current installation and its data, including later replies, decisions, warning receipts and pending effects. Restore the recorded 0.4.90 Worker only with its matching earlier backup in isolation, with delivery off. In 0.4.90, Summary can incorrectly report that every target was met. Viewing an older closed ticket can also change or remove its saved SLA results. Preserve the backup before opening tickets. Keep the newer pair intact for a forward return. Check ticket history and reconcile later changes and uncertain deliveries before resuming. Never replay a notification on the strength of a restored queue alone.

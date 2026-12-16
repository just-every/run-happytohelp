# HappyToHelp 0.4.90

When a teammate replies to a solved ticket, that reply now counts as the answer when the ticket reopens. A new customer message still starts a wait. Reports correct false next-response misses in saved histories, including tickets that were later solved or closed, and retain genuine breaches.

HappyToHelp also reconciles warning records when it repairs response cycles. A merged conversation stays out of active SLA checks until the merge is undone. These corrections cannot recall notifications already sent.

### Upgrading from 0.4.89

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required. Reads and scheduled checks can update saved SLA records.

### Returning to 0.4.89

Pause and drain again. Preserve the complete current installation and its data, including later replies, decisions, warning receipts and pending effects. Restore the recorded 0.4.89 Worker only with its matching earlier backup in isolation, with delivery off. Keep the newer pair intact for a forward return. Check ticket history and reconcile later changes and uncertain deliveries before resuming. Never replay a notification on the strength of a restored queue alone.

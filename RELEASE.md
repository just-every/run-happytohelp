# HappyToHelp 0.4.98

Agents can find unanswered customer messages with needs_reply and read delivery or bounce events for new Resend replies. A signed callback updates the delivery record while the original send receipt stays unchanged.

### Upgrading from 0.4.97

Pause writers, schedules and delivery, drain pending work and back up D1, R2, Durable Objects, bindings and the serving Worker. Apply 368_resend_reply_events.sql after 367 before starting the new Worker. For Resend delivery tracking, configure RESEND_WEBHOOK_SECRET and the signed events subscription in docs/email.md.

### Returning to 0.4.97

Pause and drain again, disable the subscription and restore the 0.4.97 Worker. Keep both new tables, migration history and replay records. Never resend mail to reconstruct a delivery result.

# HappyToHelp 0.4.103

In Settings → Notifications, inspect which customer notices can send and hold three categories independently. The first covers request acknowledgements and solved notices together. The others cover workflow customer emails and survey invitations by email. Inbound mail, routing, staff work and saved choices continue.

Sponsored managers can inspect published actions, audiences and recorded outcomes with separately scoped notice tools. Already claimed work may finish. Participant copies of messages, scheduled replies and scripts can still send.

### Upgrading from 0.4.102

Pause writers, agents, schedules and delivery. Record the serving Worker and bindings, then back up D1, R2 and Durable Objects. Use the same stores and issuer bindings. No migration or automatic hold is applied. Confirm owner access and inspect the effective settings before resuming.

### Returning to 0.4.102

Stock older Workers ignore holds and replay cutoffs, even after restore. On a store that has used the controls, follow the compatibility return in [Support email](docs/email.md#upgrade-and-undo). Pause processing and retain the 0.4.103 native modules on the previous source. Keep all current stores and verify the three controls before resuming. Never replay deliveries, setup, jobs or approvals.

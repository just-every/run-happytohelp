# HappyToHelp 0.4.86

Support agents can see the email status of each reply. `happytohelp.conversations.reply` returns the current `message.email_status` for the committed message. `happytohelp.conversations.read` shows each message’s recorded email status, including outcomes from earlier replies. The `sent` state confirms provider acceptance only. `failed` and `uncertain` stay visible without automatic redelivery.

### Upgrading from 0.4.85

Back up the installation and record the serving Worker version and its bindings. Deploy through your existing update path with the same D1, R2, bindings and private settings. No migration or new configuration is required.

### Returning to 0.4.85

Restore the recorded 0.4.85 Worker version and its bindings on the same D1 and R2. Use the Inbox to see recorded reply email status after the rollback.

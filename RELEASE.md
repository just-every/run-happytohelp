# HappyToHelp 0.4.89

After a move, unrelated email starts a new ticket when no open, writable conversation qualifies. Imported comments and automatic replies alone no longer make an imported ticket eligible. A matched customer reply still follows its thread. A refused reply leaves an existing ticket’s mailbox unchanged. This update leaves earlier mail in place.

### Upgrading from 0.4.88

Pause writers and mail delivery. Back up the installation and record the serving Worker and bindings. Deploy through the existing update path with the same D1, R2 and private settings. No migration is required.

### Returning to 0.4.88

Pause writers and delivery. Preserve the complete current state, including later mail and pending effects. Restore the recorded 0.4.88 Worker and bindings only with the matching earlier backup in isolation. Keep the newer state intact for a forward return. Reconcile later records and uncertain effects before resuming delivery.

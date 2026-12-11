# HappyToHelp 0.4.87

When the managed mail relay confirms a temporary refusal before provider dispatch, HappyToHelp can retry a new desk or manager reply once. The retry uses the original recipients, attachments and threading. If the retry response is lost, HappyToHelp checks its receipt and shows the recorded outcome on the same reply.

### Upgrading from 0.4.86

Back up the installation and record the serving Worker version and bindings. Deploy through the existing update path with the same D1, R2 and private settings. This update requires no migration.

### Returning to 0.4.86

Restore the recorded 0.4.86 Worker and its bindings on the same D1 and R2.

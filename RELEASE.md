# HappyToHelp 0.4.87

An operator with reply permission can check managed email on an existing reply from the Inbox or with `happytohelp.conversations.reconcile_email`. The check reads the original command’s receipt. It records provider acceptance or a confirmed refusal before dispatch on the same reply. If the relay cannot confirm the outcome, the reply stays in place for a mail administrator to trace. Checking never sends email.

### Upgrading from 0.4.86

Back up the installation and record the serving Worker version and its bindings. Deploy through your existing update path with the same D1, R2, bindings and private settings. No migration or new configuration is required.

### Returning to 0.4.86

Restore the recorded 0.4.86 Worker version and its bindings on the same D1 and R2. Recorded delivery outcomes remain readable in the Inbox and conversation transcript.

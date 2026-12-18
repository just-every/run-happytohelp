# HappyToHelp 0.4.94

A Business manager's token can now carry customer replies and help-article publication. Before this release, a token whose receiver claim named the customer-send class was refused as a credential, so the reply and publication calls added in 0.4.93 could not be reached. Now such a token reaches the same ask as before: each reply or article waits as one pending approval for the owner that shows the whole reply or article and every recipient, and nothing reaches a customer until he approves it. The claim must still match the enrolled surface and classes exactly. The manager can also read that pending approval back through the native approval read, as it already could for workflow notices.

### Upgrading from 0.4.93

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required.

### Returning to 0.4.93

Pause and drain again. Reject or let expire any pending reply or article approval first: on 0.4.93 a manager token that carries customer-send is not a credential, so an approval given after the return cannot be read back by the manager. Preserve the complete current installation and its data. Restore the recorded 0.4.93 Worker only with its matching earlier backup in isolation, with delivery off. Keep the newer pair intact for a forward return. Never resend a reply or republish an article as part of a return.

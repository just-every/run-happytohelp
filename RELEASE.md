# HappyToHelp 0.4.92

When an agent's approved ticket update triggers a reviewed workflow rule that notifies customers, each notice now keeps to the approval it was given. Every customer address is claimed once and sent at most once, under the approval and the UTC-day usage it was approved with. A claim that is interrupted is left uncertain for an operator to check and is never sent again automatically. A run restored under a different ID, or one whose approval, lease or UTC day no longer matches, is refused before anything is sent. Lease and approval deadlines now compare in milliseconds, not whole seconds.

Each approved notice action now starts its own pass and the run continues at the next minute, so a second short action no longer fails at its final claim. A later action is cancelled, not sent, if the ticket changes or the UTC day rolls over before its pass.

Known limit: one action fits up to five customer addresses in a pass. With six it sends all six and then ends uncertain, and from seven the later addresses can go unnotified. Nothing is sent twice. 0.4.91 sent six addresses in one action and completed.

The Move in declaration in `importers.json` is now valid and lists Zendesk, Help Scout, Freshdesk, Intercom and the legacy HappyToHelp widget at `/app/move-in`, which already exist. Move in itself is unchanged.

### Upgrading from 0.4.91

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished, including any reviewed customer notice run, before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required. Do not requeue or retry a notice that an earlier version left uncertain.

### Returning to 0.4.91

Pause and drain again. Preserve the complete current installation and its data, including later replies, decisions, receipts and pending effects. Restore the recorded 0.4.91 Worker only with its matching earlier backup in isolation, with delivery off. In 0.4.91 a reviewed run restored under a different ID could send a customer notice again, and notice claims were not bound to the approval's reservation. Keep the newer pair intact for a forward return. Reconcile uncertain deliveries before resuming. Never requeue notices, recreate authorization, move a debit or retry an uncertain attempt as part of a return.

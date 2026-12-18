# HappyToHelp 0.4.95

The owner's first yes to a kind of customer send now stands for that kind. When a manager's agent first replies to a customer in the support desk, or first publishes a help article, the owner's approval page shows the whole reply or article and says plainly that his yes also lets the manager send that kind from now on, until he takes it back. After that yes, later replies of that kind send once each without asking him, and each receipt names his standing approval. A help article is its own kind and asks for its own first yes. Taking it back is one act on the owner's standing-approval page: the next send of that kind asks again, and a send already being written when he takes it back is refused whole, never half-sent. Nothing expires it in the middle of work. Stop, a revoked consent or a withdrawn receiver still refuse first. A company policy that caps or reviews customer sends keeps doing so: a standing approval stands in only for the owner's own, unscoped, uncapped ask. Business reads each installation's standing approvals on every load through a signed read and keeps no copy.

### Upgrading from 0.4.94

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Apply 367_agent_standing_approvals.sql, then use the existing update path with the same bindings. Business must already show standing approvals on Today before this release serves a first ask.

### Returning to 0.4.94

Pause and drain again. Take back every standing approval first, so that nothing keeps sending under a yes that 0.4.94 cannot show or take back; 0.4.94 asks for each reply and article. Preserve the complete current installation and its data, including the standing-approval ledger and its take-backs. Restore the recorded 0.4.94 Worker only with its matching earlier backup in isolation, with delivery off. Keep the newer pair intact for a forward return. Never resend a reply or republish an article as part of a return.

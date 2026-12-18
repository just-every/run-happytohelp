# HappyToHelp 0.4.93

Under a company's reviewed Business policy, an agent can now send a customer reply or publish a help article through the agent door. Each one is a customer send. It waits as one pending approval for the owner that shows the whole reply or article and every recipient, and nothing reaches a customer until the owner approves it. An approved reply or article is sent once, and repeating the same call returns the same result. Each new reply or article asks again. If the reply's recipients or words, or the article, change before the approval, the approval no longer applies and nothing is sent.

The call needs a Business token that carries the reply or publication surface. Until such tokens are issued, these calls stay refused. Agents under the earlier policy work exactly as before.

### Upgrading from 0.4.92

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required.

### Returning to 0.4.92

Pause and drain again. Reject or let expire any pending reply or article approval first: 0.4.92 refuses these calls under a reviewed Business policy, so an approval given after the return sends nothing. Preserve the complete current installation and its data, including later replies, decisions, receipts and pending effects. Restore the recorded 0.4.92 Worker only with its matching earlier backup in isolation, with delivery off. Keep the newer pair intact for a forward return. Reconcile uncertain deliveries before resuming. Never resend a reply or republish an article as part of a return.

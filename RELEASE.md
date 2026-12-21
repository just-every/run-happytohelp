# HappyToHelp 0.4.111

Agents can now reach every article and customer they are allowed to see. `happytohelp.articles.list` finds a permitted article by title however many matches the agent cannot read, and `happytohelp.people.read` continues past the first 100 customers. When there is more, the answer carries `next_cursor`. Pass it back as `cursor` with the same search.

A manager's first reply, first article and first customer notice now wait 30 days for the owner instead of one. An owner who has been away still sees the exact words on the installation's own `/agents` page. A yes sends them once, after checking the draft, recipients, access and policy again. A request that still waits stays on that page however many newer ones arrive.

The 30 days apply on HappyToHelp's own page. A copy of the request shown in Business still closes sooner, so the owner should answer on `/agents`. A wait set in the company's own policy is unchanged. See [Send a reply or publish a draft](docs/AGENT-DOOR.md#send-a-reply-or-publish-a-draft).

### Upgrading from 0.4.110

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Deploy 0.4.111 over the same stores. Keep migration 373 and its ledger entry. No migration or backfill is needed.

Refresh tool discovery with `tools/list`. Requests already open keep the closing time they were given. Resume agents before the owner answers one: a yes while agents are paused closes the request unsent.

### Returning to 0.4.110

Pause and drain again. Restore the recorded 0.4.110 Worker and bindings over the same stores, keep migration 373 and refresh tool discovery. Never replay jobs, approvals or provider requests.

Requests opened on 0.4.111 keep their later closing time, and 0.4.110 still sends each at most once. Its `/agents` page lists only the newest 200 requests, so open an older one by its own link. New requests wait one day again.

Discard held article and customer cursors. 0.4.110 ignores `cursor` on `happytohelp.articles.list` and returns the first page.

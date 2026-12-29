# HappyToHelp 0.4.157

**Publish an ordinary help page and take it down.** A Business agent with publication access can publish on the first call when the signed catalogue 1 policy allows both publication and takedown autonomously. Use `money: "none"` only for ordinary pages. This gives no lasting approval. Money decisions and unpublished sums still ask unless a separate public money rule already covers them. Personal keys, replies, first messages and notices are unchanged.

**Check who decides before publishing.** Applicable approval rules still ask. A general review rule keeps the first request. As before, a named `external` review happens after publication. The supported catalogue 2 plan still requires the owner's approval or a valid standing approval for customer sends.

**Keep earlier requests with their reviewers.** Read `publication_requests` in `happytohelp.articles.read` and compare the requested revision, text and current draft. Leave current or uncertain requests alone. The author can withdraw one obsolete, unanswered request by its exact ID. A separate tool returns the author's unchanged publication to a private draft. [How to compare requests, withdraw one and take down a page](https://github.com/just-every/run-happytohelp/blob/v0.4.157/docs/AGENT-DOOR.md#publish-check-and-take-down-a-help-page).

**Check what you saved.** In Reports, the owner's transcript JSON still covers all workspace conversations. A role with a ticket selection gets only permitted conversations. The JSON and audit now identify that scope as `permitted_conversations`. Earlier labels could overstate coverage. Save actual attachment files separately.

**Existing limits.** Keep mail paused if recipients change after approval. Delivery can follow a changed address or added CC. Saved reports can be stale after a restart, so open the ticket by number and check the latest messages and notes before reusing a draft.

### Upgrading from 0.4.156

Keep rer 0.2.282, local edits, settings and grants. There is no migration. For older versions read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.157/CHANGELOG.md) in order.

1. Reconcile uncertain actions and deliveries without repeating them. Settle scheduled mail, pause agents, drain active work and stop writers, consumers and delivery. Stop local dev with `rer dev --stop`. Back up the complete current installation, settings and stores together, including timer history and SQLite sidecars. If hosted, record the serving Worker and bindings and preserve D1, R2 and Durable Objects together.
2. Start 0.4.157 in isolation on the same stores. Check public pages, drafts, holds, erasures, stopped keys and approvals. Compare the original request at `/agents/approvals/{approval_id}` with the latest draft in **Knowledge**. Reading, upgrading or changing policy never publishes a waiting request. Do not approve, decline or reissue a queue to clear it.
3. Check effective rules and refresh tool discovery. A previous catalogue 2 adoption needs renewal to include the new controls. Check receiver grants too. A Knowledge editor must handle pages without ownership proof or with later edits or translations. Resume only after checking access and reconciling outstanding work. Before any independent publication, confirm that the agent can take it down.

### Returning to 0.4.156

Resolve any necessary takedowns first. Repeat the pause, drain and backup steps above. Stop 0.4.157 and open original signed 0.4.156 in isolation on the same latest stores, settings and bindings. Keep later pages, drafts, approvals, restrictions, erasures and all history. Never reset, rewind, restore an older journal or replay an uncertain action.

Check public reads, Knowledge, stopped access and the full decision history before reopening. 0.4.156 lacks the new comparison, withdrawal and takedown tools. A withdrawn request can appear expired. Its original request remains in history. Earlier first-request rules and transcript labels return. Keep agents and pending decisions paused on return. Use a Knowledge editor for urgent takedown and return to 0.4.157 or a forward repair before resuming editorial work.

# HappyToHelp 0.4.112

An agent can now work a support queue, an outage and a first customer from what HappyToHelp tells it.

- **The queue says who wrote and what they asked.** Each row of `happytohelp.conversations.list` can carry the customer's name and email and the start of their latest message. Names and addresses need `happytohelp.people.read`. The message needs `happytohelp.conversations.read`. Filter by `requester_id` or an exact `email` to find a customer's other tickets.
- **Tickets go to a named teammate.** `happytohelp.teammates.list` gives the ID and name of the people who can take a ticket.
- **Spam closes silently.** `happytohelp.conversations.spam` blocks the sender and solves the ticket, and sends them nothing. The block applies to that sender everywhere in the workspace, and their later mail waits in Suspended mail. It closes one ticket: their other open tickets stay open. A teammate can undo it by unblocking the contact and reopening the ticket.
- **Tickets about one problem stay together.** `happytohelp.conversations.link` groups them. List with `problem_id` to find everyone who wrote, and use `latest_reply_at` to tell each person once. Customers are not told about the group. See [Answer many tickets about one problem](docs/AGENT-DOOR.md#answer-many-tickets-about-one-problem).
- **Quoted help articles read as words.** Agents used to see an internal reference in their own replies. They now see the text, limited to articles the sponsoring person may read.
- **The support address and article links are there to give out.** `happytohelp.integrations.read` returns the address customers write to, whether mail can arrive and leave, and the help center and contact form links. `happytohelp.articles.read` returns `public_url` once anyone can open the article.
- **Reports and settings need less.** Leave out `end` for a one-day report. An unusable range now says why. `happytohelp.settings.read` no longer needs a project ID.

**New grants.** `happytohelp.teammates.list`, `happytohelp.conversations.spam` and `happytohelp.conversations.link` each have their own scope. Renew an existing grant to include them.

**Changed answer.** A full `happytohelp.conversations.read` now gives `history_count` instead of `history`. Pass `include_history: true` to get the history.

**Customer names in mail.** A customer with no name in HappyToHelp now gets the one in their own email, so automatic mail may greet them by it. A name already set is never replaced.

**Tickets and replies are counted in your Business.** If you deployed HappyToHelp with your Business's `mail.sender` key and linked one workspace, counting starts by itself when you upgrade. There is nothing to set, and `H2H_TURN_REPORTING` is gone.

- Each count sends only a type, ticket opened or customer replied, and a random key. It sends no name, address, message or ticket. Past tickets are not sent.
- The key decides which Business gets the counts, as it does for mail.
- Stop in the Business ends counting and drops counts still waiting. After Resume, only new tickets and replies count.
- Counting stays off with the customer mailbox key from `mail.mailbox`. Keep that key, because customer mail needs it.
- `business_reporting` in `happytohelp.integrations.read` says whether counting is on, and why not when it is off. See [Reporting controls](docs/AGENT-DOOR.md#reporting-controls-and-recovery).

### Upgrading from 0.4.111

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Deploy 0.4.112 over the same stores. Keep migration 373 and its ledger entry. No migration or backfill is needed.

Remove `H2H_TURN_REPORTING` if you set it by hand; it has no effect now. Refresh tool discovery with `tools/list` and renew agent grants to add the three new scopes. An agent that uses ticket history must pass `include_history: true`. Read `business_reporting` in `happytohelp.integrations.read` to see whether your Business receives counts.

### Returning to 0.4.111

Pause and drain again. To settle counts that are still waiting, run the SQL in [retained-store undo](docs/AGENT-DOOR.md#upgrade-and-retained-store-undo) and check that none remain. If you skip it, 0.4.111 retires them instead of sending them. Counts your Business already received stay, and 0.4.111 sends no new ones.

Restore the recorded 0.4.111 Worker and bindings over the same stores, keep migration 373 and refresh tool discovery. Discard held queue cursors. Never replay jobs, approvals or provider requests.

Blocked senders stay blocked, names stay, and linked tickets stay linked. People can change all three in the dashboard. In 0.4.111 agents see article references instead of quoted words, a full ticket read includes its history again, and `happytohelp.settings.read` needs `project_id`.

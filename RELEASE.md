# HappyToHelp 0.4.113

Before you turn support sending on, you can now see what your manager agent would have done with recent real customer messages, beside what happened.

**Where it is.** Open **Reports → Before you switch on**. While sending is off, **Settings → Email** links to it. You need permission to view reports, and you see only the tickets you can already open.

**What it shows.** Each customer message has three columns: what the customer wrote, what your manager would have done, and what happened. The manager can say it would have replied, with the exact words, done something without replying, waited for you, or left it alone. The totals and everything it needs from you are at the top. Choose the last 7, 14, 30 or 90 days.

**Nothing is sent.** Recording an answer sends nothing. It creates no draft or notification and changes no ticket or queue. A customer never sees it.

**To fill the page,** ask your manager to go through your recent support messages and record what it would have done with each one. The page gives you the words to use.

- `happytohelp.switch_on.read` lists the messages and shows a conversation as it stood when the customer wrote. It uses the `happytohelp.conversations.read` grant.
- `happytohelp.switch_on.propose` records what the manager would have done. `happytohelp.switch_on.outside` records an answer sent another way, or that nobody answered. Both use the `happytohelp.conversations.draft` grant, and the person sponsoring the agent must be allowed to reply.
- There is no new grant. An agent that already has both can start after it refreshes its tools.

**"We don't know" means exactly that.** HappyToHelp has no reply to that message, and nobody has said what happened. It cannot see answers sent from your own scripts or another mailbox. Choose **I answered elsewhere** or **Nobody answered** to settle it. The manager never replaces what a person marked.

**What to expect**

- Several messages in a row from one customer count as one. If your scripts answered between them, they stay one message until you or your manager record those answers.
- A reply written while sending is off counts as saved in HappyToHelp and is shown as not emailed. That message has no **I answered elsewhere** button.
- Your manager can replace its own record of an outside answer but cannot withdraw it. You can clear it on the page.
- If a ticket was merged into one that a teammate with limited access cannot open, that teammate reads "There is no reply in HappyToHelp".
- Erasing any message in a ticket removes everything recorded here about that ticket.

**The upgrade runs one migration.** `374_switch_on_turns.sql` only adds: one table for these records, a rule that clears them on erasure, and one index on your existing messages. The time to build that index on a very large live table has not been measured, so allow for it when you choose when to upgrade.

### Upgrading from 0.4.112

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Apply `374_switch_on_turns.sql` once after 373, then start 0.4.113 on the same stores. It adds one table and its index, one erasure trigger and one index on `messages`. It changes no existing row and needs no backfill. The time to build the index on a very large live `messages` table has not been measured, so keep writers paused until the migration finishes.

Refresh tool discovery with `tools/list`. There is no new scope: `happytohelp.switch_on.read` uses `happytohelp.conversations.read`, and `happytohelp.switch_on.propose` and `happytohelp.switch_on.outside` use `happytohelp.conversations.draft`. Follow [Show the owner what you would have done](docs/AGENT-DOOR.md#show-the-owner-what-you-would-have-done), then ask the owner to open Reports, Before you switch on. Keep support sending as it is; this release does not turn it on.

### Returning to 0.4.112

Pause and drain again. Restore the recorded 0.4.112 Worker and bindings over the same stores and refresh tool discovery. Keep migration 374 and its ledger entry. Its table and indexes stay, and 0.4.112 does not use them. The erasure trigger keeps working, so erasing a message still removes what was recorded about its ticket. The page and its three tools are gone until you upgrade again, and the records are still there when you do. Never replay jobs, approvals or provider requests.

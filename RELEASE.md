# HappyToHelp 0.4.54

A chat ticket now writes under a third of the D1 rows it did. On a disposable hosted copy, one ticket's life (first visitor message, visitor follow-up, team reply and solve) wrote 319 rows and read 1,194, against 1,154 written and 4,355 read on v0.4.53. At 100 tickets a day that is 31,900 rows written, about a third of the Workers Free allowance of 100,000 a day; v0.4.53 needed 115,400. Each measured action used 0 ms of Worker CPU, and the Inbox, widget and Reports show the same results.

| Action | v0.4.53 rows read / written | 0.4.54 rows read / written |
| --- | ---: | ---: |
| First visitor message | 729 / 305 | 301 / 142 |
| Visitor follow-up | 176 / 117 | 121 / 45 |
| Team reply | 1,723 / 380 | 434 / 79 |
| Solve | 1,727 / 352 | 338 / 53 |
| **Total** | **4,355 / 1,154** | **1,194 / 319** |

The review added one guard after the measurement: a message that is already its conversation's last message builds its Inbox entry when it is written. Native admissions write no extra rows for it and read one more row per message.

Eight D1 migrations change only derived data; no ticket, message or delivery row is rewritten. 342 moves the every-ticket and calendar Inbox counts into one rollup row per combination of ticket dimensions, with UTC-day histograms. 343 and 348 maintain Inbox entries, unread rows and tallies in place and retire the narrower `inbox_tallies` table. 344 drops duplicated reverse sort indexes; the ascending index serves both directions. 345 keeps one Reports workload snapshot per ticket. 346 lets admission and ticket edits advance the ticket version in their own update. 347 records integration events only for destinations subscribed when the action commits, which are the only events ever delivered. 349 records workflow journal entries that no rule, routing or SLA needs as complete, with their full evidence.

Update from v0.4.53 without resetting. Before applying the migrations, back up D1 and keep that backup (a D1 Time Travel bookmark or a `scripts/export-d1.mjs` export), together with R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker, apply migrations 342 to 349 once in filename order, then deploy. Retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.142. Keep Wrangler migration `v1` and the `CONVERSATIONS` binding. For older installations, follow the upgrade steps in the intervening published releases and apply each missing migration once in filename order before serving HTTP or queue traffic. Run `rer deploy --dry-run` against the retained installation before deploying. On the first hosted deploy, supply `--owner-name` if the installation has no saved owner name. Retain the durable recovery revocation watermark on rollback. Portable restore requires fresh Managed recovery and custody binding. The migrations are one-way, and v0.4.53 cannot run on a migrated database. To roll back this update, stop the Worker, restore the pre-upgrade D1 backup and redeploy v0.4.53. D1 writes made after the upgrade are not in that backup.

_Run Edit Run fleet, 2026-11-29._

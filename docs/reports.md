# Ratings and Reports

A visitor sees **Did this answer your question?** after a conversation is resolved. The default is thumbs up or down. In **Settings → Workspace → Surveys**, a lead can choose thumbs or 1–5, English/Spanish/French, delay, lifetime and whether to show widget surveys. Each new resolution keeps its choices; later settings changes do not change an earlier cycle. A rating and optional comment (up to 1,000 characters) belong to that resolution. The server refuses responses before the delay or after expiry. **Stop widget surveys** is the visitor’s preference for this workspace and persists across cycles; it does not change email preferences. Only the conversation's current owning visitor session can submit a rating. A visitor can change the rating; each change remains in history. The usual widget action rate limit applies. Operators see the current rating and comment in the conversation panel's **Ticket → History**.

A new visitor message reopens the conversation. Its next resolution has a separate outcome and rating. A rating for an earlier cycle cannot be submitted while the conversation is open or against a later resolution. Contact erasure removes comments from both the current rating and change history.

## Outcomes

Each resolution records its evidence at the time it occurs. Confirmed operator-sent AI or paired-local-agent drafts make the cycle **assisted**, including drafts edited after adoption. Assisted takes precedence when a cycle also has human-written replies. Otherwise confirmed operator-written answers make the cycle **human**, even when other replies have unknown provenance. **AI** requires every visible answer to be confirmed AI, a complete cycle history, and no person handoff. Missing evidence produces **unknown**. Notes, provisional replies, context insights and the workspace's away message are not answers.

Draft provenance travels with the composer through edits, suggestion changes and undo/redo. The server validates the stored completed draft against the workspace, conversation and current operator/device authority before admitting an assisted reply. External integrations that omit provenance are unknown; an operator role alone does not prove human authorship.

The additive migration preserves every original message. A historical paired-local-agent delivery receipt proves message authorship, but cannot identify which resolution cycle owned it. Historical resolution outcomes therefore remain unknown; missing operator draft or handoff records cannot prove human or AI-only resolution. The old current `resolved_at` does not establish the first historical resolution. Such first-resolution durations remain unavailable. Newly created native conversations record full lifecycle history going forward.

## Workspace calendar and cohort

Reports uses **Project → Timezone**, the workspace-owned IANA timezone, with UTC as the initial default. An operator's profile timezone does not change the report. Last 7, 30 or 90 days include today in that workspace. Custom ranges use an inclusive start date and an exclusive end date, across daylight-saving changes. Choose between 1 and 366 calendar days. Figures are aggregated in the database with bounded output, regardless of cohort size. CSV downloads stream bounded pages through the entire matching cohort.

The cohort consists of conversations **created** during that range. Both Move in and legacy-import history are excluded, including imported conversations subsequently edited. Daily volume groups this same cohort by its workspace-local creation date.

- First response: time from the first visitor message to the first subsequent visitor-visible answer. Notes, context insights and streamed/provisional text are excluded.
- First resolution: time from conversation creation to the first resolution, only when the complete initial lifecycle is known.
- Median: the middle duration, or the mean of two middle durations. P90: nearest rank, the item at `ceil(0.9 × count)` in ascending order. Unknown durations are omitted and each sample count is shown.
- AI resolution rate: latest AI outcomes divided by currently resolved conversations in the cohort. Unknown outcomes remain in the resolved denominator.
- Satisfaction: thumbs-up ratings divided by rated, currently resolved conversations in the cohort. Use only the latest rating for the latest resolution. Unrated conversations are omitted from the rated denominator.

Each conversation contributes once. Reopened conversations leave both rate denominators until resolved again. Earlier cycles remain recorded. Latest comments come from this same currently resolved cohort.

Conversations CSV contains the ID, creation timestamp, first-response duration, known first-resolution timestamp and duration, current open/resolved status, latest recorded outcome, rating and comment. An open conversation can retain an earlier cycle's history in the CSV, while remaining excluded from current resolution/rating rates. Summary CSV uses exactly the page's cohort, counts and percentile conventions and includes only its aggregate metrics and daily series. It contains no individual conversation records or comments, and its query count is independent of cohort size. Timestamps in CSV are UTC and durations are seconds. String cells with leading formula characters `=`, `+`, `-` or `@` (including after whitespace), or a leading tab or carriage return, receive a leading apostrophe and all cells are quoted.

## People, topics and open tickets

`happytohelp.reports.read` and the operator JSON report add three figures for the same cohort and ticket selection as the volume:

- `people` counts distinct requesters. A person with three tickets counts once.
- `topics` has one row per ticket tag with its `conversations`, `people` and `open` tickets, most tickets first, at most 100 rows. A ticket counts once under each of its tags, so rows can add up to more than the volume. The row with `topic` null holds the tickets without a tag.
- `open` has the `count` of tickets that are not Solved or Closed and the oldest 100 of them with `id`, `subject`, `status`, `priority` and `created_at`. It covers tickets started in the range; choose an earlier start to include older ones. Tickets of an erased contact are left out.

A ticket that holds nothing but automatic mail counts in the volume and in `conversations`, but not in `people` or `open`: nobody wrote it and nobody waits on it. Find such tickets with `automatic_mail` on `happytohelp.conversations.list`.

Durations in the JSON report (`median`, `p90`) are milliseconds; `created_at` is milliseconds since 1970 in UTC.

## Conversation events

Call `happytohelp.reports.read` with `{"start":"2026-03-08","end":"2026-03-09"}` (or only `{"start":"2026-03-08"}` for that one day) and read `report.conversationEvents`. The operator equivalent is `GET /api/dashboard/projects/:projectId/reports?period=custom&start=2026-03-08&end=2026-03-09` under `conversationEvents`. Both require current report access and apply the caller’s ticket selection. A refused request returns no figures.

The workspace calendar defines the half-open interval `[from,to)` returned in UTC. The exclusive event cutoff `asOf` is the earlier of `to` and the read time. For example, this day in America/New_York runs from 05:00 UTC on March 8 to 04:00 UTC on March 9. Each read uses the records currently held, including older message-bearing tickets. Active merge sources are excluded.

- **Reopenings** count distinct ticket history event IDs that changed the category from Solved or Closed to Open during the interval. `events` counts occurrences and `threads` counts distinct conversations. Two reopenings on one older thread contribute two events and one thread even when calendar volume is zero.
- **Correct resolutions** require an explicit positive verdict for a distinct resolution ID resolved in the interval. There is no authorized adjudication source. `coverage` is `no_source`, `count` is null, `assessed` is zero observed verdicts and `unknown` counts distinct recorded resolution IDs, including past cycles. Closing a ticket, silence, absence of a reopening, customer recovery and satisfaction ratings supply no correctness verdict.

A complete local event window can have zero reopenings. `partial` means the window is still open, an in-scope ticket has imported or incomplete history (`incompleteThreads`), or a recorded transition lacks an endpoint (`incompleteTransitions`). Counts then describe only observed events. A failed event query returns `read_failed` with null observations. The report never reads provider originals or repairs history.

To assess correctness, the workspace must authorize a reviewer or system to supply a verdict linked to the workspace and resolution ID, with an event ID, decision time and revision order. Count the latest applicable verdict once per resolution through the cutoff. Coverage must specify the eligible resolution interval and how far adjudications are complete. Complete imported history likewise requires authorized, timestamped transitions with stable event and ticket IDs, both categories and confirmed window coverage.

## Team report

Open **Reports → Team report** to see workload by agent, team, channel, brand, account or tag. Choose a calendar range, team and brand, then apply the filters. **Include imported history** is off initially. Turning it on includes imported tickets in this panel and its export, with separate native and imported counts. It does not change the original daily-volume report above.

Incoming tickets were created in the selected range and have a persisted public message. Incoming, workload and backlog exclude internal-note-only tickets and call logs without a public message, even when those tickets are assigned and visible in Inbox. Private notes and call notes do not qualify a ticket; a later public message does. Workload uses their current assignment and status. Resolved means currently Solved or Closed. A ticket with several tags counts under each tag; unassigned and untagged tickets have their own rows. Merged-away source tickets are excluded.

The current backlog includes unresolved tickets created before the range's end, including tickets older than its start. Its age buckets use the report's generation time. This is the backlog now, rather than a reconstruction of what the queue looked like on a past date.

First-response, next-response and resolution compliance use the stored SLA policy and business-hours calendar for each ticket. They include every recorded cycle. Only a public answer in time meets a response target. **Ended without an answer** counts response waits that Solved or Closed ended before their due time although nobody had answered. They are neither met nor breached and stay out of the rate, so a figure can be lower than in versions before 0.4.160, which counted them as met. Closing still meets a resolution target. The displayed numerator is commitments met; the denominator is met plus breached. Overdue active commitments count as breached. Pending commitments that have not breached and tickets without SLA records are shown separately. Calendar pauses, holidays and due times come from the SLA records; opening a report does not change them. The panel shows the oldest and newest record times so a lead can judge freshness.

Reopen rate counts distinct tickets that returned to an active status after a recorded resolution, divided by tickets with a known resolution. Repeated reopenings also appear as an event count. Imported history without an observed native resolution boundary is unknown. Import initialization and ordinary field edits do not establish that missing history. Unknown imported history is excluded from both halves of the reopen rate; raw recorded event counts remain inspectable. Handle time adds recorded timer sessions that overlap the range, including work on older matching tickets. Concurrent operators' work counts separately. A manual duration correction is split proportionally across the original session's dates. Group handle time by agent, request form or the visible custom field named Intent. A restricted Intent field remains hidden from a role that cannot read it. Missing form, intent or timer history is shown without estimating work.

**Team summary CSV** contains every metric, grouping, numerator, denominator and definition from this panel, without sampling. It uses the same filters and formula-safe CSV cells. Report access requires report viewing permission; downloads also require data export permission and a recent security check. Collaborators cannot read reports or timers.

## Scheduled CSV

A lead with report and export permission can open **Create a report schedule** in the team report. Choose daily or weekly delivery, a local hour, filters and workspace teammates. Daily reports cover the previous complete local day; weekly reports cover the previous seven complete local days. The selected workspace timezone controls the boundaries, including daylight-saving changes. A missing local delivery hour runs at the first valid later hour; a repeated hour has one delivery window.

Recipients must be current workspace members with both report and data export permission. Customer addresses, including imported customers, cannot be selected. Each recipient's current role is checked again when the report is prepared and sent. Removing access prevents delivery; removing the creator's access pauses the schedule. Reports use each recipient's field visibility. Pause, resume or delete a schedule from its list.

Each recipient gets at most one send attempt for each schedule window. A rejected or uncertain send is recorded and is never automatically replayed. Local development suppresses external mail. Installation export/import preserves report settings, timers, links and history; restored schedules are paused and pending sends cannot restart. Contact erasure removes the contact's timers and problem preview data.

Workload can also be grouped by **Account**, using each requester’s current explicitly linked company. Unlinked requesters have a **No account** bucket. Email domains never assign accounts. Account rows include complete incoming, resolved and backlog totals and appear in manual and scheduled team CSV exports. The team report API (`GET /api/dashboard/projects/:projectId/reports/team`) and both manual and scheduled team CSVs include complete `breakdowns` for agent, team, channel, brand, account and tag. Each row publishes response and first-resolution sample counts, median and nearest-rank p90 (milliseconds), latest-cycle CSAT positive/rated counts, all three persisted SLA met/breached/pending/ended_without_answer counts and denominators, recorded AI closures and failed/uncertain generation attempts. Reopen rows publish their known-resolution denominator, distinct reopened tickets and event count; workload rows also include the current backlog’s oldest age and five age buckets for each dimension. Missing measurements stay null or unknown. AI handed-off counts tickets with a causal receipt committed in the same atomic batch as a successful model-requested human transfer. Historical assignments without this receipt remain unattributed. Assignment handoffs separately count any observed ticket assignment; AI-authored closure does not establish containment or verified customer recovery. Latest-cycle CSAT here includes reopened cycles; the original daily-volume satisfaction rate above remains limited to currently resolved conversations. Use **Report metric** in the existing team table to inspect workload, backlog age, timing samples, satisfaction, each SLA commitment, reopened requests or recorded AI outcomes. **Group by** applies each metric to agent, team, channel, brand, account or tag. The displayed samples, numerators, denominators, pending counts and unknowns match the API and team CSV. Wide tables scroll within the card. Procedure-version attribution is pending.

### AI containment

Choose **Report metric → AI containment** in the existing team table. The API and manual/scheduled team CSVs expose the same `ai.containment` figures for all six groupings.

Participating tickets have an admitted automatic-reply generation, a confirmed AI answer or a causal AI handoff. Draft suggestions and human-only tickets do not establish participation. **Contained** requires a currently Solved or Closed, AI-only ticket with complete native history and no human/assisted answer, assignment handoff, reopening, unknown answer or noncompleted automatic generation anywhere in its history. A recorded human answer, handoff or reopening makes a participating ticket **Not contained**. Other participating work stays **Unknown**, including open, queued, failed, uncertain, erased and incompletely observed history. Imported history cannot establish complete native containment.

The containment rate is contained tickets divided by **all participating tickets**, including unknowns. Each ticket contributes once per group; zero participation has no rate. This describes observed AI-only service, not technical verification that the customer's issue was fixed. **Customer confirmed** separately counts contained tickets whose latest resolution has an explicit customer recovery answer. A positive satisfaction score alone never provides that confirmation; a reopen removes prior containment and current confirmation.

Satisfaction results distinguish the signed response link’s issuance surface (**email** or **portal**) from the invitation’s email transport. A link remains bound to the same customer and resolution cycle, and email/portal use the same invitation and single-use revision. Widget responses remain identified as widget feedback. Previously unrecorded response surfaces appear as **unknown**; existing signed links remain valid. The additive `244_csat_response_surface.sql` migration preserves existing feedback and adds this metadata without sending invitations.

## Before you switch on

**Reports → Before you switch on** shows recent customer messages in three columns: what the customer wrote, what your manager (your support agent) would have done, and what happened. Totals and what the manager needs from you are at the top. Nothing on the page is sent, and it works with sending off. Settings → Email links to it while sending is off.

**Count rows, then check the original desk.** Consecutive customer messages on a ticket normally count once, at the last message. A recorded message keeps its own row. Automatic mail is excluded. An imported opening pasted into a chat can make four observed turns look like five rows. Recording the same reply on the copy can turn two answered rows into three. A ticket only in the other desk is absent. HappyToHelp does not search across desks or match by wording. Keep the original desk in charge and reconcile the ticket number, sender, customer turn and timestamps there.

**What to check before switching on** links to money, holds, possible overlapping replies and missing outcomes. An outside answer and a proposal to reply on the same row can overlap even if sending is disabled. Confirm who will reply. Read the latest public replies and private notes. An acknowledgment can leave a promise due. A saved reply alone proves neither delivery nor resolution.

HappyToHelp shows its own replies and their email status. Mark an outside outcome only if you know it. Your manager cannot overwrite your mark. Use **That’s wrong, clear it** to withdraw it. A judgment based on that answer is removed too. Without another reply on file, the outcome becomes unknown and the text and time drop out of the comparison. A mark alone supplies neither words nor a timestamp. An outside answer dated before the customer's message cannot answer it: the row shows it as an earlier answer and counts as unknown.

**Words in the latest proposals** counts your manager’s own grades. The first proposal and its grade, when saved, appear beside the latest revision. A rewrite starts without a grade. Older rewrites may have lost the original. First and latest counts overlap. A revision written after seeing your team’s reply cannot show how the first try went. The records cannot prove what the manager saw.

Check money even on a good grade or with no grade. For example, a first proposal might promise a $40 refund that your team only said was pending. A corrected draft leaves that promise visible for review. An ungraded $25 credit needs checking too. When the real words are missing, nobody can say what the team promised.

**Who served the customer better** counts separate service judgments on routing, mail and outcomes. A good word grade alone adds no tie. **Nobody can tell** means someone judged the evidence inconclusive. Rows still awaiting judgment are separate.

**Held** means your manager would have waited. **Held for your input** means it recorded something it needs from you. The same message can also have an action or reason. Where neither was recorded, the reason is unknown. A proposed reply tells you what your manager might say. It implies no approval or handoff.

**If you switch on** counts replies that would go out without you under today's rules, written answers that would wait (including held drafts), holds without a proposed reply and messages that get no reply. Each reviewed row counts once. The breakdown of holds shows how many need your input and how many include a proposed reply. These can overlap. A reply that names a sum which is in no published help article counts as waiting. Your manager's answer on whether a reply decides about money is not part of what is recorded, so the page says how many of those that go out speak of money: your manager is asked to look at each once more, and what it says decides about money waits for you. If your policy holds every mention of money, they all count as waiting and the page says so. The median runs from the last customer message in each reviewed row to the first saved reply here (including an import), or the recorded outside answer when there is no reply here. The median excludes missing times, replies dated before the customer message and imported rows with only the ticket creation time. A copy can start a later clock. This cannot measure the manager’s response time. If your policy lets small sums go without you, some replies counted as waiting would go out.

**What HappyToHelp itself would have done** stands under each imported message, whoever writes the answers: whether it opens a ticket, joins one that is open, waits in Suspended mail or counts as a second copy, who in your team is told and when, and what the customer gets by mail. It follows the same rules as live mail, with the notices, business hours, promised times and rules you have published today. It shows, for example, when HappyToHelp keeps a ticket open after an answer because another matter in it still waits. A panel at the top adds these up and names what an import cannot show, such as mail that a mail server had marked as spam. Working this out opens no ticket and sends nothing.

This works on imported history too, for up to 90 days, so you can see it before the first reply goes out from here. The manager gets each message as it stood when the customer wrote, with your team's earlier answers and your help articles from that time. An answer it wrote again after the first try is marked. HappyToHelp does not know who still pays you: give your manager a list of today’s customers and it leaves everybody else out. The page says how many messages that is and lists them under **Left out: not a customer today**.

Under each reply the manager would have sent, **Where this is written down** lists its dates, amounts, order numbers and payments with the record that carries each: something another tool recorded, an earlier message in the ticket, a published article or the customer's details. It reads **No record found** where there is none, **Only the customer says this** for the customer's own claim, and shows a record that says something else. It does not say that a statement is true, and a record you may not open is not shown. The same list is on the page where you approve a message.

Reading the page needs the reports permission, and marking what happened needs the reply permission. Each person sees only the tickets they can already open. Erasing any message in a ticket also removes everything recorded about that ticket here.

## Reports across separate brands

The native API `GET /api/management/projects/:projectId/brands/reports` accepts
an explicit comma-separated `projects` selection containing this workspace and
up to 19 others, plus the ordinary report period/start/end parameters. Every
selected brand requires current membership and report viewing permission. The
response includes each brand's metrics and timezone, additive volume/resolution
counts and correctly weighted AI/CSAT rates. It excludes customer identities and
comments, does not combine medians or percentiles, and explains the selected
scope. Revoked or inaccessible brands refuse the entire request rather than
silently omitting data. Use the individual brand report door for CSV exports.
This API does not grant shared administration or move customers between brands.

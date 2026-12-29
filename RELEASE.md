# HappyToHelp 0.4.160

**Your response figures can fall after this update.** Solving or closing a ticket used to count as meeting its response target even when nobody had answered the customer. Now only a public answer in time meets it. The team report, its CSV, the scheduled CSV and the ticket itself show such tickets as **Ended without an answer**: not met, not breached, and outside the rate. A target that was already late stays breached. A private note is not an answer. Closing still ends the wait, and a new customer message still opens a new one with the same deadlines as before. Resolution targets still end on Solved. [How targets are counted](https://github.com/just-every/run-happytohelp/blob/v0.4.160/docs/workflows.md#sla-policies-and-alerts).

**Tickets you closed before the update are corrected too**, each time a figure is read, from the saved history of their answers. No stored record is changed. CSV files that were already downloaded or mailed keep the old figures, so do not compare them with new ones.

**Merging no longer hides a customer who still waits.** A question on a merged ticket now waits on the ticket you keep. Its Inbox row says **Merged question waits**, **Merges and partner threads** in the Ticket panel says since when, the response target counts from the question, and the agent's waiting list keeps the ticket. Your next public reply there ends the wait, and undoing the merge gives the question back. If the merged ticket belongs to a different customer, a reply on the kept ticket does not reach them: the page says so. Merges made before this version are covered as well: the waiting mark at once, the response target when the ticket is next opened or changed. A merged ticket is still left out of the team report. [Merging](https://github.com/just-every/run-happytohelp/blob/v0.4.160/docs/macros-and-teamwork.md#merge-duplicates-and-work-with-partners).

**For an owner who moves from another desk**
- **Inbox check** says when the newest message in the uploaded Zendesk file was written, with the time zone. Later tickets and replies are not in the file. A review from before 0.4.160 says so only after **Review again**.
- A finished import is no longer headed **Complete** when some of its tickets are not in your Inbox. It says, for example, **0 of 9 tickets in your Inbox**. The short list **Your imports** still shows the state of the import alone.
- **Check in Inbox** now finds eight-digit Zendesk numbers. The search takes the original number with or without `#`.
- In **Reports → Before you switch on**, an outside answer dated before the customer's message is shown as an earlier answer and counts as unknown.
- The page of an approved request says what became of its email, also when nobody knows whether it left. While agents are paused the page has no Approve, and a yes given during a pause is not used up.

**For an agent**
- `happytohelp.files.add` names earlier emails that carried exactly the same file: to whom, when, on which ticket and what the email provider said. Mail on tickets the agent may not read is only mentioned. Nothing is refused. [Files](https://github.com/just-every/run-happytohelp/blob/v0.4.160/docs/AGENT-DOOR.md).
- `happytohelp.conversations.list` with `needs_reply` names up to 20 tickets in `older_waiting`, longest wait first, each with its `id` here and its number in the other desk. `more` counts the rest. Only tickets this agent may read are named or counted.
- `merged_waiting` on a row of `happytohelp.conversations.list` names the merged ticket, its first unanswered message and the time, and says whether a reply on this ticket reaches that customer. `needs_reply_message_id` can be null on such a row.
- When `happytohelp.conversations.draft` refuses an outdated draft, the answer now says how to keep both corrections: put your change into the latest draft text and save the combined text. Before, passing the new `draft_id` with the old text could remove a colleague's correction.
- `happytohelp.switch_on.read` marks an outside answer from before the message with `before_message`.

**Known limits**
- The response target of a merged question uses the policy of the ticket you keep. A question from a different customer gets no target there, only the waiting mark, and so does a question on a kept ticket that is Solved or Closed.
- Under a lasting yes, the same bill in other words, or a bill meant for another customer, is still sent. The agent is now told about the earlier email, but nothing stops it.
- The file comparison is by content. A bill saved again as a new PDF counts as another file.
- A displayed short reference such as `#MI_35D87` can return no search results. Use the original ticket number.

### Upgrading from 0.4.159

Keep rer 0.2.282, local edits, permissions and holds. Migration `389_sent_files.sql` is required. For an older installation, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.160/CHANGELOG.md) and apply their migrations once, in order.

1. Pause agents, timers, consumers and writers, and let active writes and mail settle. Record pending work. Stop local dev with `rer dev --stop`. Back up the complete latest state together, including SQLite sidecars, settings, bindings and files. For a hosted installation, record the serving Worker and back up D1, R2 and Durable Objects together.
2. Apply `389_sent_files.sql` once after 388 on the same stores. It adds one index, `media_sent_size`, and changes no record. If your installer applies migrations, check its ledger.
3. Start 0.4.160 on the same stores. Open **Reports → Team report** and one ticket that was solved without an answer: it reads **Ended without an answer**. Tell whoever follows your response figures that they can be lower from now on, also for past dates.
4. Check the Inbox for **Merged question waits**: earlier merges can bring back customers who were never answered.
5. If a script reads the team report, its CSV or a ticket's deadlines, it finds the new figure `ended_without_answer`, and `answered` and `outcome` on each deadline. The old fields keep their names.
6. Refresh `tools/list`. Check uncertain deliveries with the provider, and do not repeat them. Approve nothing just to clear a queue. Resume when the responsible person agrees.

### Returning to 0.4.159

Pause, settle and back up as above, then stop 0.4.160. For inspection only, open the signed 0.4.159 code on a stopped, isolated copy of the latest stores and bindings, with delivery blocked. Never put an old backup over later work. The index can stay, and 0.4.159 ignores it. It counts closed tickets as met again, hides merged questions that still wait, can use up a yes given during a pause and does not name earlier emails. Go forward again to 0.4.160 or a repair on the latest state before you resume work.

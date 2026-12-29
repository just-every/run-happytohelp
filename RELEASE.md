# HappyToHelp 0.4.159

**Review a corrected Zendesk file again.** In **Settings → Move in existing support history**, uploading identical bytes opens the saved review. A completed plan could look successful even after an earlier Undo removed the tickets. Nothing comes back automatically. The original reviewer with import permission can open the latest completed or undone upload and choose **Review again**. Read **Needs fixing** and **Ticket contents**. Only **Approve and import** on the new plan brings in the records it accepts. [Recover a corrected upload](https://github.com/just-every/run-happytohelp/blob/v0.4.159/docs/moving-in.md#recover-a-corrected-zendesk-upload).

**Do not undo live work to correct one ticket.** Undo can remove unrelated tickets in the same import and stop partway. An owner’s upload skips the whole conflicting ticket. An agent’s import can keep the old comment and accept later replies and notes. Reopen both the affected ticket and an unchanged one by their original Zendesk numbers. Check public replies and private notes separately, even when counts and IDs agree. A private note cannot correct a public reply.

**Known Inbox limitation.** A displayed short reference such as `#MI_35D87` can return no search results. Use the original ticket number.

**Return to a reply in the same Inbox tab.** Editing and sending wait for the conversation and saved draft checks. If a check stalls, switch chats and come back. Use **Retry** after an error. Copy any memory-only text before reloading or closing the tab. Use **Internal note** for a private handoff. [Check a draft](https://github.com/just-every/run-happytohelp/blob/v0.4.159/docs/keep-your-desk.md#return-to-a-reply-in-the-happytohelp-inbox).

**Compare first and revised proposals** in **Reports → Before you switch on**. Check money promises even on ungraded drafts. A revision made after seeing the answer cannot show how the first try went. Missing originals stay unknown. Totals count saved rows, so a copied conversation can count twice. A proposal proves neither delivery nor approval. [Read the comparison](https://github.com/just-every/run-happytohelp/blob/v0.4.159/docs/reports.md#before-you-switch-on).

### Upgrading from 0.4.158

Keep rer 0.2.282, local edits, permissions and holds. No migration is required. For an older installation, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.159/CHANGELOG.md) in order.

1. Isolate outbound delivery, including managed mail. Pause agents, timers, consumers and writers. Record pending work and let active writes settle. Preserve unsent tab text privately. Stop local dev with `rer dev --stop`. Back up the complete latest state together, including SQLite sidecars, settings, bindings, original files and decision history. For hosted installations, record the serving Worker and preserve D1, R2 and Durable Objects together.
2. Open 0.4.159 in isolation on that state. Check import histories, committed progress, local notes, later edits, restrictions and erasures. Leave incomplete reversals with the reviewer. Never delete later work or remove access to get past a conflict. Keep erased data out.
3. If records are missing after an earlier Undo, compare the complete corrected source and a fresh **Reports → Export workspace conversations (JSON)** download. Check its scope and time, then compare `messages` and `privateNotes` separately. Keep attachments separately. A ticket omitted from the file needs its own source and review. On the agent path inspect refusals and read each ticket and its notes by number. An export of the agent’s work can omit untouched imports.
4. Reconcile pending actions and deliveries. Do not replay an uncertain send, approve queued work to clear it or switch on sending as part of the upgrade. Keep holds until the responsible person authorizes resumption.

### Returning to 0.4.158

Repeat the isolation, pause and backup steps. Stop 0.4.159. For inspection only, open the signed 0.4.158 code on the same latest isolated stores and bindings. Never restore an old snapshot over later work or reset the installation. Keep delivery blocked independently, including managed mail. Leave timers, agents, writers and consumers stopped.

0.4.158 looks up the original file digest and can miss newer numbered reviews or report success for missing tickets. It cannot safely process a numbered review. Do not upload, approve, resume, discard or undo imports there. It also lacks the pending draft protection and can lose first-proposal evidence on revision. Return to 0.4.159 or a forward repair on the latest state and check each review, restriction, erasure and delivery before resuming work.

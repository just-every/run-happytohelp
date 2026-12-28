# HappyToHelp 0.4.149

You can [ask Freshdesk to notify one colleague](https://github.com/just-every/run-happytohelp/blob/v0.4.149/docs/keep-your-desk.md#ask-freshdesk-to-notify-a-colleague) when HappyToHelp adds a new private draft or question for a waiting customer. **It starts off. A person still checks and sends the reply.**

**Before you choose anyone**, check your firm’s rules. Freshdesk may email the whole private note and customer details, even when HappyToHelp mail is off. Check the mailbox, aliases, forwarding, device previews, Freshdesk templates, watchers and automations. Other people may see copies. [What leaves and what stays](https://github.com/just-every/run-happytohelp/blob/v0.4.149/docs/PRIVACY.md#a-help-desk-you-keep).

- In **Settings → Your help desk → Notify a colleague in Freshdesk**, an owner or admin with import permission can choose another verified, active, full-time support agent with all-ticket access. Check the desk, agent number, name and address. Confirm that only that colleague uses the mailbox and your firm allows the disclosure. If the existing connection cannot check the directory, leave this off. Never grant more access for notifications.
- This applies to eligible new notes from any **Look and work** key on that desk, including replacement drafts. The desk and staff checks use Freshdesk API calls. If the identity or access no longer matches, the choice turns off at the next check. An outage can stop a draft. Check recent tickets in Freshdesk. A request does not tell us whether Freshdesk tagged anyone, sent mail or reached a phone.
- **Turn off notifications** on the same page, even during a pause. Work already under way may finish. Turning it off cannot recall copies. The [desktop timer](https://github.com/just-every/run-happytohelp/blob/v0.4.149/docs/keep-your-desk.md#get-a-desktop-notice-for-freshdesk) and its optional `--notify` setting are independent. Neither is required for this choice.

If the result is uncertain, check the ticket and desk records. Never repeat a draft to chase an alert. While a requested note is missing, HappyToHelp holds further writes to that ticket. Handle it in Freshdesk. Finding the note proves only that it is there.

We checked fictional tickets and captured requests locally. These checks do not measure delivery, staff response or time saved.

After `reply_unconfirmed`, stop. Do not try again, change recipients or ask for approval again. Check delivery for each person with your mail provider. Even a changed message can reach someone twice.

### Upgrading from 0.4.148

Keep the same data and run one version at a time. There is one database change. No new agent permission or Worker setting is needed.

1. Check interrupted work and settle open approvals. Let queued mail finish. Let scheduled mail go out or cancel it first. A scheduled reply due during a pause is cancelled. Check uncertain deliveries with the provider for each recipient. Leave anything still unclear marked as such.
2. Choose **Pause agents** on `/agents`. If you use the timer, run `node scripts/desk-watch/main.mjs look` and check that it reports the pause. Let an active look finish and check again. **Keep the timer history. Do not run `off`.**
3. Stop writers and drain schedules, consumers and delivery. On your computer use `rer dev --stop` and back up the installation, settings, data and timer history together. For a hosted copy, record the Worker and its bindings and back up D1, R2 and Durable Objects together.
4. Apply `388_freshdesk_reviewer.sql` once after 387 and start 0.4.149 on the same stores. Check the migration ledger if your installer applies migrations. It adds one nullable text column, `outside_desks.reviewer_json`. Existing desks start with no colleague. Check **Off** on a connected Freshdesk. Upgrading and choosing someone leave old notes alone. Refresh `tools/list`, check your rules and grants, then resume.
5. If you use the timer, refresh its copied program after resuming. Run `node scripts/desk-watch/main.mjs on` from 0.4.149 with all your usual options. Keep `--notify` only if you want desktop notices. Keep `--app`, your interval and `--agent codex` if you use them. Omitted options return to their defaults. Check `status` and the ticket history.

Save any local changes and reapply them after updating. From an older version, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.149/CHANGELOG.md) and apply their migrations once, in order.

### Returning to 0.4.148

**Before switching versions**, settle work, pause and wait as above. In 0.4.149 choose **Turn off notifications** on each connected Freshdesk. Reopen the page and verify **Off**. The older code ignores a saved choice. Leaving it on could enable it again on a later upgrade. Check any requests already in progress. Resolve uncertain work before going back.

Stop, drain and back up as above. Restore the 0.4.148 code and settings on the same stores, or the recorded Worker and bindings. **Keep the column, migration ledger, existing notes, later writes and timer history.** Do not undo the SQL, rewind the data or replay jobs, approvals, sends or desk requests. Refresh tool discovery, check rules and grants, then resume. Run `on` from 0.4.148 with the same timer options and check `status`. Desktop notices and question references still work separately.

On a later upgrade, leave 388 recorded, check **Off** and choose again only after checking access and mailbox use. No earlier note needs a notification request. Before going back further, read each earlier release’s limits. Below 0.4.144 a partly accepted reply can go out twice. Where the Business may only ask, never go back past 0.4.131.

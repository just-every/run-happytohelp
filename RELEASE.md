# HappyToHelp 0.4.154

**Check a job card before asking the team.** If you use Claude Code with the Freshdesk or Zendesk timer, you can now choose a folder of numbered text files or a read-only tool on a service you trust. [Job cards](https://github.com/just-every/run-happytohelp/blob/v0.4.154/docs/keep-your-desk.md#let-your-agent-check-a-job-card) are off by default. Your model can see the card. Each service you choose can learn the waiting ticket number.

Permission to read alone is insufficient. Check for older rules against telling customers what their own cards record. The timer leaves your rules alone. It shows the current local time and, for files, the last save time. Use the time recorded on the card for the job. A person checks the private draft against the latest facts and sends the reply. A card change alone does not start the agent again.

In five out of five fictional starts with cards, the model opened the card before drafting. The dates were mixed and a rule forbade confirming a job, so we cannot tell whether cards reduced questions. In a separate short text replay with matching dates and permission to share the record, the model answered two of five tickets without asking the team. No time saving was measured.

### Upgrading from 0.4.153

No migration, new permission or Worker setting is required. Keep rer 0.2.282 and preserve local edits. From older versions, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.154/CHANGELOG.md) in order. Keep learning from changed drafts off until earlier rules and approvals have been checked.

1. Settle or cancel scheduled mail. Check interrupted work and uncertain deliveries without repeating them. Choose **Pause agents**, let active work finish and stop writers, consumers and delivery. Leave a timer you already use in place. While agents are paused it starts nobody.
2. Stop local dev with `rer dev --stop`. Back up the installation, configuration and stores together with `~/.config/happytohelp/desk-watch` from the computer that runs the timer. For a hosted installation, record the Worker version and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.154 on the same stores in isolation. Check access, erasures, holds, rules, approvals and drafts before reopening. Use only the latest intact, verified backup taken after erasures if recovery is needed. [Do not use a journal restore](https://github.com/just-every/run-happytohelp/blob/v0.4.154/OPERATIONS.md#check-a-recovered-desk-before-opening-it).
4. Resume agents. **If this computer already uses the timer,** immediately run `node scripts/desk-watch/main.mjs on` from the 0.4.154 folder with all your earlier options. If you forgot them, look in `~/.config/happytohelp/desk-watch/settings.json`. If you never chose `--words`, leave it out, although the file shows some. The command stops with an error while agents are paused. It replaces the program and keeps the history, so messages that already had a start get no second one. The update turns on no job cards. Never use `off` for an update. It deletes the history. If you had no timer, leave it off.

### Returning to 0.4.153

1. **To remove just the card tools, stay on 0.4.154.** Let current work finish. Run `node scripts/desk-watch/main.mjs on` again with your other options, leaving out `--also`, `--share-ticket-number` and `--cards-for-model`. Check `node scripts/desk-watch/main.mjs status`. This keeps the history of starts. It leaves the keys, connections and facts already in drafts or other records in place. Revoke keys separately with their issuers if needed.
2. For a full return, remove any card tools as above before pausing. Settle, pause, drain and back up as for the upgrade. Stop 0.4.154. Start 0.4.153 on the same stores with the recorded settings and bindings. Keep later writes, erasures, holds and timer history. Never replay work or rewind data.
3. Check the desk as above, then resume agents. For an existing timer, immediately run `on` from the 0.4.153 folder with the same remaining options and check `status`. The timer runs a copy until you replace it. The older command rejects card options and leaves the existing timer unchanged. Never use `off` to change versions.

Keep replies on hold for human review. Stay isolated if anything is uncertain.

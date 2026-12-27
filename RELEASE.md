# HappyToHelp 0.4.147

A customer can write while your computer’s copy of HappyToHelp is down. When the [timer brings it back](https://github.com/just-every/run-happytohelp/blob/v0.4.147/docs/keep-your-desk.md#bring-happytohelp-back-after-a-restart), the app can respond before it has read your desk. If the first check finds no work to start, the timer now waits briefly and checks the local queue once more. That gives your agent another chance to draft. A slow desk can still miss that check.

**If you use a timer**, run `node scripts/desk-watch/main.mjs on` again from the updated folder with all your usual options. This refreshes its copy and keeps its history. Keep `--app` only if you want automatic return. A manual Stop still holds. **Pause agents** allows app return and prevents agent starts. Updating the app alone turns nothing on.

**How to tell what happened**

- `status` records when the timer brought the app back. **Settings → Your help desk → Last look** shows when HappyToHelp looked at your desk.
- A [start attempt](https://github.com/just-every/run-happytohelp/blob/v0.4.147/docs/keep-your-desk.md#what-the-message-counts-mean) shows how many messages prompted the attempt. Check the ticket for a private note. A note can take a message out of the count while the customer still needs an answer.
- Each start uses your Claude or Codex plan. The extra check can use that plan sooner, even if a teammate would have answered before the next interval. Tickets, names, email addresses and private notes your agent reads can go to its model provider. Notes go to your desk. A **Look and work** key cannot answer customers. The Freshdesk key has its creator’s rights. Read about [privacy on your computer](https://github.com/just-every/run-happytohelp/blob/v0.4.147/docs/PRIVACY.md#on-your-own-computer).
- When revising a draft, include both decisions in one line if the team still needs to answer both. A new question replaces the one above the previous draft. The tool explains this and leaves the wording to your agent.

**Reports and articles**

- The Backlog age card shows the oldest unresolved ticket’s age without rounding up to a new day. It describes tickets still unresolved when the report ran. It cannot reconstruct an earlier closing count. In Workload, the metric follows the selection when you go Back, and first responses under a second show milliseconds.
- Multilingual Help Center links show the language that opens. In the editor, check the saved time in a version preview and look for repeated headings in the plain-text article preview.
- Article analytics shows the filters applied to the current report and flags search counts that cover only the top 100 groups.

We tried fictional tickets with a local app and stand-ins for the timer, desk and agent. No live desk, real model, reboot or sign-in was tested. The extra check depends on a successful return and makes no promise about when a draft will appear.

After `reply_unconfirmed`, stop. Do not try again, change recipients or ask for approval again. Check delivery for each person with your mail provider. Even a changed message can reach someone twice.

### Upgrading from 0.4.146

There is no migration, new agent permission or Worker setting. Keep the same data and use one version at a time. If you have a timer, it keeps a copy of its program. **Run `on` again after updating. Do not run `off` first.** That would erase its record of messages.

1. Check interrupted requests and settle open approvals. Let queued mail finish and let scheduled mail go out or cancel it before pausing. A scheduled reply due during a pause is cancelled. For each uncertain delivery, compare HappyToHelp with the provider for each recipient. Leave anything still unclear marked as such.
2. Choose **Pause agents** on `/agents`. If you use the timer, run `node scripts/desk-watch/main.mjs look` and wait until it reports the pause. If another look is running, let it finish and check again.
3. Stop writers and drain schedules, consumers and delivery. On your computer, stop the app with `rer dev --stop` and keep the installation, local data, settings and timer history together. For a hosted copy, record the Worker and its bindings and back up D1, R2 and Durable Objects together.
4. Start 0.4.147 on the same stores. Keep the migrations and their ledger. Refresh `tools/list` and check your rules and grants. Resume when ready.
5. If you use the timer, run `node scripts/desk-watch/main.mjs on` from 0.4.147 with all your usual options, including `--agent codex` if you use Codex. Add `--app` only if you want it. A missing option goes back to its default. `on` needs the app running and agents resumed. Check `status` after the first run.

If you changed your copy, save those changes and reapply them after updating. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.147/CHANGELOG.md) and apply their steps and migrations once, in order.

### Returning to 0.4.146

**To undo just the automatic start,** run `on` again with your other options and leave out `--app`. This keeps the timer and its history. `off` removes both and leaves the agent's key in place. An app already running or starting may stay up. Use `rer dev --stop` to stop it.

**To go back to 0.4.146,** settle, check, pause, wait and back up as above. Resolve any interrupted work first. Restore the 0.4.146 code and settings on the same stores, or the recorded Worker and bindings. Keep the migration ledger. Refresh tool discovery, check rules and grants, then resume. If you used the timer, run `on` from 0.4.146 with all your usual options, including `--app` if you had it. This replaces the timer's program and keeps its history. After the app comes back, a message it learns of too late for the first check can wait until a later interval.

Never replay jobs, approvals, sends or provider requests to find out what happened. Before going back further, read each earlier release's limits. Below 0.4.144 a partly accepted reply can go out twice. Where the Business may only ask, never go back past 0.4.131.

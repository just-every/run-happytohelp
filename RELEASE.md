# HappyToHelp 0.4.146

If a customer writes while your agent is working, the timer now checks again after the work finishes. You can also ask the timer to bring HappyToHelp back after a restart on [your own computer](https://github.com/just-every/run-happytohelp/blob/v0.4.146/docs/keep-your-desk.md#on-your-own-computer-without-a-cloudflare-plan).

**Choose what starts on your computer**

- **By hand, as before.** The update turns nothing on. Start HappyToHelp with `rer dev --detach`. You can ask your agent to look whenever you like.
- **Just the timer.** Run `node scripts/desk-watch/main.mjs on` to check for waiting messages every five minutes by default. You still start the app yourself.
- **The timer and the app.** With HappyToHelp running, follow [Bring HappyToHelp back after a restart](https://github.com/just-every/run-happytohelp/blob/v0.4.146/docs/keep-your-desk.md#bring-happytohelp-back-after-a-restart). Add `--app` to `on` in the same folder. The timer can restart that copy if `rer` reports an unexpected end. On a Mac you need to sign in first. On Linux the next scheduled check can start it.
- **Your stop holds.** After `rer dev --stop` or Ctrl+C, start the app yourself. **Pause agents** lets the app come back but keeps the agent paused. Run `node scripts/desk-watch/main.mjs status` to see what happened.

**What the timer checks**

After each successful run, the [timer](https://github.com/just-every/run-happytohelp/blob/v0.4.146/docs/keep-your-desk.md#start-your-agent-only-when-a-customer-waits) checks for new messages. If it sees one waiting, it can start your agent again immediately. Otherwise it waits 20 to 80 seconds and checks once more. A message your desk reports late, or one that arrives after a quiet check, can still wait until a later interval. A manual `look` checks once.

An interrupted start counts as a failure. The first retry for that message alone is due 30 minutes after the start if the customer still waits. A new message can start your agent sooner. Check the ticket and the last run before acting on an uncertain result.

**What stays the same**

- A **Look and work** key lets the agent leave private notes. A person sends answers. **Look only** cannot leave notes. The Freshdesk key itself has its owner's rights in Freshdesk.
- No Cloudflare plan is needed for a local copy. Freshdesk needs API access. Each start uses your Claude or Codex plan. Your agent sends what it reads, including tickets, names, email addresses and private notes, to its model provider. Notes go to your desk. See [local privacy](https://github.com/just-every/run-happytohelp/blob/v0.4.146/docs/PRIVACY.md#on-your-own-computer) and [mail through Run Edit Run](https://github.com/just-every/run-happytohelp/blob/v0.4.146/docs/PRIVACY.md#mail-through-run-edit-run).
- After `reply_unconfirmed`, stop. Do not try again, change recipients or ask for approval again. Check delivery for each person with your mail provider. Even a changed message can reach someone twice.

We used fictional tickets and stand-ins for the desk, agent and scheduler. We tested ending and starting the local app. We did not restart a computer, test a real sign-in or use a live help desk or agent.

### Upgrading from 0.4.145

There is no migration, new agent permission or Worker setting. Keep the same data and use one version at a time. If you have a timer, it keeps a copy of its program. **Run `on` again after updating. Do not run `off` first.** That would erase its record of messages.

1. Check interrupted requests and settle open approvals. Let queued mail finish and let scheduled mail go out or cancel it before pausing. A scheduled reply due during a pause is cancelled. For each uncertain delivery, compare HappyToHelp with the provider for each recipient. Leave anything still unclear marked as such.
2. Choose **Pause agents** on `/agents`. If you use the timer, run `node scripts/desk-watch/main.mjs look` and wait until it reports the pause. If another look is running, let it finish and check again.
3. Stop writers and drain schedules, consumers and delivery. On your computer, stop the app with `rer dev --stop` and keep the installation, local data, settings and timer history together. For a hosted copy, record the Worker and its bindings and back up D1, R2 and Durable Objects together.
4. Start 0.4.146 on the same stores. Keep the migrations and their ledger. Refresh `tools/list` and check your rules and grants. Resume when ready.
5. If you use the timer, run `node scripts/desk-watch/main.mjs on` from 0.4.146 with all your usual options, including `--agent codex` if you use Codex. Add `--app` only if you want it. A missing option goes back to its default. `on` needs the app running and agents resumed. Check `status` after the first run.

If you changed your copy, save those changes and reapply them after updating. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.146/CHANGELOG.md) and apply their steps and migrations once, in order.

### Returning to 0.4.145

**To undo just the automatic start,** run `on` again with your other options and leave out `--app`. This keeps the timer and its history. `off` removes both and leaves the agent's key in place. An app already running or starting may stay up. Use `rer dev --stop` to stop it.

**To go back to 0.4.145,** settle, check, pause, wait and back up as above. Resolve any interrupted work first. Restore the 0.4.145 code and settings on the same stores, or the recorded Worker and bindings. Keep the migration ledger. Refresh tool discovery, check rules and grants, then resume. If you used the timer, run `on` from 0.4.145 with your usual options, without `--app`. This replaces the timer's program and keeps its history. Start the app yourself after a restart. New messages during work can wait until the next interval.

Never replay jobs, approvals, sends or provider requests to find out what happened. Before going back further, read each earlier release's limits. Below 0.4.144 a partly accepted reply can go out twice. Where the Business may only ask, never go back past 0.4.131.

# HappyToHelp 0.4.148

The person who checks Freshdesk drafts can now [turn on desktop notices](https://github.com/just-every/run-happytohelp/blob/v0.4.148/docs/keep-your-desk.md#get-a-desktop-notice-for-freshdesk). A colleague can answer a question on the ticket to ask for one more draft. **A person still sends the reply.**

**On one private computer**

- With your own **Look and work** key, add `--notify` to the timer’s `on` command. Keep your usual options. For example, `node scripts/desk-watch/main.mjs on --notify --every 1` checks every minute while the computer is awake. Notices are off by default.
- The signed-in desktop can show that a private draft or question is ready. Check recently updated open tickets in Freshdesk. Several notes can share a notice. It contains no customer name, message, reference or link. Anyone looking at the screen or its history could see that work is waiting. The timer does not contact an assignee. Each installation keeps its own history.
- A new question from an eligible Freshdesk work key has a reference even with notices off. To answer just that question, start a **new private note on that ticket** with its reference and colon, then the fact. For example, `Q7AC931: We accept repairs on Wednesdays from 1.30 pm.` Use the actual reference. An edit or an ordinary note does not request a fresh draft.
- With notices on, the answer can use **one more start on your plan** even without a new customer message. Several answers may share a start. The timer records each attempt before calling the desktop or agent. An interruption can lose a notice or the extra attempt. The timer does not retry that private answer. Check `status` and the ticket. A command can succeed without anyone seeing a notice or a draft appearing.
- The timer checks up to 100 recent matching notes for eligible customer messages within seven days. It skips notes from before opt-in. Live checks use desk API capacity. A busy desk, sleep, display settings or a late change can delay or prevent action. A staff reply can overtake a draft. Check what is current before sending. A later draft can draw on a previous public reply. Check that any facts still apply.
- The agent can read private notes. Ticket details can reach its model provider, and its output may stay on the computer. Read [what stays and what leaves](https://github.com/just-every/run-happytohelp/blob/v0.4.148/docs/PRIVACY.md#on-your-own-computer). This path adds no permission to reply to customers.

**Help Center**

- While editing an article, you can finish typing a longer category name when its first words also name a category. Press Enter or choose **Add** to keep the shorter one. Check the selected categories before saving.

We used fictional tickets and local stand-ins for Freshdesk, the timer service, the desktop and the agent. These checks do not measure staff attention, response times or a live model’s decisions.

After `reply_unconfirmed`, stop. Do not try again, change recipients or ask for approval again. Check delivery for each person with your mail provider. Even a changed message can reach someone twice.

### Upgrading from 0.4.147

There is no migration, new agent permission or Worker setting. Keep the same data and use one version at a time. If you have a timer, it keeps a copy of its program. **Run `on` again after updating. Do not run `off` first.** That would erase its record of messages.

1. Check interrupted requests and settle open approvals. Let queued mail finish and let scheduled mail go out or cancel it before pausing. A scheduled reply due during a pause is cancelled. For each uncertain delivery, compare HappyToHelp with the provider for each recipient. Leave anything still unclear marked as such.
2. Choose **Pause agents** on `/agents`. If you use the timer, run `node scripts/desk-watch/main.mjs look` and wait until it reports the pause. If another look is running, let it finish and check again.
3. Stop writers and drain schedules, consumers and delivery. On your computer, stop the app with `rer dev --stop` and keep the installation, local data, settings and timer history together. For a hosted copy, record the Worker and its bindings and back up D1, R2 and Durable Objects together.
4. Start 0.4.148 on the same stores. Keep the migrations and their ledger. Refresh `tools/list` and check your rules and grants. Resume when ready.
5. If you use the timer, run `node scripts/desk-watch/main.mjs on` from 0.4.148 with all your usual options, including `--agent codex` if you use Codex. Keep `--app` if you want automatic return. Add `--notify` only on the private Freshdesk reviewer’s desktop. Run `on` again after changing the key, desk or app address. A missing option goes back to its default. `on` needs the app running and agents resumed. Check `status` after the first run.

If you changed your copy, save those changes and reapply them after updating. From an older version, read the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.148/CHANGELOG.md) and apply their steps and migrations once, in order.

### Returning to 0.4.147

**To stop notices and the extra attempt,** run `on` again with your other options and omit `--notify`. The timer keeps its history. Work already under way may finish. `off` removes the timer and its history. It leaves the key, agent records, desktop history and desk notes in place. To stop the local app, use `rer dev --stop`.

**To go back to 0.4.147,** settle, check, pause, wait and back up as above. Resolve any interrupted work first. Restore the 0.4.147 code and settings on the same stores, or the recorded Worker and bindings. Keep the migration ledger and all later writes. Refresh tool discovery, check rules and grants, then resume. Run `on` from 0.4.147 with your previous timer options **without** `--notify`. This refreshes the copied program and preserves its start history. Keep `--app` if you used it.

Existing private notes and references remain. Check open questions by hand. The earlier version treats a teammate’s note as an answer under its old rules and cannot start another draft from a reference. To use notices after upgrading again, opt in again. Recheck category selections on the older version.

Never replay jobs, approvals, sends or provider requests to find out what happened. Before going back further, read each earlier release's limits. Below 0.4.144 a partly accepted reply can go out twice. Where the Business may only ask, never go back past 0.4.131.

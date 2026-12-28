# HappyToHelp 0.4.152

**A teammate’s reply now stops a late start.** The timer on your computer used to start your agent, and could warn you, for a customer someone had just answered or moved to Pending. It now checks each new message in Freshdesk or Zendesk before a start, and again before a warning. A customer who still waits is still warned about. If a check is incomplete, `status` says so. Check the desk yourself then. A reply can still arrive just after a check. Update the app and the timer together.

**Compare the newest request with the reply.** **Settings → Your help desk → [Check for follow-up](https://github.com/just-every/run-happytohelp/blob/v0.4.152/docs/keep-your-desk.md#check-for-follow-up)** now shows both before you open a row, marked **Resolution unverified**. A receipt or an answer to an older question can end a wait while a promise is still due. Check Pending daily, even with no saved waits. Keep the ticket number of each promise and have a person check it until it is done. Leave a teammate’s reply alone. Finished tickets leave this view, so reopen those by number.

**One question to the owner, or none.** On a ticket, `if_it_cannot_wait` is now guidance and sends nothing. For a Yes you may ask for, complete [`if_it_cannot_wait.decision`](https://github.com/just-every/run-happytohelp/blob/v0.4.152/docs/AGENT-DOOR.md#when-something-cant-wait) alone. To keep it on Today without email, keep `no_mail` and leave out `runs_out_at`. A future `runs_out_at` can send mail even with `no_mail`. Do not add an alert to a decision. Silence is no consent, and a separate decision cannot release a held reply.

Start with a **Look only** key. A person checks and sends every reply. Before you turn on learning from changed drafts, have a person review earlier learned rules and standing approvals. They still apply.

### Upgrading from 0.4.151

No migration, new permission or Worker setting is required. Keep rer 0.2.282 and preserve local edits. From older versions, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.152/CHANGELOG.md) in order. Keep learning from changed drafts off until earlier rules and approvals have been checked.

1. Settle or cancel scheduled mail. Check interrupted work and uncertain deliveries without repeating them. Choose **Pause agents**, let active work finish and stop writers, consumers and delivery. Leave a timer you already use in place. While agents are paused it starts nobody.
2. Stop local dev with `rer dev --stop`. Back up the installation, configuration and stores together with `~/.config/happytohelp/desk-watch` from the computer that runs the timer. For a hosted installation, record the Worker version and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.152 on the same stores in isolation. Check access, erasures, holds, rules, approvals and drafts before reopening. Use only the latest intact, verified backup taken after erasures if recovery is needed. [Do not use a journal restore](https://github.com/just-every/run-happytohelp/blob/v0.4.152/OPERATIONS.md#check-a-recovered-desk-before-opening-it).
4. **Only if this computer already uses the timer,** resume agents and straight away run `node scripts/desk-watch/main.mjs on` from the 0.4.152 folder with all your earlier options. It stops with an error while agents are paused. It replaces the program and keeps the history, so messages that already had a start get no second one. Until then the old timer can still start late. Never use `off` for an update. It deletes the history. If you had no timer, leave it off.

Refresh tool discovery. `ticket.if_it_cannot_wait` has a new shape. Do not pass the whole object to `session.report`. Use its `decision` part alone, and only if you may ask. `request_resolution` stays `unverified` and names the customer message to compare. Stop automatic work unless a fresh numbered read says `waiting` and the work is authorized.

### Returning to 0.4.151

Settle, pause, drain and back up as above. Stop 0.4.152, then restore the previous code and configuration or the recorded Worker and bindings on the same stores. Keep later writes, erasures and the timer history. Never rewind data or replay work.

Return the timer with the app. On 0.4.151 the newer timer reports that it could not confirm the messages and starts nobody. After your checks, resume agents, choose **Look now** in **Settings → Your help desk** so that saved waits catch up, then run `on` from the 0.4.151 folder with the same options. The history stays.

The old timer can again start your agent or warn you for someone just answered. The old `if_it_cannot_wait` is a `cannot_wait` alert, which can send mail and takes no Yes. Check tickets and promises by number in the desk. A code change cannot recall mail or a note, undo a delivery or revoke a saved rule or approval. Stay isolated if anything is uncertain.

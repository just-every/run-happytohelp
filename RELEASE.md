# HappyToHelp 0.4.153

**Copy just the reply.** In a private note, everything meant for your team now stands above **Draft reply**. Check the latest messages, open questions and sources first. Then select from the first word below **Draft reply** to the end of the note, and check the pasted text before you send it. In older notes, lines for staff stand below the reply and are easily copied along. Those notes stay as they are. Copying a whole note still copies the staff lines. [See the note](https://github.com/just-every/run-happytohelp/blob/v0.4.153/docs/keep-your-desk.md#the-private-note).

We checked this with invented Freshdesk and Zendesk desks. We have not tried copying and pasting on their real pages.

### Upgrading from 0.4.152

No migration, new permission or Worker setting is required. Keep rer 0.2.282 and preserve local edits. From older versions, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.153/CHANGELOG.md) in order. Keep learning from changed drafts off until earlier rules and approvals have been checked.

1. Settle or cancel scheduled mail. Check interrupted work and uncertain deliveries without repeating them. Choose **Pause agents**, let active work finish and stop writers, consumers and delivery. Leave a timer you already use in place. While agents are paused it starts nobody.
2. Stop local dev with `rer dev --stop`. Back up the installation, configuration and stores together with `~/.config/happytohelp/desk-watch` from the computer that runs the timer. For a hosted installation, record the Worker version and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.153 on the same stores in isolation. Check access, erasures, holds, rules, approvals and drafts before reopening. Use only the latest intact, verified backup taken after erasures if recovery is needed. [Do not use a journal restore](https://github.com/just-every/run-happytohelp/blob/v0.4.153/OPERATIONS.md#check-a-recovered-desk-before-opening-it).
4. Resume agents. The timer program is the same as in 0.4.152, so leave a timer from that version alone. **Only if yours is older,** run `node scripts/desk-watch/main.mjs on` from the 0.4.153 folder with all your earlier options. If you forgot them, look in `~/.config/happytohelp/desk-watch/settings.json`. If you never chose `--words`, leave it out, although the file shows some. Never use `off` for an update. It deletes the history. If you had no timer, leave it off.

### Returning to 0.4.152

1. Settle, pause, drain and back up as above, and stop 0.4.153.
2. **Take one file from 0.4.153 along.** Version 0.4.152 does not know the new notes. After **Disconnect** and a new connection, or with a backup older than a note, it would show your agent its own drafts and questions as notes from your team. In a fresh checkout with both tags:

   ```sh
   git switch --detach v0.4.152
   git restore --source=v0.4.153 --staged --worktree -- src/modules/outside-desk/their-notes.ts
   pnpm install --frozen-lockfile
   pnpm run source:lock
   pnpm run source:check
   ```

   Carry over your local edits. Start or deploy from this folder with the recorded configuration and bindings, on the same stores. Do not switch back to a recorded 0.4.152 Worker, which lacks the file. Keep later writes, erasures and the timer history. Never rewind data or replay work.
3. Check the desk, then resume agents. The timer needs no change. Messages that already had a start get no second one.

**0.4.152 without the file is safe only if** your desk holds no note that starts with “Team only. HappyToHelp agent”, also not on finished tickets. If you are not sure, take the file along.

Notes already in your desk keep their layout. Stay isolated if anything is uncertain.

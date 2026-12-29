# HappyToHelp 0.4.156

**Connect Claude Code without putting a key in shell history.** Reload `/agents/keys` and make a key. Run the whole Claude Code block in interactive Bash or zsh. Wait for **Paste key (hidden)**, paste **Key** there and press Enter. If the prompt never appears, stop. Never paste a key at the shell prompt or in chat. Use a Claude Code version that accepts JSON on standard input.

**If you ran an older setup command**, stop that key in HappyToHelp and replace it. The old command could leave the key in shell history and expose it to other programs on your computer. Stopping access cannot erase those copies. Keep the one-time page, clipboard, client settings and backups private. Claude Code saves the key in plain text. The Codex settings block also contains it.

**Start with the customer who has waited longest.** When your agent asks for waiting tickets in HappyToHelp oldest first, a follow-up keeps the earlier unanswered wait. The agent opens the newest question. If history is incomplete, the wait stays unknown and the question's time sets its place. This applies to HappyToHelp's own queue. In a local test of 1,003 tickets with 32 messages each, a full walk read about 30% fewer database rows. The last three cost 17% more reads. Asking for just one ticket and opening it took about three times as many reads in a separate unfiltered test. Hosted costs and speed are unmeasured.

### Upgrading from 0.4.155

Keep rer 0.2.282, your local edits, settings, desk rules and timer choices. No migration or permission change is required. From older versions, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.156/CHANGELOG.md) in order.

1. Settle or cancel scheduled mail. Reconcile interrupted work and uncertain deliveries without repeating them. Choose **Pause agents**, let active work finish and stop writers, consumers and delivery.
2. Stop local dev with `rer dev --stop`. Back up the installation, settings and stores together, including `~/.config/happytohelp/desk-watch` on any timer computer. If hosted, record the Worker version and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.156 in isolation on the same stores. Check erasures, holds, approvals, drafts and stopped keys. Reload Keys. Each new key has its own connection name and a different agent ID even if you reuse a name. Review rules that name the old agent, including restrictions. They do not follow it. Check the new agent's effective rules and update any timer using the old key before resuming.
4. **Stop** the old key here. Its client entry remains. Match the name under Keys with `claude mcp list` (earlier versions used `happytohelp`). Remove only the old entry with `claude mcp remove --scope user NAME`. Removing an entry alone leaves the key active. Remove old Codex settings separately. Check the new connection after resuming. Start the queue again without a cursor and reopen the latest question before using a draft. Keep replies on hold for human review.

### Returning to 0.4.155

Repeat the pause, drain and backup steps. Stop 0.4.156 and start original 0.4.155 in isolation with the same stores, settings and bindings. Preserve later writes, erasures, approvals, drafts, holds, stopped keys and timer history. Never reset, rewind or replay work. If recovery is necessary, use the latest intact, verified backup taken after erasures. [Do not use a journal restore](https://github.com/just-every/run-happytohelp/blob/v0.4.155/OPERATIONS.md#check-a-recovered-desk-before-opening-it).

**Do not run the old Claude Code setup command.** Keep working client settings private. Use 0.4.156 or later for new setup. Check access, rules and the desk before resuming. List again without a cursor. A follow-up can push an older wait down the queue on 0.4.155, so check earlier messages yourself.

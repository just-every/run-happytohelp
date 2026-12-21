# HappyToHelp 0.4.109

Support can now reach every stopped reply on a ticket, not only the newest 20. A `mail_stopped: requester_changed` row with more carries `stopped_replies_cursor`. Pass it with `mail_stopped` alone to `happytohelp.conversations.list` for that ticket's next older replies until the cursor is null, then read each with `stopped_message_id`, even outside the latest 1,000 turns.

The walk keeps its order when replies share times, a newer stop lands or evidence is erased. A newer stop appears on a fresh list. Queue cursors, ordinary pages and exact reads are unchanged.

### Upgrading from 0.4.108

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Keep the current stores, grants, drafts, holds and erasure records. Leave migration 373 applied. No migration or backfill is needed. Queue cursors from 0.4.108 keep working.

Refresh tool discovery with `tools/list`. Check scoped reads, Stop and the waiting queue before resuming. See [Find stopped replies](docs/AGENT-DOOR.md#find-replies-whose-email-stopped-after-a-requester-change). A stopped reply gives no permission to send, reopen or retry.

### Returning to 0.4.108

Pause and drain again. Restore the recorded 0.4.108 Worker and bindings over the same stores and refresh tool discovery. Keep 373 and its ledger entry. Never replay jobs, approvals or provider requests.

0.4.108 silently ignores `stopped_replies_cursor` and returns the ordinary filtered first page. Its rows have no `stopped_replies_cursor`, so treat that result as a first page, not a continuation, and set held stopped reply cursors aside until 0.4.109 returns. Message IDs already found still read exactly with `stopped_message_id`. Queue cursors work on both. For 0.4.107 and earlier, see the 0.4.108 notes.

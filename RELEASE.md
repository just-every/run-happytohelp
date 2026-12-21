# HappyToHelp 0.4.110

When you tap **Show conversations** on mobile, the list stays open even if an earlier ticket finishes loading or a reply finishes sending. You can select the next customer without reopening the list. Following a ticket link or using Back or Forward still opens the selected conversation.

### Upgrading from 0.4.109

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Deploy 0.4.110 over the same stores and reload the inbox. Keep migration 373 and its ledger entry. No migration or backfill is needed.

On mobile, open a ticket and return to the list while it loads. Check that the list stays open and that selecting another ticket shows the right customer and draft before resuming.

### Returning to 0.4.109

Pause and drain again. Restore the recorded 0.4.109 Worker and bindings over the same stores, keep migration 373 and reload the inbox. Never replay jobs, approvals or provider requests.

In 0.4.109 a late ticket read can reopen the previous conversation over the mobile list. If that happens, tap **Show conversations** again and confirm the customer name before replying.

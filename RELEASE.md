# HappyToHelp 0.4.108

Support can find published replies whose email stopped after a requester change, even when nobody wrote back. List tickets with `mail_stopped: requester_changed`, then pass a listed message ID as `stopped_message_id` to read that reply, even outside the latest 1,000 turns.

Check `email_status.requester_copy` for the requester at publication. It separates who was included, provider acceptance, the latest delivery report and current portal access. A requester’s copy may have reached the provider before a later copy stopped. If the acknowledgement was lost, acceptance stays unknown. Check with the provider and never resend to find out. The operator transcript also shows exceptions under the reply’s mail status.

### Upgrading from 0.4.107

Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Keep the current stores, grants, drafts, holds and erasure records. Leave migration 373 applied. No migration or backfill is needed. Older replies without a recorded publication have an unknown requester copy.

Refresh tool discovery with `tools/list`. Check scoped reads, Stop and the waiting queue before resuming. See [Find stopped replies](docs/AGENT-DOOR.md#find-replies-whose-email-stopped-after-a-requester-change). A stopped reply gives no permission to send, reopen or retry.

### Returning to 0.4.107

Pause and drain again. Restore the recorded 0.4.107 Worker and bindings over the same stores and refresh tool discovery. Keep 373 and its ledger entry. Never replay jobs, approvals or provider requests.

0.4.107 silently ignores `mail_stopped` and `stopped_message_id` and returns the ordinary list or the whole transcript. Treat a row without `stopped_replies` or a message without `mail_stopped` as unfiltered. Discard filtered cursors on `queue_restart_required`. The older Worker omits `requester_copy`. Keep uncertain outcomes unknown.

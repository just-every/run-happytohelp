# HappyToHelp 0.4.99

An assistant can check follow-up dependencies and keep an authorized reply and assignment. Leads can require review after every lookup. Follow-up proposals still need acceptance. Checks for copied references and direct English promises or recovery claims cannot cover every wording.

Advice rollouts can include more than 100 conversations. By default a reopening records the outcome, keeps the assignment and lets other cases continue. Leads can route the reopened case to the team or owner and independently stop the rollout. Separate version approval is optional for new versions. Prior proposal reviews, rejections, tool revocations and explicit stops still apply.

Updated Vite, Hono, Seroval, ws and semver in the application and the affected ws and Sharp dependencies in the local proof tools.

### Upgrading from 0.4.98

Pause writers, schedules and delivery. Drain outstanding work, record the serving Worker and bindings, and back up D1, R2 and Durable Objects. Apply 369_procedure_rollout_choices.sql after 368 before starting the new Worker. Active rollouts retain their limits and use continue and keep. For a different reopening rule, stop the rollout and approve a new one with the desired settings before resuming.

### Returning to 0.4.98

Pause and drain again. Stop affected rollouts before switching to the 0.4.98 Worker on the same stores. Keep migration 369, its triggers, all decisions, history and replay records. The old controls cannot manage the new choices or show limits above 100. Keep procedure changes and regression checks paused until upgraded again. Never replay jobs, approvals, messages or provider requests.

# HappyToHelp 0.4.84

A company's agent can now read HappyToHelp's whole event log. `happytohelp.events.list` answered `503 agent_door_unavailable` once the log held many events the caller may not see, such as changes to conversations it cannot read: checking each one used up the request's database allowance, so a single call, even with `limit: 1`, could fail.

A call now spends a bounded amount of work, so it can return fewer events than `limit`, or none, while `cursor` moves on. Pass `cursor` as `after` and read on until a call returns no events and the same cursor. Events come oldest first, each once. An event is still shown only to a caller that holds the record's read scope and can read the record; a cursor that moves without events shows only that the log moved on.

### Upgrading from 0.4.83

Back up the installation and verify an archive restore separately. Record the serving Worker version and its bindings. Keep the same D1, R2, keys, saved settings, private deploy receipts and private settings file. This upgrade adds no migration, no setting, secret or binding, and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209, and deploy exactly as for 0.4.83:

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

On Run Edit Run's hosting, run the deploy as `rer business run --grant <grant> -- rer deploy …`, like the roll. Tools, scopes and grants are unchanged. An agent that reads events keeps its cursor and reads on until a call returns no events and the same cursor. From 0.4.82 or earlier, first follow the upgrade steps in the 0.4.83 entry of CHANGELOG.md.

### Returning to 0.4.83

Restore the recorded 0.4.83 Worker version and its bindings together on the same D1 and R2. There is no D1 step: this release changes no stored row. A cursor from 0.4.84 still reads on under 0.4.83, and `happytohelp.events.list` again fails with `503 agent_door_unavailable` behind a long run of events the caller may not see (reasoned: no return from 0.4.84 to 0.4.83 was run).

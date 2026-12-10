# HappyToHelp 0.4.77

A support agent can now prepare starter help for people to review. `happytohelp.articles.draft` creates a new help-center article that is always a draft, and `happytohelp.saved_replies.create` creates a native saved reply. Until now the agent door could list and read articles and saved replies but not add either, so a manager could not set up a new help desk's first answers. Neither tool publishes, sends or touches a ticket: a draft goes public only through `happytohelp.articles.publish` or a person in **Knowledge**, and a saved reply carries text only and is used from the composer with the native Send. Each write uses the permission the dashboard asks for the same record (knowledge publication for an article; Settings management for a shared reply, reply permission for a personal one), runs in the native transaction under the sponsor's current role and policy, and records the agent and sponsor as a native operation. Each tool needs its own exact scope, so a caller holding only the list and read scopes is refused and creates nothing. See [Support agent access](docs/AGENT-DOOR.md#prepare-starter-help-for-review).

### Upgrading from 0.4.76

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.76. A Business installation with a company mailbox keeps the whole `mail.mailbox` answer in that file: its nine settings and both keys.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings; this release changes none of them. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Sign in as the owner and check the existing conversations, drafts, help articles and saved replies. The two new tools appear in the agent door with the release; a Business grants their scopes (`happytohelp.articles.draft`, `happytohelp.saved_replies.create`) to an agent before it can call them, and its adopted policy classifies both as `standard` internal writes. Existing grants and policies are unchanged.

### Returning to 0.4.76

Restore the recorded 0.4.76 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.76 source for any dry run. This release adds no migration and changes no stored row shape. Articles and saved replies an agent created stay as ordinary native records: draft articles remain drafts, saved replies remain usable from the composer, and their native operations remain readable by staff (reasoned: no return from 0.4.77 to 0.4.76 was run). The two tools leave the agent door with the return, and calls to them are refused as unknown tools. Confirm the owner can sign in and check the existing conversations, articles and saved replies before resuming agent work.

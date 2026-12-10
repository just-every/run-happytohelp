# HappyToHelp 0.4.79

A support agent can now edit the starter help it prepared. `happytohelp.articles.revise` changes the title, content or summary of an unpublished help-center article, and `happytohelp.saved_replies.update` changes the title or content of a saved reply. Until now the agent door could create both but not change either, so a wording fix had to be made by a person or saved as a second copy. Each edit names the revision the agent read (`source_revision` from `articles.read`, `version` from `saved_replies.read`), so a change a person made since is refused with `revision_conflict` and not overwritten. A published article is refused with `article_not_draft` and stays as it is; publication still goes through `happytohelp.articles.publish` or a person. A saved reply keeps its visibility and ticket actions, and nothing is sent. Each tool needs its own exact scope and the permission the dashboard asks for the same record, and records the agent and sponsor as a native operation. See [Support agent access](docs/AGENT-DOOR.md#prepare-starter-help-for-review).

### Upgrading from 0.4.78

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.78. A Business installation with a company mailbox keeps the whole `mail.mailbox` answer in that file: its nine settings and both keys.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings; this release changes none of them. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Sign in as the owner and check the existing conversations, help articles and saved replies. The two new tools appear in the agent door with the release; a Business grants their scopes (`happytohelp.articles.revise`, `happytohelp.saved_replies.update`) to an agent before it can call them, and its adopted policy classifies both as `standard` internal writes. Existing grants and policies are unchanged.

### Returning to 0.4.78

Restore the recorded 0.4.78 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.78 source for any dry run. This release adds no migration and changes no stored row shape. Edits an agent made stay as ordinary native records, with the earlier article text in its history and the earlier saved-reply versions kept (reasoned: no return from 0.4.79 to 0.4.78 was run). The two tools leave the agent door with the return, and calls to them are refused as unknown tools. Confirm the owner can sign in and check the existing conversations, articles and saved replies before resuming agent work.

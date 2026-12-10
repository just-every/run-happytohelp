# HappyToHelp 0.4.82

A manager can now close or set the status of a conversation, and set the workspace's public details, through the agent door. `happytohelp.conversations.status` takes a ticket's `id`, its current `version` and a workspace `status_id` (`new`, `open`, `pending`, `on_hold`, `solved` or `closed`, or one of the workspace's own) and sets it as the Status menu does, under the same ticket-management permission as `conversations.update`; a stale version is refused, an unknown status is refused, and a closed ticket stays final. `happytohelp.settings.update` saves any of the brand name, brand colour (`#RRGGBB`), chat welcome message and public support phone, address, hours, email and website through the validation Settings → Appearance uses, under Settings management; `happytohelp.settings.read` now returns those fields so a change can be read back. Until now neither was possible at the door, so closing a conversation, or setting the support hours, public support email or brand colour of a company already installed, fell to its owner. Neither tool sends anything to a customer, and neither changes mail, availability switches, domains or security settings; each records the agent and sponsor as a native operation, needs its own exact scope, and refuses a caller holding only read scopes. See [Support agent access](docs/AGENT-DOOR.md#close-a-conversation-and-set-the-workspaces-public-details).

A company's own agent can now move in the history of an older HappyToHelp workspace without the owner signing in again. When the owner has connected the company's Business, its agent reviews a staged export with `happytohelp.import.legacy.review`, approves exactly that package and its source workspace with `happytohelp.import.legacy.approve`, starts or resumes the move-in with `happytohelp.import.legacy.start` and follows it with `happytohelp.import.legacy.result`. Before, only the original owner's own browser session, with a fresh sign-in, could approve a package, and its move-in paused whenever that session ended. An approval and its run belong to the agent and the consent that approved it: another agent, a later consent or a browser session cannot run it. Revoking the agent or its consent, or stopping the Business, pauses the move-in at its next step, and a new consent approves again before it continues. The tools need the `happytohelp.import` scope and the installation's Business import door (`RER_IMPORT_DOOR=on`). The owner's own path in Move in, its second sign-in and its review are unchanged. A move-in sends nothing and switches nothing. See [Move in your support history](docs/moving-in.md#business-import-door).

### Upgrading from 0.4.80

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.80. A Business installation with a company mailbox keeps the whole `mail.mailbox` answer in that file: its nine settings and both keys. A Business-linked installation whose agent will move history in also sets `RER_IMPORT_DOOR=on` there; the Business's next settings push opens its import door, and the owner can still close it.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings; this release changes none of them unless you added `RER_IMPORT_DOOR`. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Sign in as the owner and check the existing conversations, Settings and Move in. Six new tools appear in the agent door with the release. A Business grants the scopes of two of them (`happytohelp.conversations.status`, `happytohelp.settings.update`) to an agent before it can call them; the four legacy move-in tools use the existing `happytohelp.import` scope. An adopted policy classifies all six as `standard`. Existing grants and policies are unchanged.

### Returning to 0.4.80

Restore the recorded 0.4.80 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.80 source for any dry run. This release adds no migration and changes no stored row shape. Tickets an agent solved or closed and public details it set stay as ordinary native records; the settings read back unchanged. A move-in the agent approved or started stays recorded; under 0.4.80 its next step finds no browser session and pauses with `import_authority_revoked`, and the owner can approve it again in Move in and resume it. The six tools leave the agent door, and calls to them are refused as unknown tools. Confirm the owner can sign in and check the existing conversations and Settings before resuming agent work (reasoned: no return from 0.4.82 to 0.4.80 was run).

# HappyToHelp 0.4.75

A Business's HappyToHelp can now reply to customers by email. Put the Business's `mail.mailbox` answer in the private deploy env file: its settings and both keys, `MAIL_API_KEY` and `RER_MAIL_INGRESS_KEY`. Then run `rer deploy --env-file`. The deploy binds the mailbox settings and switches a Worker that sent through the owner-only relay to the mailbox in the same command. The installation keeps its own inbound token and encryption key, and a rotated pair of keys replaces only what changed. A hosted deploy never generates a managed mail key any more. A conversation-mail deploy without one is refused unless the Worker already holds it, and the owner-only relay no longer binds an unused ingress key. Replies wait for the mailbox's return route and keep the owner's approvals. See [Reply to customers from a Business](docs/email.md#reply-to-customers-from-a-business).

### Upgrading from 0.4.74

Back up the installation and verify an archive restore separately. Record the serving Worker, bindings and import setting. Keep the same D1, R2, encryption keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.199. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials.

Set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice and required inputs. The dry run leaves remote bindings and readiness unchecked. To switch a Business from its owner-only relay, first record the serving Worker version and relay configuration. Install all nine settings and both issued keys from its mail.mailbox answer in the private settings file. Keep the installation's inbound token and encryption key. An installation can continue using its existing mail choice. For the authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Open Settings → Email and verify the assigned mailbox. Customer replies wait for an active return route and any required approval. While the route is pending, use a native password or the hosted sign-in command from the deploying checkout.

### Returning to 0.4.74

Pause outgoing replies and reconcile pending deliveries. Restore the recorded 0.4.74 Worker version and its bindings together on the same D1 and R2. Keep the migration ledger, inbound token, encryption key and installer signer. If the previous mail choice was the owner-only relay, restore its current sender credentials and owner recipient restriction together. Confirm the owner can sign in and that customer mail stays off before resuming.

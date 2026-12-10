# HappyToHelp 0.4.78

A company's reply now reaches the customer from every Run Edit Run mailbox. A Business's conversation mailbox has a local part of up to 45 characters, and HappyToHelp's reply address added 35 more (`+r.` and a 32-character token), past the 64 that an email address allows. The reply, and the customer's request-received notice, failed before any send was attempted, and the conversation showed "Email not sent · no attempt recorded". A mailbox with room keeps the 32-character token. A longer one now gets a 16-character token from the same signature, so its reply address fits. Replies to mail sent earlier still thread. Customer mail that Cloudflare routes with a quoted bounce address (`smtp.mailfrom="bounces+…=…@…"`) is no longer suspended as failed authentication. A follow-up that cannot be sent now logs why (the error's name, code and message, with addresses masked) beside the message id.

### Upgrading from 0.4.77

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and custom address. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. This upgrade adds no migration and changes no stored row.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Name the installation's current mail choice in its private settings file before deploying, as for 0.4.77. A Business installation with a company mailbox keeps the whole `mail.mailbox` answer in that file: its nine settings and both keys.

For an operator-trusted deploy, set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings; this release changes none of them. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Sign in as the owner and check the existing conversations. A reply on a mailbox whose local part is over 29 characters also needs Run Edit Run to accept the 16-character reply address; until it does, such a send is refused and shows as failed in the conversation. A reply written within the hour before the upgrade is sent by the next minute's outbox pass. One older than an hour was already set aside unsent and is not sent again: send it again from the conversation. A notice that ended uncertain is never replayed.

### Returning to 0.4.77

Restore the recorded 0.4.77 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.77 source for any dry run. This release adds no migration and changes no stored row shape. Under 0.4.77 a mailbox whose local part is over 29 characters again cannot send replies, and a customer's reply to a 16-character reply address that 0.4.78 sent no longer reaches its conversation.

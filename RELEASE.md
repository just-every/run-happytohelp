# HappyToHelp 0.4.74

The one-time sign-in command printed by `rer deploy` for a hosted installation with mail off now runs as printed. It selects the checkout’s sole app deployment and the sole owner across its live workspaces. If either choice is ambiguous, use `--environment` to name the deployment or `--email` or `--project` to select the sign-in account. Missing matches and blank selector values produce an error before a link is issued.

A Business's HappyToHelp can now reply to customers by email. Put the Business's `mail.mailbox` answer in the private deploy env file: its settings and both keys, `MAIL_API_KEY` and `RER_MAIL_INGRESS_KEY`. Then run `rer deploy --env-file`. The deploy binds the mailbox settings and switches a Worker that sent through the owner-only relay to the mailbox in the same command. The installation keeps its own inbound token and encryption key, and a rotated pair of keys replaces only what changed. A hosted deploy never generates a managed mail key any more. A conversation-mail deploy without one is refused unless the Worker already holds it, and the owner-only relay no longer binds an unused ingress key. Replies wait for the mailbox's return route and keep the owner's approvals. See [Reply to customers from a Business](docs/email.md#reply-to-customers-from-a-business).

The hosted deploy dry run now shows supplied relay mail settings under secret bindings. An omitted optional input appears under public bindings when the upload uses its declared public default. The report covers the local deployment plan. Existing Worker secrets still require a provider check.

The support specialist's discovery resource now also lists up to ten waiting conversations in order, so a conversation the specialist is holding, including one whose write awaits approval, no longer blocks the next. The `happytohelp.specialist-drafts` contract is now revision 2. It also states what a late approval does: approving a write after another write already saved that conversation's draft executes with zero draft and delivery counts and changes nothing. Callers read those counts, not the approval state. A specialist write that names a key other than one of its grant's wake keys is now refused before the sponsor is asked to approve it. See [Installer-issued specialist drafts](docs/AGENT-DOOR.md#installer-issued-specialist-drafts).

HappyToHelp checks the recipients and content of a delegated workflow notification against the owner's approval when the worker dispatches it. An internal ticket update or a new unsent reply can proceed under the installation's adopted policy. A signed Zendesk history order uses the named reviews and preserves attachment metadata with general imports closed.

A reply now always refers to mail its recipient received. Each reply's `In-Reply-To` and `References` name the newest mail of the conversation that recipient holds: their own latest message, or their copy of the previous reply. On Cloudflare Email Sending, which assigns every `Message-ID` itself, a second reply in a row named an identifier the customer never received; it now names the customer's own latest message again. A copy of a customer's message sent to another participant of the conversation is no longer named to the customer either, on any provider. A mail client that threads by these headers therefore keeps replies in a row under the customer's mail (reasoned: the tests check the headers, not a mail client).

### Upgrading from 0.4.73

Back up the installation and verify an archive restore separately. Record the serving Worker version, bindings, mail choice and import setting. Keep the same D1, R2, encryption keys, inbound token, claim keys, saved settings, private deploy receipts and installer signer. Apply migration 364 for delegated notifications and policy continuity, migration 365 for signed Zendesk history orders, and migration 366 for installation-bound receiver qualifications, in that order, before the new Worker serves requests. They add tables and change no rows.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.209. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice, required inputs and the secret and public binding lists against the recorded Worker bindings. For an authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

An installation can keep its existing mail choice. To switch a Business from its owner-only relay to its mailbox, install all nine settings and both issued keys from its `mail.mailbox` answer in the private settings file before the deploy, and keep the installation's inbound token and encryption key. Open Settings → Email and verify the assigned mailbox. Customer replies wait for an active return route and any required approval. While the route is pending, use a native password or the hosted sign-in command from the deploying checkout. After a deploy with mail off, use the printed sign-in command and confirm it opens Inbox for the intended owner.

A caller that implements only revision 1 of `happytohelp.specialist-drafts` must adopt revision 2 before it uses the specialist job on this release. Grants, scopes and policies are unchanged. Reply threading needs no setting (exercised: the email journey sends two replies in a row through SendGrid, Resend and a stand-in for Cloudflare and checks each copy's headers; no mail client was checked).

Check the existing owner, conversations and drafts, and confirm that the specialist can still discover work and create an unsent draft.

### Returning to 0.4.73

Pause outgoing replies, stop delegated work and suspend grant issuance. Reconcile every pending delivery, approval, queued workflow, mail claim and history order, and confirm that no delegated run can be picked up by the older Worker. Restore the recorded 0.4.73 Worker version and its bindings together on the same D1 and R2, with the recorded 0.4.73 source for any dry run. Migrations 364, 365 and 366 can stay: they only add tables that 0.4.73 does not read. Keep the migration ledger, policy high-water record, approval decisions, operation history, inbound token, encryption key, private settings and installer signer. If the previous mail choice was the owner-only relay, restore its current sender credentials and owner recipient restriction together. Drafts and approvals already recorded stay as they are.

0.4.73 accepts only `rer-agent-classes/1` policies. If Business adopted a `rer-agent-classes/2` policy while 0.4.74 served, keep grant issuance suspended after the return until Business adopts a `rer-agent-classes/1` policy under a new sequence (reasoned: no return from 0.4.74 to 0.4.73 was run). 0.4.73 already ignores the recorded policy adoption time, so the stored policy needs no edit; that step applies only to a return to 0.4.72.

With mail off, pass the environment and the owner’s email or workspace ID to the 0.4.73 sign-in command. Confirm the owner can sign in, that customer mail is in the state it was in before the upgrade, and check the existing conversations and drafts before resuming.

# HappyToHelp 0.4.73

A granted support specialist can now write its own reply. The new installer job `support-specialist` (`happytohelp.specialist-drafts` revision 1 in `agent-contracts.json`) finds a conversation waiting on the team, reads it together with the company's saved replies, published knowledge pages and earlier team answers (with the earlier customer removed), and saves the specialist's words unchanged as an unsent reply for a person to review. HappyToHelp calls no model for this job and sends nothing. A connected application can hold the same job through native consent with the permission `support.drafts.write`. The existing `support-drafts` job and its fixed composer are unchanged.

When the Business adopts a signed agent policy and the workspace's verified native owner has not yet bound a sponsor, the adoption response now carries `Rer-Agent-Sponsor-Binding: v1`. That header only invites Business to complete the existing owner binding with a fresh custody challenge; it grants nothing by itself. A paused installation, a renewal after binding and a policy signed by a revoked key do not advertise it.

A reply to a customer now carries `In-Reply-To` and `References` on Cloudflare Email Sending too, so the customer's mail client threads it under their original mail. Cloudflare assigns every `Message-ID` itself and refuses a supplied one, so none is sent there; Resend, SendGrid and Mailgun are unchanged. The deploy documents now say, before step one, that receiving customer replies needs a domain you own with Cloudflare Email Routing (or SendGrid Inbound Parse): a `workers.dev` address alone cannot receive mail and gets no reply address.

0.4.70 and 0.4.71 were not published. 0.4.73 builds on 0.4.72 and keeps its self-hosted installer change.

### Upgrading from 0.4.72 or 0.4.69

Back up the installation and verify an archive restore separately. Record the serving Worker, bindings and import setting. Keep the same D1, R2, encryption keys, saved settings, private deploy receipts and installer signer. Apply `363_specialist_draft_grants.sql` before the new Worker serves requests or the manager requests a `support-specialist` grant. It redefines one view and changes no rows.

Use Node 22.20.0, pnpm 10.12.4 and the frozen dependencies, including rer 0.2.199. Review the source, dependencies and install scripts before granting access to deployment settings or provider credentials. A release signature authenticates the release. The installation operator grants that access.

Set `environment` to the name in the existing deployment receipt and `settings` to an absolute path to an operator-owned 0600 file outside the checkout. For the dry run, use a copy of the settings without provider credentials. Keep `RER_DEPLOY_CONTROL` and `RER_DEPLOY_TRUST` unset in the surrounding environment.

```sh
pnpm install --frozen-lockfile
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --dry-run --non-interactive
```

Check the Worker name, mail choice and required inputs. The dry run leaves remote bindings and readiness unchecked. For the authorized upload, use the retained private settings and the installation’s scoped Cloudflare credentials.

```sh
RER_DEPLOY_TRUST=operator-trusted pnpm exec rer deploy --environment "$environment" --env-file "$settings" --non-interactive
```

Mail in needs a domain the installation owner controls with Cloudflare Email Routing (or SendGrid Inbound Parse) pointed at the Worker; a `workers.dev` address alone cannot receive mail. An installation that already receives mail needs no change. Replies sent through Cloudflare Email Sending now carry `In-Reply-To` and `References`, so confirm a reply on a test conversation threads in the customer's mail client.

Check the existing owner, conversations and drafts, and confirm the import setting and binding types against the recorded installation.

### Returning to 0.4.72

Revoke any `support-specialist` grant in Agents first. Unsent drafts it wrote stay in their reply boxes as ordinary drafts. Migration 363 can stay: an earlier Worker does not admit that job's grants or use its wake keys. Hold the draft watcher under its pass lock and reconcile in-flight calls. Keep the installer signer, grant, pending keys and saved results together. Restore the recorded 0.4.72 Worker and bindings against the same D1 and R2 with the migration ledger intact. Check the native owner, conversation, saved draft and delivery count before resuming specialist writes.

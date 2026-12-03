# HappyToHelp 0.4.60

A new company's first HappyToHelp setup now finishes from its own answers, and the owner can sign in without mail on any Cloudflare account.

- **Hosted sign-in without mail on a new account.** `scripts/hosted-signin.mjs` now sends each D1 statement as a single query, which every Cloudflare account accepts. On a new company's account it used to fail with `provider-http-400` (D1 7500, "No SQL statements were provided") and issue no sign-in link.
- **Setup finished from the company's answers.** A hosted deploy carries setup's website, workspace name, owner name, brand colour and chat greeting to the live copy, so the first workspace is named from them and allows the chat widget on the company's website, instead of coming up as "My workspace" on its workers.dev address. A first owner set up by the company's signed Business enters without a separate first sign-in.
- **Settings shows the website.** The first workspace stores setup's website, so Settings' Website field is filled in.

Update from v0.4.59 without resetting: the update adds no D1 or Wrangler migration and changes no Durable Object class or binding. From an earlier version, first follow the steps of each version between. Back up D1, R2, Durable Object state, private settings and installation encryption custody. Stop the old Worker before updating and retain native owners, memberships, permissions, support history, files, erasure fences and all applied migration identities. Use Node 22.20.0, pnpm 10.12.4 and rer 0.2.179. Keep Wrangler migration `v1` and the `CONVERSATIONS` binding. Run `rer deploy --dry-run` against the retained installation before deploying. An already claimed workspace keeps its name, website and settings: setup's answers are read only by the first owner claim. To roll back this update, redeploy v0.4.59; no data change needs undoing.

_Run Edit Run fleet, 2026-12-03._

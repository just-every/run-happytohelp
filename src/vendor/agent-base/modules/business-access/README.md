# business-access

An owner can let the Business **ask, not enter** in a linked tool: what it signs opens nothing there, and the count of waiting
requests, activity, the company name and Stop go on. The owner sets it with their own Cloudflare login, `rer deploy --business
ask|ask-with-words|enter`; no message can change it.

rer moves the five settings a tool trusts its Business by into one variable, `RER_BUSINESS_ASK`. A tool that reads only the five
runs as one without a Business, also a version that never heard of this. `gate.ts` alone reads what stands in the one.

The choice also stands in the secret `RER_BUSINESS_ACCESS` (`ask@<time>`, `ask-with-words@<time>`). An older rer drops a variable it does
not know and may put the five back, but it keeps every secret, and `underAccessSetting` takes the five away again while that one is there.
`RER_OWNER_PROOF_SECRET` stays on the Worker under its own name: it opens nothing, and the tool goes on proving its owner answer with it.

| Part | What it does |
|---|---|
| `setting.mjs` | The variable and the secret: what rer writes and the tool reads |
| `begin.ts` | Ends once what was given out before: passes, keys, grants, lasting yeses, waiting requests, and the app's sign-ins |
| `limits.ts` | The Business's signed rules as a limit beside the owner's. They can only make them stricter |
| `gate.ts` | Every request of the Business: the few it still answers, `403 business_may_only_ask` for all others |
| `asks.ts` | `GET /api/rer/asks` and `POST /api/rer/asks/answer` for the helper on the owner's computer (`ask-with-words` only) |
| `team.ts`, `page.ts` | People can be removed or lowered, never added or raised. What the owner reads on Agents |

## Taking it into a tool

1. Apply `schema/business-access.sql` as a migration of the tool.
2. At the start of every handler (fetch, queue, scheduled, email), before anything else reads the settings, take them from
   `underAccessSetting(env)`. Declare `RER_BUSINESS_ACCESS` as an optional secret in `deploy.json`. Then call `beginAsking` where `readAsk(env.RER_BUSINESS_ASK)` says the
   setting is on, else `endAsking`. Its `ends` are the tool's own statements that end sessions, sign-in links, invitations and apps.
3. Give each request to `businessGate` before any other route; null means that it is none of the Business's.
4. Add `businessAccess`, `ownerSection` (`accessSection`) and `companyPolicy` (`limitedPolicy`) to the agent door's options.
5. While the setting is on, send no sign-in mail through Run Edit Run's relay: a link could be opened on the way.
6. A tool whose people have passwords gives rer the view `rer_owner_passwords(operator_id)`. Without it, and without its own mail
   provider, the owner is told to set one and nothing is changed.

A tool shows `rer_business_access` in `/.well-known/oauth-protected-resource` once step 4 is done. rer refuses the setting without it.

## What stays open

Reports, which the owner's agent writes itself; tool names, results and record ids in activity; whoever holds the owner's
Cloudflare login or computer; and our own software: the owner runs it and takes its updates.

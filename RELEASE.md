# HappyToHelp 0.4.116

An owner who opens a request from an agent now always sees what waits, and one button that lets him answer it. Every yes he gives is carried out by itself.

**What an owner sees**

- **Signed in, but not able to answer.** After the first claim, a link from `rer signin` or **Open HappyToHelp** in Business, `/agents` said "No installer grants for this workspace" while requests waited. It now says how many wait and what each one is. A request's own address shows what the agent asks. Both say why he cannot answer yet and have one button, **Email me a sign-in link**.
- **Signed out.** The same addresses offer **Email me a sign-in link** and **Use your password**.
- **Back to the request.** Each of these ways leads back to the request he opened, also through a second factor.
- **No mail from this installation.** The page says so and explains the one-time link. It no longer offers a mail that cannot leave, also when a managed mailbox is not active. Holding automatic customer mail does not hold sign-in mail.

**What a yes does**

- A yes to one reply or article no longer closes the others that wait. Each waits for its own answer, in any order, and is sent or published once.
- A yes given while the policy from Business has run out is no longer used up. The page says so, and the request waits for the same yes a minute later.
- A customer never hears the same thing twice. When the agent has meanwhile answered afresh, a late yes to the old words sends nothing.

**For agents**

- `GET /agents/api/approvals` no longer answers an owner with an empty list while requests wait. It lists them with a `sign_in` object that names the sign-in that opens them.
- Repeat a waiting call with the same `idempotency_key` to see its answer. If the answer names a `standing_approval`, the owner now allows this kind. Do not send the waiting call again under a new key unless it cannot wait. Follow [When the first replies wait together](docs/AGENT-DOOR.md#when-the-first-replies-wait-together).

**Who may answer has not changed.** Whoever holds the deployment can open a `rer signin` session, an agent included, so that session reads and never decides. Teammates, other workspaces and visitors see no more than before.

**Also changed.** The HappyToHelp link on the agent pages opens the inbox. Too many sign-in requests now get a sentence instead of a bare error.

**What to know**

- A request made under an older revision of the company policy is still refused when he says yes. The agent has to ask again.
- Requests that wait beside a standing approval stay on `/agents` until they are answered or their 30 days are over.
- On an account with a password, a `rer signin` session can still answer, as before.

**There is no migration.**

### Upgrading from 0.4.115

There is no migration. Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Start 0.4.116 on the same stores.

Refresh tool discovery with `tools/list`: the descriptions of tools that wait for the owner changed. No scope, grant or setting changes. Requests that wait keep waiting and can be answered after the upgrade. A request that an earlier version closed stays closed, so the agent asks again.

### Returning to 0.4.115

Before you return, let the owner answer what waits. In 0.4.115 the first yes to a kind closes the other waiting requests of that kind, and a yes given while the policy has run out is used up.

Pause and drain again. Restore the recorded 0.4.115 Worker and bindings over the same stores and refresh tool discovery. There is no migration to keep or reverse. Answers already given and standing approvals stay. An owner in a `rer signin` session sees an empty Agents page again: he has to sign in with a mailed link and then open the request's address once more. Never replay jobs, approvals or provider requests.

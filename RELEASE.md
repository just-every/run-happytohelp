# HappyToHelp 0.4.125

You let your own agent in with a key you make yourself, and you give your first yes by opening HappyToHelp from your Business, without waiting for a mail. A company that keeps Zendesk or Freshdesk can let its agent answer the open tickets there. And a new desk now really starts quiet.

**What you can do now**

- **Let your own agent in.** Open **Agents → Your own agent**, give the key a name, choose **Look only** or **Look and work**, and say for how long, up to 90 days. The key is shown once. "Look only" reads. "Look and work" also writes drafts and notes and sorts tickets. No key answers a customer, publishes an article or changes a setting. Your rule under **Agents** decides each call, and what needs your yes still asks you. **Stop** ends a key at once. No Business is needed. [How a key works](docs/AGENT-DOOR.md#let-your-own-agent-in-with-a-key).
- **Say your first yes from your Business.** Press **Open HappyToHelp** in your Business. That shows that it is you, so you can answer your agent straight away, also when this installation sends no mail and you have no password here.
- **Keep your help desk.** Under **Settings → Your help desk**, connect Zendesk or Freshdesk. Your agent reads the open tickets there, looks up how you answered before, and leaves its answer as a private note. Your team sends it, changes it or throws it away where it works today. With your yes your agent sends the answer itself. Closed tickets are not copied. [Keep your help desk](docs/keep-your-desk.md).
- **Be asked less about money that is none.** A reply or help article that only explains where the refund button is no longer waits for you. Your agent says of each text whether it decides anything about money. If it does, you are asked. A sum that you have published nowhere always goes by your company's policy, whatever your agent says.
- **Read articles as people will.** A draft written in HTML is shown to you as plain text when it waits for your yes.

**What an agent can now do**

- Work with a key from its owner, without a Business.
- Read who waits in the desk the company keeps, find earlier answers, leave a note, send an answer after a yes, and keep a short rule from a note that somebody changed: the eight `happytohelp.outside_desk` tools.
- Ask with `happytohelp.outside.list` whether somebody wrote, and get only ids and times.
- See when it was asked twice about money: a call refused with `money_look_again` sent nothing and quotes the sentence.

**Mended**

- **A new desk of a Business starts quiet.** In 0.4.124 it did not: the workspace is made before the pairing, so the away message, "Request received", "Request solved" and the rating request stayed on and the assistant answered by itself. They now go off when the pairing brings the company's rule, if no customer has written yet. What you turned on or off yourself stays. The page no longer names a rule of your company where there is none.
- A sign-in that shows only who holds the installation, such as the first claim, `rer signin` or the link from `scripts/hosted-signin.mjs`, can read what waits, pause agents and stop a key, and nothing else about them. So an agent on that computer cannot give its own yes.
- Restoring an older backup with `--journal` is refused when somebody was erased after it was made. Nothing is written then.
- The link of a computer you already approved says so instead of asking again.
- With email off, the guides and the page of a request name the owner's own sign-in email first. The guide to email says rightly when `--set-secret` turns email on.

**Before you rely on it**

- **Your agent's word about money counts.** If it says twice that a reply decides nothing about money, the reply goes out, also when it says "We will refund last month to your card today". The security log shows what it said. To read every mention of money first, add the [rule for it](docs/AGENT-DOOR.md#money-needs-the-owners-own-yes) to your company's policy.
- **Keeping your help desk was never tried on a real Zendesk or Freshdesk,** only on played ones. It is meant for Cloudflare's Workers Paid plan and is untried on the free one.
- A customer who writes in your other desk in the very second in which an answer goes out can be missed by that answer.
- Zendesk may mail a private note to the person the ticket is assigned to. Attachments are neither read nor sent.
- A customer who writes between the first deploy and the pairing still gets the automatic messages, and that desk keeps them on. Set `"AUTOMATIC_MESSAGES": "off"` in the [setup answers](docs/SETUP-WORKFLOW.md#messages-that-go-out-by-themselves) to leave no such gap.
- Without a Business, without a password and with email off, you cannot answer an agent. Turn on the [owner's sign-in email](docs/email.md#send-only-the-owners-sign-in-link).
- A key works only where your Business does not require agents that it signs in itself. The page says so.
- When you turn email on in an installation that had it off, pass the same private file to every later deploy. rer 0.2.282 refuses a deploy without it, and the running desk stays up.

**What the update changes for what is already there**

Nothing is sent to a customer by the update. Tickets, settings, waiting requests, a yes that lasts and scheduled replies stay as they are. Three things to know:

- An owner who signed in with a link from `scripts/hosted-signin.mjs` signs in once more, with a password, a mailed link or from the Business, before answering an agent.
- **A rule for money and the public that your company already has now also holds each article that only mentions money.** Take it out of the policy, or leave it if you want that.
- A desk that was started with 0.4.124 less than 30 days ago, belongs to a Business and has had no customer yet goes quiet too.

**Three migrations,** which add tables and change no existing row.

**You can undo** to 0.4.124 on the same stores. It was tried on synthetic data, back and forward again.

### Upgrading from 0.4.124

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Apply `378_business_open.sql`, `379_own_agent_keys.sql` and `380_outside_desk.sql` once, in this order, after 377, then start 0.4.125 on the same stores. They add tables and two indexes, change one trigger, change no existing row and need no backfill.

Refresh tool discovery with `tools/list`: there are eight new tools for a desk the company keeps, `happytohelp.outside_desk.*`, and `happytohelp.outside.list`. The owner grants them by their own names. **An agent that writes to customers must handle `money_look_again`**: nothing was sent; read the quoted sentence and make the same call with a new `idempotency_key` and its answer in `money`. An owner who signed in with a link from `scripts/hosted-signin.mjs` signs in again, with a password, a mailed link or from the Business, before answering an agent. If your policy has a rule for `money` and the public that asks or blocks, look at it: it now holds every article that mentions money.

### Returning to 0.4.124

**First disconnect a desk you keep, if you will stay on 0.4.124.** That deletes its key and everything kept from it. 0.4.124 does not know the other desk: it looks at nothing and writes nothing there, and cannot delete the key. Notes that are already on tickets stay in that desk.

Then pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.124 Worker and bindings over the same stores and refresh tool discovery. Keep migrations 378, 379 and 380 and their ledger entries; 0.4.124 does not use what they added.

- Keys that owners made are refused with 401 there. They work again after a new update unless they were stopped or have run out. To end one for good, stop it before you go.
- Opening HappyToHelp from the Business signs in there but does not count as proof. The owner answers agents after a mailed link or a password.
- An answer to the other desk that still waits for a yes cannot be sent there. Take it back before you go.
- 0.4.124 holds every reply and article about money by its own word list again. What waits goes on waiting, and your yes sends it once.
- There a link from `scripts/hosted-signin.mjs` counts as the owner's own sign-in, as before. Keep the credentials that deployed the desk from your agents.
- A desk that started quiet stays quiet.

Never replay jobs, approvals or provider requests.

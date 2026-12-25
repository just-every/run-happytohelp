# HappyToHelp 0.4.134

Your Run Edit Run Business may now ask in HappyToHelp, and not enter, if you choose so. Then nothing it signs can open HappyToHelp, or the Zendesk or Freshdesk you keep, or loosen your rules, whoever holds its signing key. As installed, nothing changes: your Business enters as before until you choose.

**This is about what your Business signs.** While it can still use your Cloudflare account, Run Edit Run can read what HappyToHelp stores there, and undo this choice. To end that, take its permission back in Cloudflare. You also still run software that we write, and take its updates from us.

**What is new**

- **One command turns it on, and one turns it off.** `pnpm run business-access ask`, in the folder you deployed from, with the Cloudflare credentials that deployed it. It works with the rer that HappyToHelp brings. Before it changes anything it checks that you can still sign in without your Business. Later deploys keep it. `pnpm run business-access enter` ends it.
- **What your Business still gets:** how many requests wait, a list of what agents did, without names or text, and Stop. Its rules can only make yours stricter.
- **Your own agent can answer customers.** With the choice on, `/agents/keys` offers **Look, work and ask**. Such a key writes answers here and in the desk you keep. Each one waits for your yes under **Agents**.
- **Or your own rule lets answers go.** Choose **Allow** for **Sending outside the company**, and nobody reads an answer before the customer does. An answer that decides about money, or names a sum that is in no published help article, still waits. Only a rule that you save in HappyToHelp after you turned this on counts. Nothing your Business signs can let an answer go.
- **The page Agents says it all** under **What your Business can do here**: what it cannot do, what it can, and what the choice does not cover.

**When you turn it on**, everybody signs in once more, and every agent key, pass, connected app, paired computer, open request, lasting yes and saved rule from before ends. Your team, passwords, passkeys, API tokens, webhooks, connections, workflows and AI instructions stay: look through them yourself. Replies that were scheduled are taken back: schedule them again. **The chat widget gets a new secret.** If your website signs your customers in to the chat, copy the new one from Settings, Chat widget, to your website: until then those customers cannot chat. Do it before you connect a mailbox or a help desk, if you can. The guide goes through it step by step: [Let your Business ask, and not enter](https://github.com/just-every/run-happytohelp/blob/v0.4.134/docs/AGENT-DOOR.md#let-your-business-ask-and-not-enter).

**What does not work yet**

- **Answering on Today, with the words of a request,** under this choice. That is `ask-with-words`, and it needs the helper of rer 0.2.284 and a Business that knows it. Until you have both, the words go nowhere and you answer in HappyToHelp, under **Agents**.
- **Mail through Run Edit Run.** The command refuses while your customers' mail runs through it, because that would stop.

**Before you rely on it**

- **A version older than 0.4.134 does not know the choice and lets your Business in again**, with its next signed rules. The same holds for a rollback in Cloudflare to a deployment from before you chose it. **Never go back further than 0.4.131 with the choice on:** on 0.4.130 or older your Business can read again and may go on showing that it may only ask. Run `pnpm run business-access enter` first, or stop at 0.4.131.
- It was tried with invented data, a played Cloudflare account and a stand-in Business, never with a real company.
- You can use **Apply** on Today with HappyToHelp 0.4.128 or newer. A request to which you said yes on an older version, or just before an update, and nothing happened, you decide alone, under **Agents** in HappyToHelp. If you go back to a version older than 0.4.128, the old warning about **Apply** holds again.

**Coming from 0.4.132 or older**

You can go straight to 0.4.134. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.134/CHANGELOG.md).

**You can undo**, to 0.4.133 on the same stores. If your Business may only ask, read first what that does to it: it can enter again.

### Upgrading from 0.4.133

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Apply `386_business_asks.sql` once, after 385, then start 0.4.134 on the same stores. It makes one empty table and one view, changes no row and needs no backfill. Never let both versions serve at the same time.

**From 0.4.133, 0.4.132, 0.4.131, 0.4.130 or 0.4.129** that is the only migration. From 0.4.132 or older, the steps under **Upgrading from 0.4.132** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.134/CHANGELOG.md) hold too: a request to write to a customer that waits is asked again. **Straight from 0.4.128, 0.4.127 or 0.4.126:** apply `385_session_renewal.sql` first, once, after 384. The steps under **Upgrading from 0.4.129** there hold too.

**There is one new secret, and it is optional:** `RER_BUSINESS_ACCESS`. Do not make it by hand. `pnpm run business-access ask` sets it after its checks, `enter` removes it, and later deploys keep it. While it is not there, a Business enters as before and nothing else changes.

Refresh tool discovery with `tools/list`. There is no new tool, and an agent of a Business needs no new permission.

**Where the owner turns it on:** every pass and key from before answers `401`, or `403 business_may_only_ask` for a pass of the Business. Ask the owner for a new key at `/agents/keys`. **Look, work and ask** also holds `happytohelp.conversations.reply` and `happytohelp.outside_desk.answer`. A call that waits for the owner is repeated with the same idempotency key, as before. Do not ask your Business for a permission.

### Returning to 0.4.133

**First, where a Business may only ask:** 0.4.133 does not know that choice. Your Business can enter again there, with its next signed rules, also when `RER_BUSINESS_ACCESS` stays on the Worker. Tell the owner first: the choice is then off. If that is not right for them, stay on 0.4.134.

**From there, never go back further than 0.4.131.** On 0.4.130 or older, what the Business signs opens your customers' words again, and the Business may not notice: it can go on showing that it may only ask. If you came from 0.4.130 or older, go back to 0.4.131 or newer, or run `pnpm run business-access enter` first.

Settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.133 Worker and bindings over the same stores and refresh tool discovery. No statement is needed. Keep migration 386 and its ledger entry, and never apply it again: when you return to 0.4.134, only the Worker changes.

- **A Look, work and ask key goes on in 0.4.133 until the next signed rules of your Business arrive.** It reads and works there, and answers no customer.
- **Scheduled answers that the owner's own rule let go** may not be sent in 0.4.133. Look at each one that waits before you go back.
- **When you start 0.4.134 again with the secret still there**, your Business may only ask again. If its signed rules arrived in between, everybody signs in once more, and every key, pass, paired computer and rule ends as on the first day, and the chat widget gets a new secret again. If you are not sure that they did, run `pnpm run business-access enter` and then `ask`.

**Back to 0.4.132 or older, if you came straight from there** (where a Business may only ask, no further than 0.4.131, see above): follow **Returning to 0.4.132** under 0.4.133, and what stands under each older version, in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.134/CHANGELOG.md), with the Worker you recorded. Keep migrations 385 and 386 and their ledger entries.

Never replay jobs, approvals or provider requests.

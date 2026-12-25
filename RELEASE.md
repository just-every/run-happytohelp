# HappyToHelp 0.4.132

You keep Zendesk or Freshdesk, and you have no Run Edit Run Business? Your own agent can now work there too, with a key that you make yourself. It lists who waits, reads a ticket, finds how you answered before and leaves a private note. A person in your team sends it.

**What is new**

- **A key of your own opens the desk you keep.** Make it on the page `/agents/keys`. **Look only** lists who waits, reads tickets and finds earlier answers. **Look and work** also leaves private notes. No key answers a customer in this version, whatever your rules say.
- **You can begin without any email.** If HappyToHelp sends no mail and no Business deployed it, the one-time link from `rer signin` now lets the owner set the first password. Until now such an owner could open the inbox and got no further: a password, rules for agents and a key each asked for an email that never came. With the password you sign in, set your rules and make the key.
- **A new message can start your agent.** A program that you run asks HappyToHelp with the same key who waits, in your desk too. HappyToHelp starts nothing by itself and brings no such program. Without one, ask your agent to look, or let it look on a timer.
- **The guide starts with this way.** [Keep your help desk](https://github.com/just-every/run-happytohelp/blob/v0.4.132/docs/keep-your-desk.md#with-your-own-key-without-a-business) goes through all of it, from installing to stopping, and says who can read your customers' mail.

**If you already made a key**

It goes on as before and does not open the desk you keep. The page says so beside it. Make a new key, give it to your agent and stop the old one.

**Who can read your customers' mail**

Without a Business, nothing that Run Edit Run signs opens your HappyToHelp. You still run software that we write, in your own Cloudflare account, and you take its updates from us. HappyToHelp holds the key to your desk and can do there what the person who connected can do. What your agent reads goes to the provider of its model.

**With a Run Edit Run Business**

Nothing changes. Your agent gets in through your Business as before, and it can still send an answer after your yes. You can use **Apply** on Today again: the Business has had its half of the repair since 25 December 2026, and it goes with HappyToHelp 0.4.128 or newer. One kind of request you still decide alone, under **Agents** in HappyToHelp: one to which you said yes on an older version, or just before an update, and nothing happened. Look first at what became of it. If you go back to a version older than 0.4.128, the old warning about **Apply** holds again.

**Before you rely on it**

- HappyToHelp was tried with invented mail and played desks, never with a real Zendesk or Freshdesk account.
- Whoever holds your Cloudflare account can set the first password of an owner who has none. If you install HappyToHelp for somebody else, let that person open the first link. Once there is a password, no such link changes it.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan and needs R2 for its files. It is untried on the free one.

**Coming from 0.4.130 or older**

You can go straight to 0.4.132. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.132/CHANGELOG.md).

**You can undo**, to 0.4.131 on the same stores. Nothing is sent to a customer by the update, and tickets, settings, lasting yeses and scheduled replies stay as they are.

### Upgrading from 0.4.131

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.132 on the same stores. **From 0.4.131, 0.4.130 or 0.4.129 there is no migration.** There is no new setting to make, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from 0.4.128, 0.4.127 or 0.4.126:** do the same, and apply `385_session_renewal.sql` once, after 384, before you start 0.4.132. It is the only migration from each of them. The steps under **Upgrading from 0.4.129** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.132/CHANGELOG.md) hold too.

Refresh tool discovery with `tools/list`. There is no new tool. For an agent of a Business no permission changed.

**For an agent with a key of the owner:** a key made from now on holds `happytohelp.outside_desk.list`, `.read`, `.earlier` and `.report`, and with **Look and work** also `.draft` and `.learn`. A key from before keeps what it had: those calls answer `403 insufficient_scope`, and `happytohelp.outside.list` names no ticket of the kept desk. Ask the owner for a new key at `/agents/keys`. No key holds `happytohelp.outside_desk.answer`.

**For the program that starts the agent:** with a new key, `happytohelp.outside.list` also names who waits in the kept desk, and `happytohelp.conversations.list` with `{"needs_reply":true}` and nothing else has `kept_waiting`.

**For an installation without mail and without a Business:** the one-time link of `rer signin` or `node scripts/hosted-signin.mjs` opens **Profile → Security** while the owner has never proven who they are. There it sets the first password within 15 minutes. Let the owner open that link.

### Returning to 0.4.131

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.131 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **An owner's own key no longer opens the kept desk.** Its other tools go on. The desk stays connected and is looked at as before, and notes that are there stay. When you start 0.4.132 again, a key made with it opens the desk again.
- **A first password that was set stays** and works in 0.4.131. An owner without mail who has none yet cannot set one there.

**Back to 0.4.130 or older, if you came straight from there:** follow **Returning to 0.4.130** under 0.4.131 in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.132/CHANGELOG.md), with the Worker you recorded. It says what each older version needs. To 0.4.128, 0.4.127 and 0.4.126 that is one statement that ends long sign-ins. Keep migration 385 and its ledger entry.

Never replay jobs, approvals or provider requests.

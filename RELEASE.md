# HappyToHelp 0.4.131

A private note no longer deletes the reply that you saved. Your agent can look for waiting customers every 30 seconds without using up your database's daily allowance. And it is asked far less often to read its own harmless sentences again.

**What is better**

- **A private note leaves your draft alone.** If you had saved a reply and your agent then wrote a private note on the same ticket, your reply was gone. Now a note by an agent never touches a saved draft. A note that you write yourself uses up only what you had saved in the note box, not your reply.
- **Looking costs nothing when nobody waits.** Each time your agent asked whether somebody waits, HappyToHelp wrote 13 rows to its database, or 22 when your Business sent the agent. Every few minutes, day and night, that was a good part of what Cloudflare's free plan allows. Now a look that finds nobody writes nothing. It is therefore not in **Activity** either, and does not count toward a daily limit you set for your agent. A look that finds somebody is recorded as before.
- **Fewer needless second looks at money.** Before a reply that may give, promise, refuse or change money, HappyToHelp stops your agent once and asks it to read the reply again. It also did that for ordinary sentences such as “This changes that invoice only”. In a trial, 30 of 44 ordinary replies were stopped that way. Of the 42 sentences that caused it, one is still stopped. The rules that you set for money, and what needs your yes, have not changed.
- **Add mailbox asks: Live mail or Read only?** Neither is chosen for you any more. **Live mail** lets HappyToHelp send and receive. With **Read only** you keep answering in that mailbox.
- **It says before you begin that you must confirm it is you.** Connecting a mailbox ends with your password or an emailed sign-in link. If you can give neither yet, the form says so first, and not after your work at Google or Microsoft.
- **An invitation shows the real role.** A Collaborator was told that they were invited as Owner. They never had an owner's rights, only the word was wrong.

**Prepared, and without effect yet**

HappyToHelp can now prove to your Business that an answer about its owner comes from this very installation, and it says whether the owner can sign in without an agent. This does nothing until your Business and `rer` 0.2.284 have their part of it. There is nothing for you to do, and it changes nothing about who can reach your Cloudflare account. [Who can read customer mail](https://runeditrun.com/business/details#who-can-read) says who can.

**Before you answer several requests at once from your Business**

The warning of 0.4.128 still holds. If a request comes back to which you already said yes, do not use **Apply** on Today while it is there. [What to do when a request comes back](https://runeditrun.com/business/details#returned).

**Before you rely on it**

- The money check compares words, in English. It still asks about some harmless sentences, more often when they use wordings that we did not try. Some sentences about money it never caught, and still does not, such as “Your balance is now zero.” It is a second look for your agent and no lock: what your agent may promise is what your rules say.
- HappyToHelp was tried with invented mail and played providers, never with a real Gmail, Microsoft 365, Zendesk or Freshdesk account.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan and needs R2 for its files. It is untried on the free one.

**More to read:** [check which version you have](https://runeditrun.com/business/details#version), [disconnect a desk or a mailbox](https://runeditrun.com/business/details#take-back), and [delete the copy of your mail](https://runeditrun.com/business/details#leave-mailbox).

**Coming from 0.4.129 or older**

You can go straight to 0.4.131. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.131/CHANGELOG.md).

**You can undo**, to 0.4.130 on the same stores. Nothing is sent to a customer by the update, and tickets, settings, lasting yeses and scheduled replies stay as they are.

### Upgrading from 0.4.130

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.131 on the same stores. **From 0.4.130 or 0.4.129 there is no migration.** There is no new setting to make, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from 0.4.128, 0.4.127 or 0.4.126:** do the same, and apply `385_session_renewal.sql` once, after 384, before you start 0.4.131. It is the only migration from each of them. The steps under **Upgrading from 0.4.129** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.131/CHANGELOG.md) hold too, also from 0.4.129: an agent that answers in a kept Zendesk or Freshdesk gives each rule as `{id, part}`, and takes back answers that `owner_answers` calls `overtaken`.

Refresh tool discovery with `tools/list`. There is no new tool, no new permission, and no field of `happytohelp.conversations.reply` changed.

**For the program that starts the agent:** you can call `happytohelp.outside.list` every 30 seconds. An answer that names nobody writes nothing to the database. The limit of calls a minute holds as before.

**For the agent:** you no longer need to write a private note before the draft. A note leaves a saved reply where it is, in either order. `money_look_again` comes less often, and means the same when it comes: read the quoted sentence, then send the call again as the answer says.

**`RER_OWNER_PROOF_SECRET`** is an optional secret that `rer` 0.2.284 or newer will set with the other values of the pairing. Do not make one yourself. Without it HappyToHelp works as before. With a value that is not in the right form, it answers the Business's question about the owner with an error.

### Returning to 0.4.130

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.130 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **A private note deletes a saved reply again**, also when an agent writes it. Let the agent write its note before the draft.
- Every look for waiting customers is written to the database again. Let the program ask less often.
- `money_look_again` comes as often as before.
- 0.4.130 sends no proof about its owner. A `RER_OWNER_PROOF_SECRET` that was set stays there unused.

**Back to 0.4.129 or older, if you came straight from there:** follow **Returning to 0.4.129** under 0.4.130 in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.131/CHANGELOG.md), with the Worker you recorded. It says what each older version needs. To 0.4.128, 0.4.127 and 0.4.126 that is one statement that ends long sign-ins. Keep migration 385 and its ledger entry.

Never replay jobs, approvals or provider requests.

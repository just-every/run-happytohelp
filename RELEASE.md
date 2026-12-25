# HappyToHelp 0.4.133

The email you approve is now the email your customer gets. Until now, two lines and a signature stood on an email from your AI agent that the request did not show you. Now you see all of it before you say yes, and you decide what those lines say.

**What is new**

- **You approve the whole email.** The request shows the sender, the subject, the lines above your agent's words, the words, the signature and every link, and also the formatted email as your customer sees it. The same code makes the request and the email. Your Business is given the same text for Today.
- **If the email changes, you are asked again.** Change a name, a line, a signature or a sender while a request waits, and your yes to it sends nothing. An email that you approved and that has not left yet stops too. Your agent then shows you the new one.
- **You decide about the two lines.** Above each of these emails stand a name and “This reply was written by an AI assistant.” Under **Settings → Email → Email your AI agent writes** you can change each of them or leave it out. If you choose nothing, the line about AI stays. Some countries require that customers are told about AI: check what holds for you.
- **Nobody is said to have read what they did not.** You can write, for example, “Written with an AI assistant, read and approved by Tamsin”. That stands only on emails that the person who saved it approved. Every other one keeps the plain line.
- **Email that you turn on later really turns on.** If HappyToHelp was set up with email off and you then added a mail provider, nothing was sent and nothing said why. Now the command that adds the provider stops and names the one line to change, and Settings says it too. If you turned email off on purpose, it stays off.
- **Read a Gmail mailbox without sending.** [One page](https://github.com/just-every/run-happytohelp/blob/v0.4.133/docs/gmail-read-only.md) has every step, at Google and in HappyToHelp.

**What changes for you with this update**

- **The name on top is now your company's.** Until now it was the name that your agent signed in with, which could be the name of a computer.
- **Requests to answer or write to a customer that wait during the update must be asked again.** They showed only your agent's words. A yes to one sends nothing and says why.
- A reply that you already approved for a later time leaves then, as before, with your company's name on top.

**Before you rely on it**

- This was tried with invented mail and a played mail provider and Google, never with a real one. The steps at Google follow Google's own help pages of 25 December 2026.
- If you keep Zendesk or Freshdesk, that desk adds its own frame to an answer, such as its signature. HappyToHelp cannot show you that part.
- HappyToHelp's own assistant, which answers without your agent, goes on saying that it is AI.
- With HappyToHelp 0.4.128 or newer, you can use **Apply** on Today again. A request to which you said yes on an older version, or just before an update, and nothing happened, you decide alone under **Agents** in HappyToHelp. Below 0.4.128 the old warning holds again.

**Coming from 0.4.131 or older**

You can go straight to 0.4.133. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.133/CHANGELOG.md).

**You can undo**, to 0.4.132 on the same stores. The update itself sends nothing to a customer.

### Upgrading from 0.4.132

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.133 on the same stores. **From 0.4.132, 0.4.131, 0.4.130 or 0.4.129 there is no migration.** There is no new setting that you must make, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from 0.4.128, 0.4.127 or 0.4.126:** do the same, and apply `385_session_renewal.sql` once, after 384, before you start 0.4.133. It is the only migration from each of them. The steps under **Upgrading from 0.4.129** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.133/CHANGELOG.md) hold too.

Refresh tool discovery with `tools/list`. There is no new tool and no permission changed.

**Tell the owner**, once: above your emails now stands the company's name and not yours, with “This reply was written by an AI assistant.” as before. Under **Settings → Email → Email your AI agent writes** they can change either or leave it out.

**Requests that wait.** A yes to a `happytohelp.conversations.reply` or `happytohelp.conversations.start` that was asked on an older version ends as `approval_evidence_changed` and sends nothing. Ask again with the same words and a new `idempotency_key`. The same happens from now on whenever the sender, a line, the signature or the subject changes before the yes. After the yes, an email that would leave otherwise stops: `email_status` says `mail_changed`, and a scheduled reply is `cancelled` with the reason. [The email the owner approves](https://github.com/just-every/run-happytohelp/blob/v0.4.133/docs/AGENT-DOOR.md#the-email-the-owner-approves) has the rest.

**Read** `email.above_your_words` in `happytohelp.integrations.read` before you write. It has the lines that HappyToHelp puts above your words, `null` for one that the owner left out. Do not write them yourself.

**If you deploy it, and email was off from set-up:** a `--set-secret` list that names `MAIL_PROVIDER` without `MAIL_MODE` is now refused before anything changes, and the refusal names the command or the line that turns sending on. Where the Worker already holds the provider, ask the owner whether customers may get email from it. If yes, run `rer deploy --environment production --set-secret MAIL_MODE=own`, or `=rer` for the sender of a Business. The update itself turns nothing on. [Turn email on after setup](https://github.com/just-every/run-happytohelp/blob/v0.4.133/docs/email.md#turn-email-on-after-setup) goes through it.

### Returning to 0.4.132

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.132 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **The lines go back too.** On 0.4.132 every email from an agent again has the name that the agent signed in with and “This reply was written by an AI assistant.”, whatever the owner chose, and the request does not show them. Tell the owner before you go back.
- **Requests that wait** for a yes to an answer or a first message are refused once and must be asked again.
- **The owner's choice of lines** stays in the database, but saving other workspace settings on 0.4.132 can remove it. Look at it when you start 0.4.133 again.

**Back to 0.4.131 or older, if you came straight from there:** follow **Returning to 0.4.131** under 0.4.132 in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.133/CHANGELOG.md), with the Worker you recorded. It says what each older version needs. Keep migration 385 and its ledger entry.

Never replay jobs, approvals or provider requests.

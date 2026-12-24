# HappyToHelp 0.4.129

You stay signed in while you use HappyToHelp, and an approval link brings you to the request that waits. In the help desk you keep, your agent opens a ticket you name at once, finds what the same customer was told before, and writes nothing on an old reading.

> **Before you answer several requests at once from your Business:** the warning of 0.4.128 still holds. Until Run Edit Run confirms a matching Business, do not use **Apply** on Today while a request is there to which you already said yes and nothing happened. Decide that one alone, as **Which Business goes with it** below says. Everyone else can use **Apply** as usual.

**What you can do now**

- **Stay signed in.** Until now, HappyToHelp signed you out a day after you signed in, however often you used it. Now a browser that you use stays signed in. It ends after 7 days without use, and 30 days after you signed in at the latest. Signing out, changing your password or losing your access still ends it at once.
- **Come back to the request.** When you do have to sign in, by password, by a mailed link or from your Business, you arrive at the request you opened, not in an empty Inbox.
- **Name a ticket by its number.** Tell your agent “look at ticket 2199”, and it reads that ticket in your Zendesk or Freshdesk at once. Before, it could wait five minutes or more until HappyToHelp had seen the ticket by itself. It has to be open or pending there.
- **Stop an answer with a private note.** Write “wait, I call them” on the ticket in your desk, and what your agent wrote before that is not sent, also after your yes. The same goes for a rule you add or remove.

**What an agent can now do**

- `happytohelp.outside_desk.read` takes `number` instead of `id`, and gives the owner's `rules` and a `revision`. `draft` and `answer` need that `revision`. When a message, a private note or a rule is new since, they answer `revision_conflict`, and nothing is written.
- `happytohelp.outside_desk.earlier` also finds the last finished tickets of the same customer in Freshdesk, whatever their subject. `coverage` says what was looked at, so that “nothing found” is not taken for “never answered”. [How to answer in the kept desk](docs/AGENT-DOOR.md#answer-in-the-desk-the-company-keeps).

**Mended**

- **A code from your authenticator app works again after you paired a phone.** Until now, HappyToHelp refused every later code of somebody who had paired one.
- **A draft no longer says that it rests on no earlier answer when your agent only did not name one.** The note now says that none was linked, and whether HappyToHelp had shown your agent any for this ticket.

**Which Business goes with it**

HappyToHelp marks a request that came back after a yes that did nothing. Only a Business that knows the mark leaves the choice on Today to you. To see which version serves you, open <https://app.runeditrun.com/api/version>, without signing in, and compare both `sha` and `version` with what Run Edit Run names as confirmed. Until then, for a request to which you said yes and nothing happened:

1. Do not use **Apply** on Today while it is in the list.
2. Look first at what became of it: the ticket, the article, or the request under **Agents** in HappyToHelp. Never press again to find out.
3. Open it alone: choose **Agents** in HappyToHelp, then the request under **Waiting for approval**, and press **Approve** or **Decline** there.

**Before you rely on it**

- **With two-factor sign-in, your code or passkey is asked again after a day.** You stay signed in and come back to the same page.
- **If you sign in only by opening HappyToHelp from your Business**, you can read on for as long as you stay signed in. To answer a request, open HappyToHelp from your Business once more when a day has passed. In the same browser, and within 15 minutes, you arrive at the request you left.
- Freshdesk cannot refuse an answer because the ticket changed. A private note that arrives in the very moment of sending can be missed there.
- Earlier answers come from finished tickets only. An answer on a ticket that is still open or pending is not found.
- Keeping your help desk was never tried on a real Zendesk or Freshdesk, only on played ones.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan and needs R2 for its files. It is untried on the free one.

**What the update changes for what is already there**

- Nothing is sent to a customer by the update. Tickets, settings, lasting yeses and scheduled replies stay as they are.
- You sign in once more, within a day of your last sign-in. From then on you stay signed in.
- **An answer for the desk you keep that your agent wrote before the update no longer goes out**, also when you say yes: nobody can tell which notes and rules your agent had read. It takes the answer back and writes it anew. You need not do anything. Other waiting requests stay as they are.
- There is one small migration. It changes no ticket and no setting.

**You can undo** to 0.4.128 on the same stores. It was tried on synthetic data, back and forward again.

### Upgrading from 0.4.128

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Apply `385_session_renewal.sql` once, after 384, then start 0.4.129 on the same stores. It replaces two triggers, so that a sign-in that goes on does not end a paired phone. It changes no row and needs no backfill. There is no new setting and no new secret, and automatic messages stay as they are. Never let both versions serve at the same time.

Refresh tool discovery with `tools/list`: there is no new tool, and an agent needs no new permission. **An agent that answers in a kept Zendesk or Freshdesk must pass on `revision`** from `happytohelp.outside_desk.read` with every `draft` and `answer`. Without it, they are refused and nothing is written.

**First step after the update, for the agent, where a company keeps its desk:** call `happytohelp.outside_desk.list`. Take back each answer that `owner_answers` calls `overtaken` with `happytohelp.outside_desk.withdraw`, read its ticket again, and write anew if the customer still waits. Do not ask the owner to decide those.

**Tell the owner** that he signs in once more within a day, and then stays signed in while he uses HappyToHelp. The warning about **Apply** on Today still holds until Run Edit Run names a Business as confirmed: compare both `sha` and `version` at <https://app.runeditrun.com/api/version>. It is only about a request to which he already said yes and nothing happened. He decides that one alone, under **Agents** in HappyToHelp, after a look at the actual result. Do not ask him to go through his other waiting requests one by one.

### Returning to 0.4.128

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Take back the agent's answers that wait for the kept desk. Never let both versions serve at the same time.

Pause and drain again, and back up D1. End the sign-ins that would last longer than a day, because 0.4.128 would not ask their owners for a second factor again:

```sql
UPDATE sessions SET revoked_at=CAST(unixepoch('subsec')*1000 AS INTEGER) WHERE role<>'contact' AND revoked_at IS NULL AND expires_at>CAST(unixepoch('subsec')*1000 AS INTEGER)+86400000;
```

Those people sign in again, and phones they paired are paired again. Then restore the recorded 0.4.128 Worker and bindings over the same stores and refresh tool discovery. Keep migration 385 and its ledger entry, and never apply it again: when you return to 0.4.129, only the Worker changes.

- Everyone is signed out a day after signing in again.
- A code from an authenticator app is refused again for somebody who paired a phone. A passkey or a recovery code works.
- `happytohelp.outside_desk.read` takes no `number`, and `draft` and `answer` take no `revision`. A private note or a new rule no longer stops an answer there.
- An answer for the kept desk that was written on 0.4.129 and still waits is not sent on 0.4.128, also after a yes. The same holds the other way round. The agent writes it anew.
- `earlier` compares subjects only in Freshdesk, and says nothing about what it looked at.

Never replay jobs, approvals or provider requests.

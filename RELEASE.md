# HappyToHelp 0.4.127

Your Business can answer several requests in one go. You can take a lasting yes back until the moment something goes out. And a yes that was interrupted says what became of it, instead of running for good.

**What you can do now**

- **Answer a group once.** When several articles or replies wait and you answer them together on Today in your Business, each of your answers counts. In 0.4.126 the first yes was carried out and the others waited for a second press.
- **Come back to an interrupted yes.** If HappyToHelp was stopped between your yes and its result, the request used to say "running" for good. Now, a minute later, it looks at its own records as soon as you or your agent ask. Either it is done, with its receipt, or the same question waits again and says why, or it says **Not confirmed**. Looking sends and publishes nothing, and nothing is repeated by itself. [When a yes is interrupted](docs/AGENT-DOOR.md#when-a-yes-is-interrupted).
- **Take a lasting yes back in time.** One that you take back while another answer of its kind is being carried out stops that answer, up to the moment it is written.

**What an agent can now do**

- Read `yes_unknown` where the owner said yes and HappyToHelp cannot tell whether the reply went out. Read the ticket first, and do not send it again.
- Read a request that waits again after an interruption: `approval.returned` says why, and a new yes over the API carries its `again_from`.
- Learn in the read you already make that somebody waits in the kept Zendesk or Freshdesk. `happytohelp.conversations.list` with `needs_reply` alone has `kept_waiting`: the latest time a message was heard there that still waits, or 0. Only a helper of the linked Business's owner gets it, and it holds no ticket, name or word. Read the desk itself with `happytohelp.outside_desk.list`.

**Mended**

- **A kept Zendesk or Freshdesk and its history agree.** The connection, or the end of it, and its entry in the security log are now written together. In 0.4.126 an interruption between the two left no entry.
- **Another desk in its place is left alone.** When you disconnect one desk and connect another while HappyToHelp still asks the first, that late answer no longer changes, disconnects or names the new one, and its waiting times and count of open tickets are not mixed up.
- Disconnecting takes back the key the desk held at the end, also when it was renewed a moment before.
- **A reply whose address changes at that very moment is not put on the ticket.** In 0.4.126 it was stored there as sent by your yes, while its mail was refused. Now nothing is stored or sent, the request says **Not done**, and your agent writes afresh for the new address.
- **The guide says what starts your agent for a kept desk.** The helper program beside your agent must read `happytohelp.outside.list`, or the new `kept_waiting`. One that takes only tickets and mail from the older lists hears nothing from your Zendesk or Freshdesk, and updating HappyToHelp alone does not change that: the helper needs updating too. The [guide](docs/keep-your-desk.md#how-soon-it-sees-a-new-message) no longer promises a start by itself.
- The guides name the limits Cloudflare gives today.

**Before you rely on it**

- **A changed request waits.** If the draft, the ticket, the recipient or the policy changed since you read it, or you took the lasting yes back, that one answer is not used and you are asked again. If it changes in the very moment of writing, nothing goes out and the request ends as **Not done**.
- **A request for one kind of answer** gets a fresh choice each time, because each answer adds to the record it shows. So does a request that your Business keeps in its older form.
- When the first answer of a group cannot be confirmed, your Business passes on nothing that depended on it, and does not try again by itself.
- An interrupted yes is looked at when somebody asks. There is no check on a timer.
- An interrupted publication never brings a lasting yes, even where the article is out. The next article asks you again, also when the interrupted run comes back late.
- **Not confirmed** means: look at the ticket or the article before anybody does it again.
- A yes that broke off under 0.4.126 after it had begun stays not confirmed where nothing is stored.
- Keeping your help desk was never tried on a real Zendesk or Freshdesk, only on played ones.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan and needs R2 for its files. It is untried on the free one.

**What the update changes for what is already there**

Nothing is sent to a customer by the update. Tickets, settings, lasting yeses, waiting requests and scheduled replies stay as they are, and a request you have already read on Today can still be answered. There is no migration and no new setting.

**You can undo** to 0.4.126 on the same stores. It was tried on synthetic data, back and forward again.

### Upgrading from 0.4.126

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Then start 0.4.127 on the same stores. There is no migration, no new setting and no new secret, and automatic messages stay as they are.

Refresh tool discovery with `tools/list`: there is no new tool, but `owner_answers` can say `yes_unknown` and the waiting queue can have `kept_waiting`. An agent needs no new permission. A Business needs no change: one that sends `Rer-Native-Approval-Batch: v1` with its private read can pass on several answers from one form.

A request that says "running" since an interruption is settled when somebody opens it or the agent repeats its call. Do not repeat the action yourself first.

### Returning to 0.4.126

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Reload Today afterwards and choose afresh, and press nothing in a page or form you opened before. Never let both versions serve at the same time.

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.126 Worker and bindings over the same stores and refresh tool discovery. No migration was added, so there is none to keep or repeat.

- A question that waits again after an interruption can be answered on 0.4.126. One that ended as done or not confirmed stays so.
- A yes that is interrupted there says "running" until 0.4.127 returns.
- **If your Business shows Today, or your agent calls `read_handover`, while 0.4.126 is back and such a yes is still running, the Business can close that request for good.** It then does not return to Today with 0.4.127 either. Open the request under **Agents** in HappyToHelp: once 0.4.127 is back, that page shows whether it was done or waits for you. Look there first and never repeat the action yourself.
- Returning your Business to an older version has the same limit: settle interrupted requests here first, and never press an old form to find out how a request ended.
- `kept_waiting` is gone there. A helper that relied on it hears nothing from your Zendesk or Freshdesk until 0.4.127 returns, so watch the desk yourself.
- Several answers from one form need a fresh press again after the first.
- The entries that 0.4.127 wrote in the security log stay.

Never replay jobs, approvals or provider requests.

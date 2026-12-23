# HappyToHelp 0.4.122

See what your agent would have sent by itself before you switch it on, keep every answer a customer writes under a quoted mail, let your agent send a reply at a set time, and find every call that waits for you on your Today.

**What you can do now**

- **See what would leave without you.** **Reports → Before you switch on** has a new panel, "If you switch on". It takes the answers your agent recorded against your old tickets and counts them under the rules you have now: what would go out by itself, what would wait for your yes, and what would get no reply. It sends nothing and saves nothing.
- **Find everything that waits on your Today.** When you use HappyToHelp with a Business, your agent can now put every held call on your Today, with the words you are asked about: a first reply, a help article, a conversation it wants to start, a ticket notice, and whatever your company's policy holds. Before, that worked only for replies the agent itself had marked.
- **Say yes to a reply that goes out later.** The approval page shows the words and the time. On the ticket, **Schedules** shows what waits and which agent scheduled it, and anybody on the team can cancel it there.
- **Sign in when mail is not set up yet.** The sign-in page now names the command that prints a one-time link for you.

**What an agent can now do**

- Give a reply a time with `send_at`, see what became of it, and take it back with `happytohelp.conversations.unschedule`. A reply scheduled now needs the same yes as one sent now. One about money, or marked `ask_owner`, always asks.
- Read what would go out by itself with `happytohelp.switch_on.dry_run`.
- Name a ticket by its visible number, its old number or one of its messages. The refusal then gives the right id.

**Mended**

- An answer a customer wrote below the quoted mail was refused and lost. It now comes in.
- The team is told about every ticket on which a person waits, also when the subject reads like a payment notice.
- When mail that names a ticket waits in **Suspended**, the ticket's team is told once, and reminders to that customer pause.
- A plain wish for no more mail is understood in nine languages.
- A reviewed import can be applied after new customers have written. It failed every time.
- A later import file no longer reads back everything brought in before it, which could fail in a workspace with thousands of conversations. A preview that failed can be run again, and a refused import says what is in the way and who can change it.
- The sender's name is kept when a mail gateway passes on "Name <address>" as JSON.

**Before you rely on it**

- **A scheduled reply leaves at its time without another tap.** When it is due, HappyToHelp asks again whether agents are stopped, whether the agent still has its access and your yes, whether your policy is the same, whether anybody has written on the ticket, who would receive it, and whether one of them has asked for no more mail. If anything has changed, nothing is sent and nothing tries again; the agent finds it under `not_sent`. A rule that lets small sums go is not used for scheduled replies: they ask.
- **Mail that was refused before is now a customer's message**, so your ordinary automatic answers apply to it. Mail whose own words cannot be told from the quoted ones waits in **Suspended**. A signature or footer below a quote can come in with the message.
- The panel counts under your policy for an ordinary support agent. A rule that names one agent can change its real numbers, and replies about small sums are counted as waiting.
- Your Business has to know these requests to show them on Today. The approval link works without it. A call held for somebody other than you, or under a newer kind of policy (`/2`), has only the link.
- All of this was tried on synthetic data and played providers.

**What the update changes for what is already there**

- Requests that wait keep waiting, and your yes sends them once. A lasting yes stays as it is, with its last day.
- If your agent may write to customers without a yes only through a rule for everything (`*`), it now asks you once, at its first message.

**No migration**, and no new grant.

**You can undo** to 0.4.121 on the same stores. It was tried on synthetic data. **First cancel replies that agents have scheduled**; read below why.

### Upgrading from 0.4.121

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. There is no migration: start 0.4.122 on the same stores.

Refresh tool discovery with `tools/list`. `happytohelp.conversations.reply` takes `send_at`, and there are two new tools: `happytohelp.conversations.unschedule`, which comes with the grant for replies, and `happytohelp.switch_on.dry_run`, which comes with the one for reading conversations. No grant needs renewing. An agent whose policy lets it write to customers only through a rule for everything (`*`) asks the owner once, at its first message; he says yes, or the policy names `external`. If an import stayed stuck when it was applied, apply it again.

### Returning to 0.4.121

**First cancel the replies that agents have scheduled and that still wait.** Let the agent list those tickets with `happytohelp.conversations.list` and `{"scheduled_reply":"waiting"}` and take each back with `happytohelp.conversations.unschedule`, or cancel them on each ticket under **Schedules**. 0.4.121 would send them at their time as if a teammate had scheduled them, also when agents have been stopped since, or the owner has taken his yes back.

Then pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.121 Worker and bindings over the same stores. **Let no agent write before it has read `tools/list` again:** 0.4.121 does not know `send_at` and sends such a reply at once. A waiting request for a reply at a set time is refused there when you approve it, and nothing is sent. Other requests keep waiting, and the owner's yes sends them once. A notice that mail waits in Suspended stays in the team's inbox without a label. A lasting yes keeps its last day. An answer written below a quoted mail is refused again there. Never replay jobs, approvals or provider requests.

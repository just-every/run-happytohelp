# HappyToHelp 0.4.124

A company can come from Zendesk, Intercom or Freshdesk with its own agent, work beside the old service for as long as it needs, and go back if it changes its mind. An answer your mail provider refuses for now goes out by itself later, and you hear of every answer that did not leave. A company that wants to be asked first now sends nothing by itself.

**What you can do now**

- **Come from Intercom or Freshdesk too.** Your Business agent can bring in their files as it already could with Zendesk and Help Scout. Later files add only what is new on each ticket, mail nobody, and leave alone what your team changed here. [How to move](docs/moving-in.md#move-while-your-old-service-still-runs) says what to do in which order while both services run.
- **Go back.** Your agent takes out every conversation with its private notes, files and true dates. For Zendesk two commands copy them into your account, show first what they would do, and mail no customer. For another service the steps are written out, and the copying is by hand. If you move here again later, copies of your own conversations are recognised in a Zendesk file and do not come in twice. [The way back](docs/moving-in.md#move-back-to-your-old-service).
- **Let an answer wait for the mail provider.** When your provider refuses an answer for now, HappyToHelp tries again for up to 23 hours, sends it once, and keeps answers in the order they were written. It tries again only where the provider shows that nothing was sent, or can recognise the same mail. The ticket says what became of it.
- **Hear about it.** Owners and admins are told of every answer that did not leave. Held mail, which has no ticket yet, is announced by email, and once more two days before it is deleted.
- **Be asked first, and mean it.** When you choose to be asked before customers are written to, the AI page and Notifications show every message that still goes out by itself, such as the away message, "Request received", "Request solved" and the rating request. Turn them all off in one step, or keep some on purpose. A new installation connected to a Business starts with all of them off and its assistant in draft, so its first customer gets nothing you did not turn on. [Messages that go out by themselves](docs/SETUP-WORKFLOW.md#messages-that-go-out-by-themselves).
- **Answer from your own mailbox, even late.** When a customer writes again before HappyToHelp has read the answer you sent from Gmail, Microsoft 365 or another mail program, your answer stands where it belongs in time. The later question goes on waiting, and nobody is mailed.
- **Keep every question in view.** A ticket with a second question that nobody answered says so before it is solved.
- **Promise only what you mean.** The chat names no answer time until you enter one.

**What an agent can now do**

- Take conversations out with `happytohelp.conversations.export`, and ask what customers still wrote since a time you give.
- Read, for each record a file could not bring in, what helps.
- Ask which tickets changed since it last looked, and find one person by address.
- See every message that goes to customers by itself, on or off, and turn off the ones the owner names with `happytohelp.automatic_messages.off`. Turning one on stays with people, but for the away message.
- Log a call from somebody without an email address.
- See when mail is held back, when replies stop leaving, and when an approved answer still waits.

**Changed for programs that use the API**

- **Solving a ticket with a waiting question now returns 400 `unanswered_questions`.** Answer the question first, or send `leave_unanswered: true` with the same call. The agent tool that solves a ticket refuses in the same case, as `invalid_arguments`, and takes the same field.

**Mended**

- When a customer wrote for the first time while their company's file waited for approval, the import failed with an internal error every time. It now says what happened and how to go on, and their message stays safe in its own ticket.
- A move could no longer be undone once the workspace was renamed, a setting changed, a help article published or a new mail had come. Now only a change to what the file brought in stands in the way. That holds for files moved in before this update too.
- A mail that reached the old service and HappyToHelp comes in once.
- Mail with words only in its subject becomes a ticket. Mail that says nothing at all is held and named, not refused. The same mail delivered again is answered as already received.
- A ticket comes in whole when one of its messages has no text.
- An imported message that repeats a help article keeps its own words.
- Owners are mailed after an hour when no agent has opened a customer's message.
- "Request received" no longer goes out for a request that is already answered.

**Before you rely on it**

- **No real provider and no real account was used.** The moves, the way back and the mail trouble were tried on invented companies and played services.
- **A person whose address is only typed in your chat is not joined to the same address in a file.** That person and their tickets are refused by name. Once a mail from them has passed its sender check, a later Zendesk file brings them in. From Intercom, Freshdesk or Help Scout such a person stays out: read the old ticket there and carry over what matters.
- A mail that arrives after a file was reviewed, and that the file holds too, can stand in the ticket twice.
- An answer from a second address of the same customer opens a second ticket.
- Of an old message that was rewritten in the old service, the words held here stay, and the review names it.
- A waiting answer cannot be stopped by hand.
- A workflow you published goes on sending its emails when you choose to be asked first. The list names them; you change them in the workflow.
- With SendGrid, Mailgun or your own mail server, an error that may hide a sent mail is not tried again. The ticket shows it as unknown.

**What the update changes for what is already there**

Nothing is sent to a customer by the update. Tickets, imports, waiting requests and scheduled replies stay as they are.

**One case changes settings.** If your company already asks before messages to customers when you update, HappyToHelp turns off the away message, "Request received", "Request solved", the rating request in chat and the survey within a minute, once. **Notifications** says which ones and why. What the owner had turned on with its switch stays on, and what you turn on again stays on. Every other workspace keeps its settings.

Answers that ended as failed or unknown before the update stay so. If mail is held already, the owner may get one mail that names it.

**No migration.**

**You can undo** to 0.4.123 on the same stores. It was tried on synthetic data, back and forward again. **First look which answers still wait for the mail provider**; read below why.

### Upgrading from 0.4.123

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. There is no migration: start 0.4.124 on the same stores.

Refresh tool discovery with `tools/list`: there are three new tools, `happytohelp.conversations.export`, `happytohelp.conversations.export_file` and `happytohelp.automatic_messages.off`, and the import tools take `freshdesk` and `intercom` files. **A program that solves tickets must handle 400 `unanswered_questions`**: answer the waiting question, or send `leave_unanswered: true` when it is meant to stay open. Enter the time in which your team answers under **Settings → Chat widget** if the chat should name one: it no longer says 24 hours by itself. If the company already asks before messages to customers, look at **Notifications** a minute after the update and turn on again what should go out by itself.

### Returning to 0.4.123

**First see whether an answer still waits for the mail provider.** The tickets say so, and `happytohelp.conversations.export` counts them as `waiting_mail`. Wait until none is left if you can. 0.4.123 does not know this wait. It does not send such an answer and shows it as unknown, so do not write the same again from there unless the customer must have it at once. When you come back to 0.4.124 within 23 hours of the first try, HappyToHelp sends it, once. After that it ends as not sent and you are told.

Then pause and drain, and back up D1. No statement is needed: restore the recorded 0.4.123 Worker and bindings over the same stores.

- Everything that was imported stays, and so do conversations and answers. 0.4.123 cannot read the status of a Freshdesk or Intercom file that was reviewed here, nor take it back. Do that before you go, or after you return.
- Conversations that are to go back to Zendesk must be taken out before you return to 0.4.123: it has no export for agents.
- A notice about an answer that did not leave has no text there. Read these notices first.
- Messages that go out by themselves stay on or off as they are. If a notice hold is in force, 0.4.123 applies it to the two emails only: turn off the away message and the rating request before you go if they must stay quiet.
- Held mail stays held, but is no longer announced. The chat says "Responds within 24 hours" again where you entered no time, and solving with a waiting question is no longer refused.

Never replay jobs, approvals or provider requests.

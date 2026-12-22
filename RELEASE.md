# HappyToHelp 0.4.114

Your support agent can now carry a week on its own: answer requests another tool handed over, stay on the right customer, tag and report the week, and not be woken by out-of-office mail.

**What an agent can now do**

- **Answer a handed-over request.** A ticket another tool opened through `POST /api/v1/conversations`, such as a contact form, is answered by email, and the customer's answer returns to the same ticket. If that is not possible, nothing is saved and the agent is told why.
- **Answer after a ticket closed.** `follow_up: true` on `happytohelp.conversations.reply` opens the linked follow-up ticket and sends the reply there, once. It passes the same policy and approval as any reply, and the approval says that it opens a follow-up.
- **See whether an address is proven.** `happytohelp.conversations.read` and `happytohelp.context.read` say whether the customer's address was proven by signing in or by authenticated mail, or was only typed or recorded.
- **Tag tickets.** `happytohelp.conversations.update` takes `add_tags` and `remove_tags`, by name.
- **Report the week in one call.** `happytohelp.reports.read` adds how many people wrote, the topics by tag, and which tickets are still open.
- **Find and set aside automatic mail.** `happytohelp.conversations.list` takes `automatic_mail`. `happytohelp.conversations.no_reply_needed` says that nobody waits on one email, and can be taken back.
- **Read the team's private notes**, if the owner allows it, with `happytohelp.notes.read`.

**Grants.** Two scopes are new, and no existing grant includes them:

- `happytohelp.conversations.no_reply_needed`: renew the grant to include it.
- `happytohelp.notes.read`: nobody gets it until the owner grants it. The notes are for teammates, never for customers.

The other tools above keep their scopes, so their grants need no renewal. The address proof appears only when the grant also includes `happytohelp.people.read`.

**What changes for incoming mail**

- **Automatic mail stays quiet.** An out-of-office answer that carries a standard mark stays on its ticket. It no longer reopens a solved ticket, opens a second one or counts as somebody waiting. This holds on handed-over requests too, where it does not confirm the typed address.
- **A failed delivery shows where it belongs.** A standard delivery report joins the ticket as "Not delivered to" the address, with the reason, and marks that answer as bounced.
- **Newsletters and other list mail now wait for an answer.** They can come from a person, so they reopen a ticket and wait until somebody answers, solves or marks them. The exception is a mailing that carries both `Precedence: bulk` and one-click unsubscribe (`List-Unsubscribe-Post`): mailing programs send that and people do not, so it waits for nobody. `List-Unsubscribe`, `List-Id` or a bulk mark alone does not tell the two apart.
- **An absence notice without a mark still waits** like a customer's mail. An agent can mark it. Mail from a `no-reply` address waits too.

**What changes with your Business**

- A first reply or first article can be answered from the Business for the full 30 days, also after the agent's grant ends and after Stop and Resume. A request already open there keeps its deadline.
- Customer turns are now counted when the app uses the customer mailbox key from `mail.mailbox`. A Stop ends that key: turns are not counted until you Resume, call `mail.mailbox` again and deploy the new key. `happytohelp.integrations.read` says so.

**What to know**

- **A proven address still shows as verified on a form ticket.** If a customer proved an address before, it shows as verified on a request that names it, although the form does not prove who sent the request. The detail says so; the approval page does not. Check before you share account details.
- **A new email never joins a handed-over request.** It opens its own ticket. Only an answer to that ticket's mail joins it.
- An agent still cannot answer a ticket from HappyToHelp's own request form or customer portal.
- A closed ticket gets one follow-up this way. If the customer's address was proven only by answering on the closed ticket, the follow-up is refused.
- An email marked as needing no reply no longer counts as the customer's own words. An address that only that email confirmed is unverified again until the mark is taken back. Mark only a machine's mail, and solve the ticket when a person wrote.
- A ticket that holds automatic mail gets no automatic customer notices. Mail with a weaker mark, such as list mail, gets no AI reply.
- Mail already stored keeps its earlier classification, and counts already sent stay sent.
- Delivery reports that do not return HappyToHelp's own mail stay in Suspended.
- Under policy catalogue 2, `happytohelp.conversations.update` changes only the priority, so tags need catalogue 1.
- Lists in `/api/v1` now refuse a filter they do not have with 400 and name the ones they do. Check any script that sent a misspelled filter.

**There is no migration.** To undo, return to 0.4.113 on the same stores.

### Upgrading from 0.4.113

There is no migration. Pause and drain writers, agents, schedules, consumers and delivery. Record the serving Worker and bindings and back up D1, R2 and Durable Objects together. Start 0.4.114 on the same stores.

Refresh tool discovery with `tools/list`. Renew the agent's grant to include `happytohelp.conversations.no_reply_needed`. Add `happytohelp.notes.read` only if the owner wants the agent to read private notes. The changed inputs and outputs of `happytohelp.conversations.list`, `happytohelp.conversations.read`, `happytohelp.conversations.reply`, `happytohelp.conversations.update`, `happytohelp.context.read` and `happytohelp.reports.read` keep their scopes. Follow [Mail nobody waits on](docs/AGENT-DOOR.md#mail-nobody-waits-on) for the reply queue.

If this app uses the customer mailbox key from `mail.mailbox`, read `business_reporting` in `happytohelp.integrations.read` after the start. It should say `on`. After a Stop and Resume, call `mail.mailbox` again and deploy the key it gives.

### Returning to 0.4.113

Pause and drain again. Restore the recorded 0.4.113 Worker and bindings over the same stores and refresh tool discovery. There is no migration to keep or reverse. Tags, follow-up tickets, private notes, delivery reports and marked emails stay as ordinary data. 0.4.113 treats a marked email as automatic mail, and has no tool to take the mark back. Its older rules apply to new mail: automatic answers reopen solved tickets again, and list mail does not wait. Requests for a first yes stay open on `/agents`, but the Business can read them only while the agent's grant and policy lease last. Under the customer mailbox key, counting is off again and counts not yet sent are dropped. Never replay jobs, approvals or provider requests.

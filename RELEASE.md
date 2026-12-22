# HappyToHelp 0.4.117

Your support agent is now told what the owner's yes covers and whether customer mail arrives at all, never sends the same reply twice, can see what your other tools said about a customer, and can carry "never write to me again" between your tools.

**What an agent can now do**

- **Know where it stands.** A reply that waits for approval says what this yes covers, what it does not, that it is sent by itself once approved, and how to allow ordinary replies. The start and an empty queue say whether customer mail reaches HappyToHelp, when the last message came, what is missing and who can fix it.
- **Correct a wrong call.** A refused argument is named, with what is accepted and an example where the form is not obvious. The value you gave is never repeated.
- **Know who waits.** Poll `happytohelp.conversations.list` with `needs_reply: true` for people waiting for an answer. On a large queue this read now costs much less.
- **Not send twice.** Sending the same words again before the customer writes returns the reply already sent.
- **See what other tools know.** `happytohelp.facts.record` keeps payments, parcels, invoices, bookings and promises beside the customer. `happytohelp.facts.list` shows what is new and not yet told, and a reply or first message marks what it tells with `tells`. Recording sends nothing.
- **Carry a wish not to be written to.** `happytohelp.opt_outs.changes` reads every mark set or taken back since last time. `happytohelp.opt_outs.bring` brings in wishes that people told another tool.

**What changes for owners who get mail today**

- **Unread customer messages** still reach you while an agent is answering. They now leave out messages the agent has already answered, and where an agent has answered customers in the last seven days a message waits an hour first. You are still mailed about one the agent has not answered within that hour, also while it is working on it. An agent’s first answer, or its first after a quiet week, gets no such hour.
- While a reply waits for your approval, the unread mail for that customer is held back. It goes out when you decline it, when it expires, or at the latest when the customer has waited a day. Nothing else mails you that an approval waits, so decide them where your agent links to them.
- Receipts, payment notices and mail from no-reply senders get no automatic answer.
- A message that plainly asks for no more mail, such as "stop emailing me", gets no automatic receipt, solved notice or AI answer. It still waits for you. It is read in English only, and marking the person is what makes the wish hold.
- While **Email customers and your team about conversations** is off, the chat no longer tells visitors you will email them.
- The chat on your help-centre pages now follows **Require email**. If you switched it off, those pages stop asking, and such a visitor reads your answer in the chat.
- The default "request received" mail promises a reply time only if you filled in **Expected reply time**. Text you saved yourself stays as it is.

**Waiting requests and a new policy**

- A request that waits for the owner now lives through a new policy that still allows it. A policy that blocks the act, asks somebody else, or sets a limit or review ends it, and its page says why.
- A yes counts only for what its page showed. If a new policy changes what a yes would do, nothing is used up and the page shows the new effect.

**What an agent may no longer do**

- Reply to a person who asked not to be written to, on a ticket where they wait for no answer and have written nothing since they asked. It can still answer what they write, and a teammate can write as before.

**Grants.** Four scopes are new: `happytohelp.facts.record`, `happytohelp.facts.list`, `happytohelp.facts.update` and `happytohelp.opt_outs.bring`. Agents you already have gain none until the owner gives them. Reading changed wishes uses the existing `happytohelp.people.read`. Recording, listing and changing facts also needs the sponsor's permission to manage contacts.

**What to know**

- A fact is what another tool said at a given time. It is not proof. Its age is shown, and nothing refreshes it by itself.
- A fact reaches a customer only by their proven address or by naming them. Others wait on the **Contacts** page, where someone says whose they are or removes them.
- A receipt is recognised by its sender name or subject, so an unusual one can still get an automatic answer.
- Past changes to wishes last as long as the security log. After that a first read still lists marks that stand, but not old take-backs.
- An unsubscribe from a newsletter is kept apart and holds nothing back here.
- A list that names a person erased here is refused whole, with the places to remove.

**There is no migration.**

**Before you undo:** 0.4.116 does not know facts or wishes brought from another tool. Follow the steps below first, or its people list stops working and erasing a person can leave facts about them behind.

### Upgrading from 0.4.116

There is no migration. Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, back up D1, R2 and Durable Objects together, then start 0.4.117 on the same stores.

Refresh tool discovery with `tools/list`. To let an agent use facts or bring in wishes, the owner renews its grant with `happytohelp.facts.record`, `happytohelp.facts.list`, `happytohelp.facts.update` or `happytohelp.opt_outs.bring`. Without that, those tools stay closed. Follow [Keep what other tools say](docs/AGENT-DOOR.md#keep-what-other-tools-say-about-a-customer) and [Keep that wish the same](docs/AGENT-DOOR.md#keep-that-wish-the-same-in-every-tool).

### Returning to 0.4.116

Pause and drain again. Before you start 0.4.116, run these two statements on the D1 database, after the backup:

1. `DELETE FROM context_tracked_events WHERE type='CUSTOMER_FACT' AND subject_id LIKE 'address:%';` Facts stored under an address are not removed by the older erasure. The tool that recorded them can record them again after you upgrade.
2. `UPDATE contacts SET metadata_json=json_set(metadata_json,'$.do_not_write.message_id','brought','$.do_not_write.conversation_id','brought') WHERE json_extract(metadata_json,'$.do_not_write.opt_out') IS NOT NULL;` Without this, 0.4.116 refuses `happytohelp.people.read`, and `happytohelp.conversations.read` for a marked person's ticket, with `output_invalid`. With it the marks stay in force. Its pages can link such a mark to a ticket that does not exist.

Restore the recorded 0.4.116 Worker and bindings over the same stores and refresh tool discovery. The new tools are gone until you upgrade again. 0.4.116 can remove the list of other tools' wishes from a contact when your site sends new signed details for that customer, so compare `happytohelp.opt_outs.changes` after you upgrade again. Requests carried through a new policy end at the next look in 0.4.116, and the agent then asks again. 0.4.116 answers automatically a message that asks for no more mail, unless the person is marked, and its help-centre pages ask every visitor for an email. A notification saved without a reply time keeps working. To save it again in 0.4.116, fill in **Expected reply time**, and give every `{{expected_reply}}` you wrote a fallback such as `{{expected_reply | We will get back to you.}}`. An older version also has the older unread mail: one for every customer message, answered or not. Never replay jobs, approvals or provider requests.

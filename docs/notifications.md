# Ticket notifications

Your workspace includes editable **request received** and **solved** email notices. Open **Settings → Workspace → Notifications** to change their text, expected reply time and channel or brand scope. The received notice includes the ticket reference. It promises no reply time until you fill in **Expected reply time**. In your own text, `{{expected_reply | We will get back to you.}}` becomes a sentence with that time when one is set, and `{{expected_reply_time}}` is the time alone. Text you saved yourself stays as it is. Use the same [placeholders as saved replies](macros-and-teamwork.md); a missing value is shown as a template failure in the outcomes list instead of being sent literally.

A new customer request receives at most one acknowledgement per ticket.
If your team, an agent or AI has already answered it, no acknowledgement is sent,
unless the email with that answer failed.
The first customer message determines its audience, even when a queue or
scheduled recovery processes it later. Message-triggered workflows use the
same publication evidence. Reassigning the requester cannot redirect these
notices. Check **Recent notification outcomes** for a stopped notice and any
accepted copies before following up. See [who receives a delayed answer](email.md#who-receives-a-delayed-answer).

Solving a ticket sends at most one solved notice, even if it is reopened and solved again. Notices go to the requester and to customer CC recipients whose address is proven: someone your team added as a recipient, a CC who has written to the ticket or to your support address themselves, or a signed-in widget customer. An address that only appears in an email's Cc line gets no notice until then. A visitor's own widget address can receive its notice; typing an address into a widget does not prove that address belongs to a customer CC.

Automatic notices use the proven identity address, or a valid preferred mailbox explicitly changed by your team. Saving an unrelated profile field or resubmitting the same address preserves its source. A preference change records the member or scoped API credential and time; invalid mailboxes are refused. An unusable operator preference sends no notice rather than falling back to another address. A Reply-To header or a different address typed into the widget cannot redirect a notice. Existing preferences with no recorded source remain available for operator replies; change the preferred mailbox in the customer profile to use a new address for automatic notices. A widget ticket keeps its own widget identity address even after the customer replies by email. Mail returned through the reply address issued to that exact mailbox proves it on the resulting ticket, including a new ticket after Closed.

Machine-generated mail, mail from no-reply and notification senders, receipts and payment notices, suspended or isolated mail, imported history and merge operations do not produce these notices. What a mail carries decides that, its headers and its sender, not what its subject says: a customer who writes "Invoice from your shop has the wrong name" gets the notices like anybody else. A ticket that came in by an import never sends the solved notice, even when it was still open and your team finishes it here: tell that customer yourself. Your team is still told about a ticket with such mail, by email, Slack, Teams or push, when a person's message is on it, as when a customer sends an absence notice after a question. A ticket on which only machines wrote stays silent. So does an imported ticket, until something happens on it here: a customer or your team writes on it in HappyToHelp, or mail that names it waits in Suspended. Redelivery does not send another copy. Public replies continue to use the ticket's customer recipients and their individual reply addresses.

Open your **Profile → Notification** tab to choose inbox and email delivery for assignment, customer updates, group tickets, tickets you follow and mentions. Your notification inbox links each notice to its ticket and lets you mark it read. Your existing unassigned-activity preference controls the unread digest for unassigned tickets. While an AI agent answers customers, that email comes only when no agent has opened a message within 1 hour, or when it has waited 8 hours without an answer, once for that wait. The email says which. If the agent's answer waits for approval, the email says so and links to it.

The unread digest, **Unread customer messages**, goes to a ticket's assignee, or for an unassigned ticket to every teammate with that preference on, which owners have by default. It goes out once per group of messages, about a minute after the ticket goes quiet. A message a connected agent has answered is left out, and so is machine mail. An answer whose email failed counts as no answer.

Mail that waits in **Suspended** has no ticket, so the same email names it separately: about five minutes after it was held, and once more two days before it is deleted. It goes to the teammates with that preference on who may review suspended mail, at most once an hour. It leaves out machine mail, blocked senders and mail from your own address. A teammate who was already emailed that mail for a ticket waits in Suspended does not get this first email about that mail as well, only the one before it is deleted. Being told changes nothing about the mail: it stays held until somebody reviews it.

An agent counts as answering customers once it has replied to one, sent or waiting for approval. It must still have access, agents must not be stopped or paused, and it must have worked with tickets here in the last seven days. A ticket it looks after mails once for each wait, in one of two cases:

- **No agent has opened the ticket within 1 hour** of the customer's message. The email says that no AI agent has opened the conversation since the customer last wrote. An agent that looks in once a day will often cause this email: answer the customer yourself, or leave it for the agent's next look.
- **An agent has opened it, but the customer has waited 8 hours without an answer.** The email says so.

Looking through the list of tickets is not opening one. If the agent's answer waits for approval, the mail is called **An answer waits for approval** and links to it. A ticket a person has taken over, or that was handed to a person, mails after a minute as before. When the agent's access ends, what was held back goes out.

Only current teammates with access to the ticket receive team notices. An unassigned group ticket alerts the current group; an assigned ticket alerts its assignee. Followers receive updates and mentioned teammates receive their mention. Your own action does not notify you. Removing a member or disabling a delivery preference stops future deliveries.

Delivery outcomes are retained. A provider's acceptance is not proof that the person read the message. An uncertain provider result is never replayed automatically. Local `rer dev` suppresses external mail; the same settings and inbox remain available.

An export includes these settings and outcomes. Restoring it disables saved automatic trigger templates, cancels queued notices and revokes partner reply access. Review the settings before enabling notifications in the restored installation. Editable macro drafts and private history remain available.

Web push, mobile push and personal Slack or Teams delivery are separate channel work and are not included in this round.

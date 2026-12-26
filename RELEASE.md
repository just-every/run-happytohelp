# HappyToHelp 0.4.142

Your agent can now send a file with a mail, such as a bill as a PDF. Many mails that wait stand on one page and go with one press. You can let mails to one address, such as a supplier, go by themselves. And when nobody knows whether a mail was sent, your agent says so and does not send it twice.

**What is new**

- **A file goes with a mail.** Your agent hands over a PDF, PNG, JPEG, TXT or CSV of up to 8 MB from your computer, for one person. What leaves is the same, byte for byte. When the mail waits for you, you open that very file on the page of the request, on your phone too. A changed file is a new one.
- **You decide whether files wait for you.** **If you already have rules, or have ever given a lasting yes, every mail with a file waits for your yes,** also after you edit a rule. Under **Agents → Agent policy → Files in agent emails** you can choose **Include files in my mail rules**. Then a file goes wherever your rules let the mail go, and counts as sensitive information there. **If you set up your first rules on this version, files are included from the start.** **Ask me about every file** takes it back with one press. HappyToHelp cannot read what is in a file.
- **Thirty bills, one press.** When several mails wait, **Agents** has a link to one page with all of them, up to 40: who gets each, its whole text with the lines that name a sum in bold, and its file. You tick those that may go and press once. Only what you ticked leaves. If something about a mail changed meanwhile, it stays and says so.
- **Mails to one address, without asking.** You may say yes to one address alone, for 30 or 90 days or a year. From then on replies and new mails that only this address gets go out by themselves. Everybody else still asks you. So does a mail that somebody else gets too, one about giving or changing money, and one with a sum you have not published. Files follow your choice above. The page **Agents** lists each address with how many mails went out, and takes it back. Your Business can neither give such a yes nor widen it.
- **Your agent starts only when a customer waits,** in a Zendesk or Freshdesk that you keep. `node scripts/desk-watch/main.mjs on` sets your computer's own timer, on a Mac or Linux, for Claude Code or Codex. It asks HappyToHelp every five minutes and starts your agent once for each new message. A look that finds nobody does not start your agent; each start uses some of your plan. `status` says what it did, `off` takes it all away.
- **A private note says who wrote it.** Its first line names the agent, because your desk shows the note under the name of whoever connected.
- **No second mail when the first is unclear.** Sometimes the mail provider takes a mail and its answer is lost. Your agent then reads that the mail may have been sent, and that it should tell you. The same words, a reply to several people, a reply with a file and a first message are not sent again, also when the agent calls anew. The same first message goes to one person once in 20 hours.
- **After your yes, your agent reads what became of the mail.** When the provider refused every copy, it used to read that the reply was sent. Now it reads that it was not. When nobody knows, it reads that too. Nothing is sent again by itself.
- **Invitations and sign-in links.** An invitation whose mail may have been sent now says so, where the page showed "Request failed". A sign-in link for the customer portal, the help centre or a new sign-in address keeps working when only the provider's answer was lost.
- **Stop and Pause in your Business leave its rules as they are.** When they came without the rules, HappyToHelp forgot the rules, and the built-in AI could go on answering. Now both rest, and the rules still hold when you start them again.
- **Your help desk** speaks of private notes only, while no agent of yours may answer a customer there.

**What stays**

- A yes to all ordinary replies, or to one kind of answer, works as before. Nothing you allowed before grows.
- A mail with a file cannot be scheduled for later, and an answer in a Zendesk or Freshdesk that you keep takes no file.
- A mail with a file that waits is answered on HappyToHelp's own page, where the file opens. Your Business shows that it waits.
- After your yes, the page of the request can still say "Approved and done" when the mail was refused or its end is unknown. Go by the ticket, which says how the mail stands, or ask your agent.

The guide says more: [Send a file with a mail](https://github.com/just-every/run-happytohelp/blob/v0.4.142/docs/AGENT-DOOR.md#send-a-file-with-a-mail), [Answer several mails on one page](https://github.com/just-every/run-happytohelp/blob/v0.4.142/docs/AGENT-DOOR.md#answer-several-mails-on-one-page), [A yes to one address](https://github.com/just-every/run-happytohelp/blob/v0.4.142/docs/AGENT-DOOR.md#a-yes-to-one-address).

**Before you rely on it**

- All of this was tried with invented people and a mail provider that only keeps what it gets, never with a real one. Send yourself a first mail with a file.
- HappyToHelp checks that a file is what its name says. It does not look for viruses and does not compare the bill with the mail: open it. When files follow your rules, a file can leave that nobody opened.
- First messages leave at 10 a minute, so thirty bills take about three minutes after your press.
- The timer was fired on a Mac, and tried on Linux only with a stand-in. It has not yet started Claude Code with HappyToHelp's tools. No service account and no real Freshdesk was tried.

**Coming from an older version**

You can go straight to 0.4.142. There is one migration. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.142/CHANGELOG.md).

### Upgrading from 0.4.141

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Apply `387_agent_files.sql` once, after 386, then start 0.4.142 on the same stores. It makes one empty table with its index and two triggers, changes no row and needs no backfill. There is no new setting on the Worker, and automatic messages stay as they are. Never let both versions serve at the same time.

**From 0.4.141, 0.4.140, 0.4.139, 0.4.138, 0.4.137, 0.4.136, 0.4.135 or 0.4.134** that is the only migration. **Straight from an older version:** the migrations of the versions between are needed too, once and in their order, before it. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.142/CHANGELOG.md) name them, and the other steps there hold too.

Refresh tool discovery with `tools/list`. There is one new tool, `happytohelp.files.add`, and it needs no new permission: who may reply may hand over a file. `happytohelp.conversations.reply` and `happytohelp.conversations.start` take `file_ids` and `ask_for_address`. `happytohelp.integrations.read` lists the addresses the owner allowed under `replies.addresses`. Ask for an address only when the owner says that mails there may go without them. `replies.files` says whether every mail with a file waits (`ask_owner`) or follows the rules (`policy`). `happytohelp.conversations.start` takes `ask_owner` too. The descriptions of the tools for the kept desk changed as well.

- **Private notes that are already in the desk** stay as they are, and HappyToHelp still knows them as its own. If you put a first line with the agent's name into your own copy, drop that change: this is now the default.
- **Files keep waiting for the owner** where rules or a lasting yes were in place before the update, also after a renewal or an edit. The update opens nothing. To change it, the owner opens **Agents → Agent policy → Files in agent emails**.
- **`reply_unconfirmed` and `may_have_it`** mean that a mail may have been sent. Do not send it again under a new key. Tell the owner, who can look for it at the mail provider. In `asked_owner`, `yes_not_sent` now also stands for a reply whose every mail was refused, and `yes_unknown` for one that nobody can vouch for.
- **If you use the timer,** run `node scripts/desk-watch/main.mjs on` again after each update, so that it uses the new program.

**If you changed your own copy in other places,** for example in `src/modules/outside-desk`: copy those changes first, take our files of 0.4.142, and put your changes back afterwards.

### Returning to 0.4.141

**You can undo**, to 0.4.141 on the same stores. The update itself sends nothing to a customer.
First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Answer the mails with a file that wait, and those that ask for a yes to one address, or let your agent take them back. If you use the timer, run `node scripts/desk-watch/main.mjs off`. Never let both versions serve at the same time.

Pause and drain again, and back up D1 and R2. Then restore the recorded 0.4.141 Worker and bindings over the same stores and refresh tool discovery. No statement is needed. Keep migration 387 and its ledger entry, and never apply it again: when you return to 0.4.142, only the Worker changes.

- **A mail with a file that still waits** sends nothing on 0.4.141, also after a yes, and no file can be sent there. Your choice about files is kept and counts again on 0.4.142. Files that were sent stay with their tickets, and erasing a person still deletes that person's files.
- **Files that never left** are not cleaned up on 0.4.141. To delete them there, run `DELETE FROM agent_files;` on D1 once. HappyToHelp then deletes their bytes itself within a few minutes. Otherwise they go when you return to 0.4.142.
- **A yes to one address** does not count on 0.4.141: such mails ask again. Under **Agents** it stands with its technical name. It counts again on 0.4.142 until its last day, so take it back first if you do not want that.
- **An unclear mail can go twice** on 0.4.141, when the agent calls again with a new key. Look at the mail provider first.
- **Stop or Pause in your Business** can make HappyToHelp forget the rules of your Business again. After you go on there, look under **Agents & rules** whether they are in force.

**Back to a version older than 0.4.141, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.142/CHANGELOG.md) too, with the Worker you recorded. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

# HappyToHelp 0.4.144

When only some copies of your agent's reply were accepted, HappyToHelp now refuses to send the same words to the same people again. Until now somebody who already had the reply could get it a second time.

**What is new**

- **No second copy after a partly accepted reply.** A reply goes to the customer and to everybody in copy, each with a mail of their own. When the mail provider took one and refused another, or one bounced later, your agent could send the same words again under a new key. Then the person who had the first one got it twice. Now that is refused, whichever of the two was accepted.
- **It holds for later and for waiting replies too.** The same words are refused with `send_at`. When a second request with them already waited for you, your yes to it sends nothing.
- **Your agent reads what to do.** It gets `reply_unconfirmed`: nothing was sent again, and it should ask you to check each copy with the mail provider. The mail status on the ticket says the same, and how many copies were accepted. Until now it said only that the send failed.

**What stays**

- No new tool, permission, setting or migration.
- When every copy failed or bounced, the reply can be sent again as before.
- When the customer or somebody in copy writes again, the same words are a new answer and are sent.
- The same call with the same key still returns its first result and sends nothing.

**Before you rely on it**

- **Do not try to get around the refusal.** Your agent should not try again, change who is on the ticket or ask you for another yes. HappyToHelp looks only for the same words to the same people. With a changed text, a changed address, somebody added or removed, or a file added, left out or changed, it can count as a new reply and reach somebody twice. In our test we took the person in copy off the ticket and sent the same words again: the customer got them twice.
- **Check person by person.** Compare the delivery record in HappyToHelp with your mail provider for each person. "Accepted" means that the provider took the copy, not that it arrived or that anybody read it.
- **There is no way yet to send only the copy that is missing,** and no button to say that you have checked.
- **The refusal stays** until the customer or somebody in copy writes, or you decide on another answer yourself.
- **A request that waited can now read `no_answer`** on the ticket when its words went out in a partly accepted reply. Do not ask for it again.
- **If you wrote your own agent or script:** a call with a new key and an old revision got `revision_conflict` after a partly accepted reply, and now gets `reply_unconfirmed`. After `revision_conflict` one reads the ticket and tries again. After `reply_unconfirmed` one stops.
- All of this was tried with invented people and an invented mail provider, never with a real one.

This replaces the line in the notes of 0.4.143 which said that HappyToHelp may not refuse the same words when only some copies failed.

**Coming from an older version**

You can go straight to 0.4.144. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.144/CHANGELOG.md). The guide says more about [a held call and a refusal](https://github.com/just-every/run-happytohelp/blob/v0.4.144/docs/AGENT-DOOR.md#what-a-held-call-and-a-refusal-say).

### Upgrading from 0.4.143

**From 0.4.143 there is no migration.** There is no new setting on the Worker, no new tool and no changed permission.

1. **Settle what is open first, while 0.4.143 still runs.** Open each interrupted request under **Agents** and note whether it was done. Answer the requests that wait for a yes, or let your agent take them back. **Before each yes, look at the ticket:** if the same words are there already and only some copies were accepted, decline the request. On 0.4.143 a yes sends them to everybody again. Let scheduled and queued mail leave, or cancel what is scheduled. Do this before you pause: a scheduled reply is cancelled when its time comes during a pause.
2. **Check every copy.** For each person on a ticket whose mail failed in part or is unclear, compare the delivery record in HappyToHelp with the mail provider. Never send, approve or replay anything again to find out. What nobody can clear up stays noted as unclear.
3. **If you use the timer,** choose **Pause agents** on `/agents`. Then run `node scripts/desk-watch/main.mjs look` until it says that agents are paused. While it says "Another look is still running", your agent is still at work. Do not run `off`: the timer would forget which messages it already started your agent for.
4. **Pause and drain** writers, agents, schedules, consumers and delivery. Record the serving Worker and its bindings, and back up D1, R2 and Durable Objects together.
5. **Start 0.4.144 on the same stores.** Never let both versions serve at the same time. Keep every migration and its ledger entry.
6. **Refresh tool discovery** with `tools/list`, and look under **Agents & rules** whether your rules and grants are as before. Then resume.
7. **Run `on` again from the new folder,** right after you resume and with the same options as before. It ends with an error while agents are paused. It keeps what the timer remembers.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. From 0.4.134 to 0.4.141 that is `387_agent_files.sql` alone. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.144/CHANGELOG.md) name them, and the other steps there hold too.

**If you changed your own copy,** for example in `src/edition/agent-door`: copy those changes first, take our files of 0.4.144, and put your changes back afterwards.

### Returning to 0.4.143

**You can undo**, to 0.4.143 on the same stores. No statement is needed, and no migration is undone. The update and the way back send nothing to a customer by themselves.

**The risk of a second copy comes back.** Before you go back, while 0.4.144 still runs:

- **Take back or decline each waiting request whose words are in the ticket already.** On 0.4.144 it reads `no_answer`, and a yes sends nothing. On 0.4.143 it waits again, and a yes sends the words to everybody again. What you took back or declined stays closed on both.
- **Tell your agent and your team** not to send a partly accepted reply again. 0.4.143 does not refuse it, and its mail status says only that the send failed.

Then take the same steps in the same order: settle, check every copy, pause agents and wait for the timer, pause and drain, and back up D1, R2 and Durable Objects together. Restore the recorded 0.4.143 Worker and its bindings, keep the migration ledger as it is, refresh tool discovery, check your rules and resume. Run `on` from the folder of 0.4.143 with the same options, not `off`.

- **A copy that still waits for the mail provider** is kept and leaves by itself on 0.4.143, once. Do not send it again.
- **A request that 0.4.144 refused after your yes** stays refused.

**Back to a version older than 0.4.143, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.144/CHANGELOG.md) too, with the Worker you recorded. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

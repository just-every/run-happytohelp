# HappyToHelp 0.4.139

A plain agent's API key now connects your Freshdesk. No administrator is needed. And if your Business may only ask, an answer that waits for your own yes now goes out when you say it.

**What is new**

- **Take the key of a plain agent.** Until now connecting asked Freshdesk for the list of your agents, and Freshdesk gives that only to an administrator. So every other key was refused. Now HappyToHelp asks only whose key it is. It then sees the tickets that this person sees, and no others.
- **Answers go out in the name of whoever connected.** **Change the name** offers other people only with an administrator's key, and says why when it cannot.
- **One ticket stops nothing.** If a ticket goes to a group that the connected person is not in, it leaves the list and all others are still looked at. Before, HappyToHelp stopped looking altogether.
- **A refusal says what it means.** If the person's role may not reply in Freshdesk, nothing is sent, also after your yes, and your agent hears why.
- **Your own yes counts when your Business may only ask.** With that choice on, an answer that waits for your own yes, because it gives something or names a sum that you have not published, could not go out: HappyToHelp went on waiting after your yes, or refused it. Now one yes sends it once. Without that choice nothing was wrong and nothing changes. An answer that an older version already holds this way still cannot go out: ask your agent to write it again in slightly different words, and say yes to that.
- **Two smaller things.** The page now says whose name an answer has if one goes out, and that private notes come from whoever connected. The deploy steps say to give the Cloudflare token an end date and that you can delete it afterwards.

**What stays**

- The key can do everything that person can do in Freshdesk, also write to a customer. HappyToHelp does that only after the yes that the guide describes.
- An administrator's key does all it did. A desk that is connected stays connected, with the name you chose.
- **Moving** out of Freshdesk with all its history still needs an administrator's key. The script on the Move in page now stops and says so. Before, it went on without your agents' names.

[Which key to take in Freshdesk](https://github.com/just-every/run-happytohelp/blob/v0.4.139/docs/keep-your-desk.md#which-key-to-take-in-freshdesk) says what a plain agent's key can and cannot do.

**Before you rely on it**

- This was tried with an invented Freshdesk that refuses what Freshdesk's own reference says it refuses, never with a real one.
- The reference does not say which roles may delete a note. If yours may not, an older draft stays on the ticket, and the new one says that it takes its place.

**Coming from an older version**

You can go straight to 0.4.139. What else you get, and what else to know, stands under each version in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.139/CHANGELOG.md).

### Upgrading from 0.4.138

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them. Then start 0.4.139 on the same stores. **From 0.4.138 there is no migration.** There is no new setting on the Worker, and automatic messages stay as they are. Never let both versions serve at the same time.

**Straight from an older version:** the migrations of the versions between are needed, once and in their order. The steps under **Upgrading from** in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.139/CHANGELOG.md) name them, and the other steps there hold too.

Refresh tool discovery with `tools/list`. There is no new tool and no permission changed. `desk_refused` now says that the person who connected the desk may not see that ticket or may not do this. Do not try again: a person answers there, or the owner connects with another key.

**If you changed your own copy so that a plain agent's key connects,** for example `src/modules/outside-desk/freshdesk.ts`: keep a copy of your change, then take our files of 0.4.139 under `src/modules/outside-desk` as they are. They do the same, and more. Your connection stays, with its key, its name and the notes already left. Connect again only if the page asks for it.

**If your Business may only ask:** a reply that 0.4.138 held for the owner's own yes stays held and cannot be sent. The same words are refused with `already_asked` while it waits. Tell the owner, then write the reply again in slightly different words and ask once more. The old request ends by itself on its last day.

**To change from an administrator's key to a plain agent's:** choose **Disconnect** under **Settings → Your help desk**, then connect with the new key. Disconnecting deletes your rules, the counts and the drafts that HappyToHelp kept, so copy your rules first. In Freshdesk, reset the old key yourself.

### Returning to 0.4.138

**You can undo**, to 0.4.138 on the same stores. The update itself sends nothing to a customer.
First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Never let both versions serve at the same time.

Pause and drain again, and back up D1. Then restore the recorded 0.4.138 Worker and bindings over the same stores and refresh tool discovery. No statement is needed and no migration is undone.

- **A Freshdesk that you connected with a plain agent's key** stays connected, and 0.4.138 reads and writes there. **Change the name** and connecting again are refused there with such a key.
- **If a ticket went to a group that person is not in,** 0.4.138 can stop looking at your desk and say that Freshdesk refused the last look. Go forward to 0.4.139 again, or connect 0.4.138 with an administrator's key.
- **If your Business may only ask,** a yes to a reply that is held for the owner's own yes sends nothing on 0.4.138. Answer those before you go back.

**Back to a version older than 0.4.138, if you came straight from there:** follow **Returning to** under each version between in the [changelog](https://github.com/just-every/run-happytohelp/blob/v0.4.139/CHANGELOG.md) too, with the Worker you recorded. Where the Business may only ask, never go back past 0.4.131. Keep the migrations and their ledger entries.

Never replay jobs, approvals or provider requests.

# HappyToHelp 0.4.128

An answer you gave to one request no longer carries another one along that had come back to you. And when your agent asks you to connect the Zendesk you keep, its button can open the right page.

> **Read this before you answer several requests at once from your Business.** HappyToHelp 0.4.128 mends only its own half. The other half is Today in your Business. Until both halves are confirmed, as **Which Business goes with it** below says, do not use **Apply** on Today while a request is there that came back after an interrupted yes. 0.4.127 alone did not mend this.

**What you can do now**

- **Choose afresh for a request that came back.** When a yes was interrupted and nothing was done, the same request waits for you again. HappyToHelp now marks it for your Business. A Business that knows the mark selects nothing for you, also after you reload Today, and waits for your new choice. Changing only the request beside it sends only that one. Each time a request comes back it counts as new, also where it reads the same, and an answer to an earlier page or form does nothing.
- **Arrive at the desk you keep.** When your agent asks you on Today to connect Zendesk or Freshdesk, your Business can open **Your help desk** directly, signed in as you. Before, you arrived in an empty Inbox. You still allow the access in Zendesk yourself. Your Business must know this too. With an older one, go to **Settings → Your help desk**.
- **See first how many customers wait there.** The count now stands at the top of that page.

**What an agent can now do**

- Send the owner straight to the page of the kept desk: `"destination":"outside-desk"` in the `need`, where `session.report` of the Business lists that field. `happytohelp.outside_desk.list` says so when no desk is connected. [How to ask](docs/AGENT-DOOR.md#answer-in-the-desk-the-company-keeps).

**Mended**

- **`kept_waiting` goes to the linked Business's owner only.** In 0.4.127 a teammate from that Business who is an owner of the workspace could get the time too. It never held a ticket, a name or a word. `0`, or no such field, does not prove that nobody waits.

**Which Business goes with it**

When 0.4.128 was prepared, no Business version was confirmed yet. The mark was tried with a matching version offline, on synthetic data. To see which version serves you, open <https://app.runeditrun.com/api/version>. You need not sign in. `sha` is its source and `version` is the program that answered you. Compare **both** with the versions that Run Edit Run names as confirmed with HappyToHelp 0.4.128. If none is named, or either differs, the warning holds.

One matching answer does not show that all older work has ended: a page, a form or a program from before can still act. So wait until Run Edit Run also says that the change-over is complete.

Until then, and with 0.4.127 or any other mix of versions, also after you reload:

1. Do not use **Apply** on Today while a request that came back is in the list.
2. Discard every page and form you opened before.
3. Where a yes was interrupted, look first at what became of it: the ticket, the article, or the request under **Agents** in HappyToHelp. Never press again to find out.
4. Open each request that came back on its own under **Agents** in HappyToHelp, read why it waits again, and decide there.
5. If you already pressed **Apply**, look under **Agents** for a lasting yes you did not mean to give, and take it back.

**Before you rely on it**

- A Business that does not know the mark may show no answer on Today for such a request. It still waits under **Agents** in HappyToHelp.
- A yes that was given back without a recorded reason, for example because the policy could not be read, has no mark.
- An interrupted yes is looked at when somebody asks. There is no check on a timer.
- Keeping your help desk was never tried on a real Zendesk or Freshdesk, only on played ones.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan and needs R2 for its files. It is untried on the free one.

**What the update changes for what is already there**

Nothing is sent to a customer by the update. Tickets, settings, lasting yeses, waiting requests and scheduled replies stay as they are. A request that came back before the update has the mark at once. There is no migration and no new setting.

**You can undo** to 0.4.127 on the same stores. It was tried on synthetic data, back and forward again.

### Upgrading from 0.4.127

**First tell the owner:** 0.4.127 did not mend the choice that Today makes by itself for a request that came back, and 0.4.128 mends it only together with a matching Business. Check which one serves at <https://app.runeditrun.com/api/version>, without signing in: compare both `sha` and `version` with the versions Run Edit Run names as confirmed with 0.4.128. One matching answer does not show that older work has ended. Until both sides and the change-over are confirmed, also after a reload: no **Apply** on Today while a request that came back is in the list, discard old pages and forms, look at the actual result of an interrupted action without repeating it, look under **Agents** for a lasting yes nobody meant to give, and decide each such request alone under **Agents** in HappyToHelp.

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Then start 0.4.128 on the same stores. Never let both versions serve at the same time. There is no migration, no new setting and no new secret, and automatic messages stay as they are.

Refresh tool discovery with `tools/list`: there is no new tool, and an agent needs no new permission. Report to the owner what the update changed and that the warning above still holds. Do not report the choice on Today as mended because HappyToHelp was updated.

### Returning to 0.4.127

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Press nothing in a page or form you opened before. Never let both versions serve at the same time.

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.127 Worker and bindings over the same stores and refresh tool discovery. No migration was added, so there is none to keep or repeat.

- **The mark is gone there.** Today can select the earlier yes again for a request that came back, also after a reload, whichever Business you have. Decide each such request alone under **Agents** in HappyToHelp, and do not use **Apply** on Today while one is in the list.
- An offer read on 0.4.128 for a request that came back no longer counts on 0.4.127, and the other way round. Read it afresh. Other requests keep their offers.
- Opening HappyToHelp from the Business arrives in the Inbox again. An owner who came in at **Your help desk** stays signed in, but may have to open HappyToHelp from the Business once more before he can answer an agent's request.
- A teammate from the Business who is an owner of the workspace can get `kept_waiting` again.

Never replay jobs, approvals or provider requests.

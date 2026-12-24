# HappyToHelp 0.4.128

A yes of yours that did nothing is no longer taken for your answer when you decide something else. And when your agent asks you to connect the Zendesk you keep, its button can open the right page.

> **Read this before you answer several requests at once from your Business.** HappyToHelp 0.4.128 mends only its own half. The other half is Today in your Business. Until both halves are confirmed, as **Which Business goes with it** below says, do not use **Apply** on Today while a request is there to which you already said yes. Such a request can look like any other. 0.4.127 alone did not mend this.

**What you can do now**

- **Choose afresh for a request that came back.** Sometimes a yes does nothing and the same request waits for you again: HappyToHelp was interrupted, or it refused the yes because the company policy had changed or run out, something new was on the ticket, or too many decisions were being made. HappyToHelp now marks each of these for your Business. A Business that knows the mark selects nothing for you, also after you reload Today, and waits for your new choice. Changing only the request beside it sends only that one. Each time a request comes back it counts as new, also where it reads the same, and an answer to an earlier page or form does nothing.
- **Arrive at the desk you keep.** When your agent asks you on Today to connect Zendesk or Freshdesk, your Business can open **Your help desk** directly, signed in as you. Before, you arrived in an empty Inbox. You still allow the access in Zendesk yourself. Your Business must know this too. With an older one, go to **Settings → Your help desk**.
- **See first how many customers wait there.** The count now stands at the top of that page.

**What an agent can now do**

- Send the owner straight to the page of the kept desk: `"destination":"outside-desk"` in the `need`, where `session.report` of the Business lists that field. `happytohelp.outside_desk.list` says so when no desk is connected. [How to ask](docs/AGENT-DOOR.md#answer-in-the-desk-the-company-keeps).

**Mended**

- **A refused yes leaves a trace.** Until now, only an interrupted yes did. After any other, Today could select **Publish** or **Send** again without a word. Changing only the request beside it and pressing **Apply** then sent it, and could allow the later ones too. The page of such a request now says why it waits again. Over the API, a new yes then names `again_from` from `approval.returned`, also after `policy_unavailable` and `decision_busy`.
- **`kept_waiting` goes to the linked Business's owner only.** In 0.4.127 a teammate from that Business who is an owner of the workspace could get the time too. It never held a ticket, a name or a word. `0`, or no such field, does not prove that nobody waits.

**Which Business goes with it**

When 0.4.128 was prepared, no Business version was confirmed yet, and the change-over was still being tried. The mark was tried with a matching version offline, on synthetic data. To see which version serves you, open <https://app.runeditrun.com/api/version>. You need not sign in. `sha` is its source and `version` is the program that answered you. Compare **both** with the versions that Run Edit Run names as confirmed with HappyToHelp 0.4.128. If none is named, or either differs, the warning holds.

One matching answer does not show that all older work has ended: a page, a form or a program from before can still act. So wait until Run Edit Run also says that the change-over is complete.

Until then, and with 0.4.127 or any other mix of versions, also after you reload:

1. Do not use **Apply** on Today while a request that came back is in the list. If HappyToHelp says that your answer was not used, or Today says that you cannot answer right now, that request counts as one, even if nothing on Today says so.
2. Discard every page and form you opened before.
3. Where a yes was interrupted, look first at what became of it: the ticket, the article, or the request under **Agents** in HappyToHelp. Never press again to find out.
4. Open each such request on its own: choose **Agents** in HappyToHelp, then the request under **Waiting for approval**. Read its page and press **Approve** or **Decline** there.
5. If you already pressed **Apply**, look under **Agents** for a lasting yes you did not mean to give, and take it back.

**Before you rely on it**

- A Business that does not know the mark may show no answer on Today for such a request. It still waits under **Agents** in HappyToHelp.
- A yes that never reached HappyToHelp, or that it could not write down because its database did not answer, leaves no mark there. A yes that an older version refused before it began leaves none either, so **the first step after the update** below is to decide what waits, one by one.
- An interrupted yes is looked at when somebody asks. There is no check on a timer.
- Keeping your help desk was never tried on a real Zendesk or Freshdesk, only on played ones.
- HappyToHelp is made for Cloudflare's **Workers Paid** plan and needs R2 for its files. It is untried on the free one.

**What the update changes for what is already there**

Nothing is sent to a customer by the update. Tickets, settings, lasting yeses, waiting requests and scheduled replies stay as they are. A request that an older version had begun to carry out and gave back has the mark at once. One that it refused before that cannot be told from a request nobody answered. There is no migration and no new setting.

**You can undo** to 0.4.127 on the same stores. It was tried on synthetic data, back and forward again.

### Upgrading from 0.4.127

**First tell the owner:** 0.4.127 did not mend the choice that Today makes by itself for a request to which the owner already said yes, and 0.4.128 mends it only together with a matching Business. Check which one serves at <https://app.runeditrun.com/api/version>, without signing in: compare both `sha` and `version` with the versions Run Edit Run names as confirmed with 0.4.128. One matching answer does not show that older work has ended. Until both sides and the change-over are confirmed, also after a reload: no **Apply** on Today while a request that came back is in the list, discard old pages and forms, look at the actual result of an interrupted action without repeating it, look under **Agents** for a lasting yes nobody meant to give, and decide each such request alone under **Agents** in HappyToHelp.

Pause and drain writers, agents, schedules, consumers and delivery, record the serving Worker and bindings, and back up D1, R2 and Durable Objects together. Before you change the version, settle interrupted requests without repeating them, choose **Pause agents** under **Agents**, and **write down every request that waits there**. Then start 0.4.128 on the same stores. Never let both versions serve at the same time. There is no migration, no new setting and no new secret, and automatic messages stay as they are.

**The first step after the update:** let agents go on again, because a yes while they are paused closes a request unsent. Then ask the owner to decide each request on your list alone: **Agents** in HappyToHelp, the request under **Waiting for approval**, **Approve** or **Decline** on its page. An older version may have refused a yes to one of them and left no trace. No **Apply** on Today until none of them waits any more, whatever Today selects and whichever Business serves.

An agent or program that answers requests over `/agents/api/approvals/{id}/approve` reads the request again after a refused yes, and names `again_from` from `approval.returned` in the next one.

Refresh tool discovery with `tools/list`: there is no new tool, and an agent needs no new permission. Report to the owner what the update changed and that the warning above still holds. Do not report the choice on Today as mended because HappyToHelp was updated.

### Returning to 0.4.127

First settle what is open: open each interrupted request under **Agents** in HappyToHelp and note whether it was done or waits. Press nothing in a page or form you opened before. Never let both versions serve at the same time.

Pause and drain again, and back up D1. No statement is needed: restore the recorded 0.4.127 Worker and bindings over the same stores and refresh tool discovery. No migration was added, so there is none to keep or repeat.

- **The mark is gone there.** 0.4.127 also leaves no trace of a yes it refuses. Today can select an earlier yes again for a request that came back, also after a reload, whichever Business you have. Decide each such request alone under **Agents** in HappyToHelp, and do not use **Apply** on Today while one is in the list.
- Do not go back in order to undo a change of your Business: that takes the mark away from it.
- An offer read on 0.4.128 for a request that came back no longer counts on 0.4.127, and the other way round. Read it afresh. Other requests keep their offers.
- Opening HappyToHelp from the Business arrives in the Inbox again. An owner who came in at **Your help desk** stays signed in, but may have to open HappyToHelp from the Business once more before he can answer an agent's request.
- A teammate from the Business who is an owner of the workspace can get `kept_waiting` again.

Never replay jobs, approvals or provider requests.

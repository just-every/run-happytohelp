# HappyToHelp 0.4.150

**Recover from the latest verified, intact backup alone.** On 0.4.149 a successful restore from an older input with a later journal could lose a contact’s request to stop writing, Pause or the AI stop. This update does not repair a previous restore. Keep the original stopped and intact, isolate the destination and [check the recovered desk](https://github.com/just-every/run-happytohelp/blob/v0.4.150/OPERATIONS.md#check-a-recovered-desk-before-opening-it) with a person before reopening.

The normal command uses this checkout’s rer 0.2.282 and now refuses journal restores. Even a global 0.2.283 launcher delegates to that pin. A dispatcher with the required support can carry the current restriction or correction and paired stops while retaining the earlier desk’s other settings. A message first received after the older backup cannot be linked there. The import stops before restoring data. Keep the desk closed if the latest backup is damaged or uncertain. Never go back to a pre-erasure copy or retry the older input alone.

A journal keeps the earlier audit history. The later contact and AI stops can apply without their audit entries. Preserve the later backup and its audit evidence. Wait for the import command to finish successfully, even if the restore job already says complete. Check the rebuilt inbox and the holds before reconnecting anything.

- In **Settings → Email**, the preview now follows a saved sender name while keeping unfinished edits to the lines above an AI reply. Sending behavior is unchanged.
- The guide shows how to [try one Freshdesk draft in chat](https://github.com/just-every/run-happytohelp/blob/v0.4.150/docs/keep-your-desk.md#try-one-freshdesk-reply-in-chat). A **Look only** key cannot post a note or answer a customer. Reading can still share customer details and private staff notes with a model and leave them in chat history. Check permission first. **Look and work** can post notes and Freshdesk may email a colleague the whole note.

After `reply_unconfirmed`, stop. Check delivery for each person with your mail provider. Do not retry, change recipients or ask for approval again. Even a changed message can reach someone twice.

### Upgrading from 0.4.149

No database migration, permission change or new Worker setting is needed. Keep local edits and reapply them after updating. From an earlier version follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.150/CHANGELOG.md) and apply their migrations once in order.

1. Check interrupted work, approvals, scheduled replies and deliveries. Settle or cancel scheduled mail before pausing. Keep uncertain effects marked and check with the provider without repeating a request.
2. Choose **Pause agents**. Let active work finish. Keep the timer stopped and preserve its history. Do not use `off`, which deletes that history. Stop writers, consumers, schedules and delivery. Locally run `rer dev --stop` and back up the installation, configuration, data and timer history together. On a hosted installation record the Worker and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.150 on the same stores in isolation. Check erasures, holds, AI choices, rules, grants, sender identity, drafts and any Freshdesk colleague choice. Refresh tool discovery. A person should check the desk before resuming any work. Keep existing holds in place.

### Returning to 0.4.149

Settle, pause, drain and back up as above. Stop 0.4.150 and restore the prior code and configuration on the same stores, or the recorded Worker and bindings. Keep migration 388, later writes, the colleague setting and timer history. Never replay work or rewind data. **Do not use a journal restore on 0.4.149.** Reopen Email settings after a sender change to see the saved preview. Repeat the checks above before reopening. If the data or delivery history is uncertain, stay isolated.

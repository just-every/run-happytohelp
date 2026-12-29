# HappyToHelp 0.4.155

**Come back to a renamed answer.** Open an old search result in the Help Center. If the article has moved and the old link redirects, the address bar now shows the current link to share. If you lose your connection while going Back, reconnect and choose **Try again**. Forward still takes you to the answer. Retrying Forward also keeps your place in the results.

While offline, the address bar can change before the page does. You can still read the last page that loaded. Wait for the new page before copying its link. A retired article still shows as missing. This fix applies to in-page navigation with JavaScript under `/help/…`. Request forms and direct visits still use normal browser navigation.

### Upgrading from 0.4.154

Keep rer 0.2.282, your local edits and all existing settings. There is no migration or change to permissions, recovery, desk rules or job cards. Leave the timer and its history in place, including any card choices. If it was off, leave it off. From an older version, follow the [intervening releases](https://github.com/just-every/run-happytohelp/blob/v0.4.155/CHANGELOG.md) in order.

1. Settle or cancel scheduled mail. Check interrupted work and uncertain deliveries without repeating them. Choose **Pause agents**, let active work finish and stop writers, consumers and delivery.
2. Stop local dev with `rer dev --stop`. Back up the installation, settings and stores together, including `~/.config/happytohelp/desk-watch` on any timer computer. For a hosted installation, record the Worker version and bindings and back up D1, R2 and Durable Objects together.
3. Start 0.4.155 in isolation on the same stores. Check access, erasures, holds, rules, approvals and drafts. Reload open Help Center pages to pick up the new script. Check an old link to a renamed article, then Back and Forward. Resume only when the checks pass. Keep replies on hold for human review.

### Returning to 0.4.154

Repeat the pause, drain and backup steps. Stop 0.4.155 and start the original 0.4.154 with the same stores, settings and bindings. Keep all later writes, erasures, holds, approvals and timer history. Never rewind or replay work. Repeat the desk checks before resuming. If recovery is necessary, use the latest intact, verified backup taken after erasures. [Do not use a journal restore](https://github.com/just-every/run-happytohelp/blob/v0.4.154/OPERATIONS.md#check-a-recovered-desk-before-opening-it).

Reload open pages. On 0.4.154 a renamed answer can appear at its old address and retrying Back can lose Forward. Search again and open the current result before sharing.

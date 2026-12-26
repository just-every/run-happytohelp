import {privateHandoff} from '../helpers/email/private-handoff.mjs'
import {ticketPreferenceHistory,requesterChange,scheduledAudience,fanOut,journalAudience} from '../helpers/email/notification-publications.mjs'
import {sponsoredAudience} from '../helpers/email/publication-sponsor.mjs'
import {publicationUpgrade} from '../helpers/email/publication-upgrade.mjs'
import {requesterCopies} from '../helpers/email/requester-copies.mjs'
import {resendReplyJourney} from '../helpers/email/resend-reply.mjs'
import {providerRefusalJourney} from '../helpers/email/provider-refusal.mjs'
import {heldMailNoticeJourney} from '../helpers/email/held-mail-notice.mjs'
import {heldMailJourney} from '../helpers/agent-door/held-mail.mjs'
import {mailboxFollowJourney,mailboxHistoryJourney} from '../helpers/email/mailbox-history.mjs'
import {mailboxHistoryFilesJourney} from '../helpers/email/mailbox-history-files.mjs'
import {mailboxAnswersJourney} from '../helpers/email/mailbox-answers.mjs'
import {mailboxNoticesJourney,movedMailJourney,teammateMailJourney} from '../helpers/email/mailbox-everyday.mjs'
import test from 'node:test'
import {completeMailOutcomes} from '../helpers/email/complete-mail-outcomes.mjs'
import {localMailJourney} from '../helpers/email/local-mail.mjs'
import {completeEmailJourney} from '../helpers/email/complete-email.mjs'
import {notificationOutcomesJourney} from '../helpers/notify/outcomes.mjs'
import {conversationActionsJourney,twoMattersJourney} from '../helpers/inbox/conversation-actions.mjs'
import {legacyMailS3Journey} from '../helpers/email/legacy-mail-s3.mjs'
import {businessMailboxJourney} from '../helpers/email/business-mailbox.mjs'

test('a customer email is admitted once, receives safe scoped replies and notifications, keeps suspicious and partner mail private and never replays an uncertain provider outcome',async()=>{
 await localMailJourney()
 await completeEmailJourney()
 await notificationOutcomesJourney()
 await publicationUpgrade()
 await ticketPreferenceHistory()
 await requesterChange()
 await scheduledAudience()
 await fanOut()
 await requesterCopies()
 await journalAudience()
 await completeMailOutcomes()
 await conversationActionsJourney()
 await twoMattersJourney()
})

test('mail that Amazon SES stores in S3 is read from its two prefixes and admitted by SES\'s own record of the recipient and sender, replayed mail is never authenticated, and nothing is read, written or sent without the reader\'s inputs',async()=>{
 await legacyMailS3Journey()
})

test('a Business\'s HappyToHelp on its conversation mailbox sends a customer an approved reply once, never while the return route is inactive or approval is missing, after missing it on the owner-only relay',async()=>{
 await businessMailboxJourney()
 await sponsoredAudience()
})

test('read-only mailbox history uses reviewed inert imports, deduplicates selected folders, refuses sending and undoes unchanged records for Gmail, Microsoft and IMAP, and a mailbox that people still answer from shows who waits without a change in it, while a live mailbox brings the office\'s own answers, a teammate\'s mail and moved mail to their tickets once and mails nobody twice',async()=>{
 await mailboxHistoryJourney()
 await mailboxHistoryFilesJourney()
 await mailboxFollowJourney('imap')
 await mailboxFollowJourney('gmail')
 await privateHandoff()
 await mailboxFollowJourney('microsoft')
 await mailboxFollowJourney('microsoft',{shared:true})
 await mailboxAnswersJourney()
 await teammateMailJourney()
 await movedMailJourney()
 await mailboxNoticesJourney()
})

test('Resend reports delivery and a delayed bounce on one agent answer, then a customer reply reopens it once, and an agent turns held mail into one ticket that never claims an unproven sender. An answer the mail provider refuses for now is sent once when it takes mail again, never after a newer answer or an opt-out, and the owner hears of one that never leaves. Held mail is told once to those who may review it and once more before it is deleted, and stays held',async()=>{
 await resendReplyJourney()
 await heldMailJourney()
 await providerRefusalJourney()
 await heldMailNoticeJourney()
})

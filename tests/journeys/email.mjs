import {ticketPreferenceHistory,requesterChange,scheduledAudience,fanOut,journalAudience} from '../helpers/email/notification-publications.mjs'
import {sponsoredAudience} from '../helpers/email/publication-sponsor.mjs'
import {publicationUpgrade} from '../helpers/email/publication-upgrade.mjs'
import {requesterCopies} from '../helpers/email/requester-copies.mjs'
import {resendReplyJourney} from '../helpers/email/resend-reply.mjs'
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
import {conversationActionsJourney} from '../helpers/inbox/conversation-actions.mjs'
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
})

test('mail that Amazon SES stores in S3 is read from its two prefixes and admitted by SES\'s own record of the recipient and sender, replayed mail is never authenticated, and nothing is read, written or sent without the reader\'s inputs',async()=>{
 await legacyMailS3Journey()
})

test('a Business\'s HappyToHelp on its conversation mailbox sends a customer an approved reply once, never while the return route is inactive or approval is missing, after missing it on the owner-only relay',async()=>{
 await businessMailboxJourney()
 await sponsoredAudience()
})

test('read-only mailbox history uses reviewed inert imports, deduplicates selected folders, refuses sending and undoes unchanged records for Gmail, Microsoft and IMAP, and a mailbox that people still answer from shows who waits without a change in it',async()=>{
 await mailboxHistoryJourney()
 await mailboxHistoryFilesJourney()
 await mailboxFollowJourney('imap')
 await mailboxFollowJourney('gmail')
 await mailboxFollowJourney('microsoft')
 await mailboxFollowJourney('microsoft',{shared:true})
})

test('an answer that the office writes in Gmail, Microsoft 365 or an IMAP mailbox itself stands in its ticket as the team\'s, is mailed to nobody and leaves a later question open, and private mail stays out',async()=>{
 await mailboxAnswersJourney()
})

test('a teammate\'s mail to a client with the office in copy opens the client\'s ticket, mail put into the Inbox after it arrived comes in once, and receipts leave from the mailbox the customer wrote to',async()=>{
 await teammateMailJourney()
 await movedMailJourney()
 await mailboxNoticesJourney()
})

test('Resend reports delivery and a delayed bounce on one agent answer, then a customer reply reopens it once, and an agent turns held mail into one ticket that never claims an unproven sender',async()=>{
 await resendReplyJourney()
 await heldMailJourney()
})

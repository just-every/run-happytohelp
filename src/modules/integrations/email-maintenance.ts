import {abandonedNotificationReason} from './email-send-window'
import {lostSendingSql,resumeRetiredHolds,returnHeldMail} from './provider-mail-hold'
import {cronConsumer,inCron} from '../../platform/cron-budget'
import type {Env} from '../../platform/env'
import {expireSuspendedEmails} from './suspended-store'
import {announceHeldMail} from './held-mail-notice'
import {syncConnectedMailboxes} from './mailboxes'
import {noticeStoppedMailboxes} from './mailboxes/stopped-notice'
import {receiveMailboxMessage} from './mailbox-ingress'
import {MAILGUN_CLAIM_RETENTION_MS} from './mailgun-window'

/** The integrations module's existing scheduled recovery entry point calls this;
 * the runtime/queue remains owned by R5. Each sync is one durable bounded page. */
export async function maintainEmail(env:Env){
 // One statement for all expired message claims, never a per-row replay. Open
 // holds have their own refusal/expiry lifecycle and remain untouched.
 // Suppress the ID-prefix seek so D1 searches the much smaller sending window.
 const now=Date.now()
 await resumeRetiredHolds(env)
 await env.DB.prepare(`UPDATE email_deliveries AS held SET state='uncertain',error=?2,provider_id=NULL,updated_at=?1 WHERE ${lostSendingSql('?1')}`).bind(now,abandonedNotificationReason).run()
 await returnHeldMail(env,now).run()
 await env.DB.prepare('DELETE FROM mailgun_inbound_tokens WHERE received_at<?').bind(now-MAILGUN_CLAIM_RETENTION_MS).run()
 await expireSuspendedEmails(inCron(env)?cronConsumer(env,6):env)
 await noticeStoppedMailboxes(env)
 await announceHeldMail(env)
 await syncConnectedMailboxes(env,message=>receiveMailboxMessage(env,message))
}

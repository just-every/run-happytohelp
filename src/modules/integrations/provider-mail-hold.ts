import {hashToken} from '../../platform/auth'
import {mailClaimSql} from '../knowledge/mail-door'
import {ticketScopeSql} from '../access/ticket-scope'
import {auditStatement,type AuditEvent} from '../audit/record'
import {doNotWriteAtSql} from '../customers/do-not-write'
import {selectedEmailProvider} from './email-config'
import {abandonedNotificationMs,abandonedNotificationReason} from './email-send-window'
import {rerMailHeld} from './rer-mail-hold'
import type {Env} from '../../platform/env'
import type {EmailInput} from './email'

/** An answer the installation's own mail provider refused stays `sending` with this reason, and the
 * conversation outbox sends the same command again. `created_at` is the first attempt, `updated_at` the last.
 *
 * A second try must never become a second mail, so what is held depends on what the provider proves:
 * - 429 says that nothing was taken, whatever the provider.
 * - A 5xx says nothing about that. Only Resend can be asked again, because it keeps the `Idempotency-Key` of a
 *   mail for 24 hours: the same key with the same content returns the first result and sends nothing, the same
 *   key with other content is refused with 409 (github.com/resend/resend-skills, sending/best-practices.md).
 *   SendGrid and Mailgun document no such key for sending, so their 5xx stays an unknown outcome.
 * A timeout or a lost response stays unknown too: the first request may still be running there. */
export const providerMailHeld='The mail provider refused this email for now; it will be sent again automatically'
export class ProviderMailRefused extends Error {
 /** `taken` when the provider may have taken the mail all the same. */
 constructor(readonly taken:boolean){super(providerMailHeld)}
}
export const providerRefusedForNow=(provider:string|null,status:number)=>status===429||provider==='resend'&&status>=500

/** An hour less than the provider keeps its key. */
export const tryAgainMs=23*60*60*1000
const settleMs=2*60*1000
const gaveUp='The mail provider refused this email for 23 hours; it is not sent again'
const answeredSince='Not sent again: the customer has had a later answer in this ticket'
const withdrawn='Not sent again: the message was removed'
const providerChanged='The mail provider was changed after it may have taken this email; check there before sending it again'
const maybeTaken='The mail provider gave no clear answer for 23 hours and may have taken this email; check there before sending it again'
const unclear=[providerChanged,maybeTaken]
/** The reasons an answer shows whose mail waits here or ended here. */
export const heldMailReasonsSql=[providerMailHeld,gaveUp,maybeTaken,answeredSince,withdrawn,providerChanged].map(reason=>`'${reason}'`).join(',')
// The wording the ticket already shows for a customer who may not be written to.
const consentRefused='Requester unavailable or email notices disabled'
const knowledgeChanged='Knowledge access changed; edit and resend for the current recipients'

/** What the provider did with a held mail stands in the column that later holds the provider's own id. Only the account
 * that may have taken a mail knows its key, so that account is named, as a digest. While a try runs, TRYING stands
 * before it: a try that never ended has an unknown outcome, a mail that waited between tries has not. */
const account=async(env:Env)=>'tried:'+(await hashToken(`${selectedEmailProvider(env)} ${env.EMAIL_API_KEY??''}`)).slice(0,32)
const NOTHING_TAKEN='refused',TRYING='trying:'
const waitedSql=(id:string)=>`(${id}='${NOTHING_TAKEN}' OR substr(${id},1,6)='tried:')`

/** The message a notification belongs to, from its delivery id. */
const messageOf=(id:string)=>`substr(${id},9,instr(${id},':notification')-9)`
/** Each try waits half as long as all tries took so far: one minute at first, half an hour at most. */
const dueSql=`held.updated_at+max(60000,min(1800000,(held.updated_at-held.created_at)/2))`
const mail=(message:string)=>`x.id='message:'||${message}||':notification'`
const later=`later.conversation_id=m.conversation_id AND later.revision>m.revision AND later.actor_role NOT IN ('contact','system') AND later.erased_at IS NULL`
/** Why this held mail ends for good, null while it may still go. A later answer that is itself held or failed
 * has not reached the customer, and one that is on its way right now is waited for. Binds the time twice. */
const endsSql=`(SELECT CASE WHEN held.created_at<=?-${tryAgainMs} THEN '${gaveUp}' WHEN m.erased_at IS NOT NULL THEN '${withdrawn}'
 WHEN EXISTS(SELECT 1 FROM contacts ct WHERE ct.project_id=m.project_id AND ct.id IN (SELECT c.contact_id FROM conversations c WHERE c.id=m.conversation_id UNION ALL SELECT slot.contact_id FROM notification_delivery_contacts slot WHERE slot.delivery_id=held.id) AND ${doNotWriteAtSql('ct')}>m.created_at) THEN '${consentRefused}'
 WHEN EXISTS(SELECT 1 FROM messages later WHERE ${later} AND NOT EXISTS(SELECT 1 FROM email_deliveries x WHERE ${mail('later.id')} AND x.state IN ('failed','sending'))
  AND (later.created_at<=?-${settleMs} OR EXISTS(SELECT 1 FROM email_deliveries x WHERE ${mail('later.id')}))) THEN '${answeredSince}' END
 FROM messages m WHERE m.id=${messageOf('held.id')})`
/** Answers leave in the order they were written, and never beside one that is being sent. Binds the time once. */
const waitsSql=`EXISTS(SELECT 1 FROM messages m WHERE m.id=${messageOf('held.id')} AND (
 EXISTS(SELECT 1 FROM messages earlier JOIN email_deliveries x ON ${mail('earlier.id')} WHERE earlier.conversation_id=m.conversation_id AND earlier.revision<m.revision AND x.state='sending' AND x.error='${providerMailHeld}')
 OR EXISTS(SELECT 1 FROM messages later LEFT JOIN email_deliveries x ON ${mail('later.id')} WHERE ${later} AND (x.state='sending' AND x.error IS NULL OR x.id IS NULL AND later.created_at>?-${settleMs}))))`

export async function holdProviderMail(env:Env,input:Pick<EmailInput,'idempotencyKey'>,{taken}:{taken:boolean}){
 // An earlier try that the provider may have taken stays the one that counts. The reason is ours, not a customer's or an
 // article's words, so it stands in the statement: a bound text that long first waits for the index of all help articles.
 await env.DB.prepare(`UPDATE email_deliveries SET error='${providerMailHeld}',provider_id=coalesce(?,CASE WHEN substr(provider_id,1,${TRYING.length})='${TRYING}' THEN substr(provider_id,${TRYING.length+1}) END,'${NOTHING_TAKEN}'),updated_at=? WHERE id=? AND state='sending' AND error IS NULL`).bind(taken?await account(env):null,Date.now(),input.idempotencyKey).run()
}

const stoppedSql=(now:string)=>`held.state='sending' AND (+held.id GLOB 'message:*:notification' OR +held.id GLOB 'message:*:notification:*') AND held.updated_at<${now}-${abandonedNotificationMs} AND held.error IS NOT '${rerMailHeld}'`
/** A `sending` delivery whose worker stopped: its outcome is unknown. A held one is not lost while its message
 * still has the outbox row that sends it again. */
export const lostSendingSql=(now:string)=>`${stoppedSql(now)} AND (held.error IS NOT '${providerMailHeld}' OR NOT EXISTS(SELECT 1 FROM conversation_outbox o WHERE o.message_id=${messageOf('held.id')}))`
/** Whether the scheduled mail pass has anything to end or to send again; one table, for the minute's discovery. */
export const sendingDueSql=(now:string)=>`SELECT 1 FROM email_deliveries held WHERE ${stoppedSql(now)} AND held.error IS NOT '${providerMailHeld}' OR ${heldMailDueSql(now)}`
const heldMailDueSql=(now:string)=>`held.state='sending' AND held.updated_at<=${now}-60000 AND held.error='${providerMailHeld}' AND ${dueSql}<=${now}`

const pageOfOutbox=100,pagesOfOutbox=20
let looked=0
/** HappyToHelp before 0.4.124 does not know this wait: a company that went back to it finds the waiting mail retired
 * as of unknown outcome, though the provider's refusal is on record. After the update such mail waits again, and goes
 * out or ends by the same rules. A new version starts a new process, so each process looks through the newest messages
 * once, a page with each pass. */
export async function resumeRetiredHolds(env:Env){
 if(looked>=pagesOfOutbox)return
 await env.DB.prepare(`UPDATE email_deliveries SET state='sending',error='${providerMailHeld}' WHERE state='uncertain' AND error=? AND ${waitedSql('provider_id')} AND id IN (
  SELECT d.id FROM (SELECT message_id FROM (SELECT max(id) newest FROM conversation_outbox) CROSS JOIN conversation_outbox WHERE id>newest-? AND id<=newest-?) o
  JOIN email_deliveries d ON d.id>='message:'||o.message_id||':notification' AND d.id<'message:'||o.message_id||':notification;')`).bind(abandonedNotificationReason,(looked+1)*pageOfOutbox,looked*pageOfOutbox).run()
 looked++
}

/** Returns the messages whose held mail is due to the conversation outbox, whose replay sends it. */
export function returnHeldMail(env:Env,now:number){
 return env.DB.prepare(`UPDATE conversation_outbox SET delivered_at=NULL WHERE delivered_at IS NOT NULL AND message_id IN (
  SELECT ${messageOf('held.id')} FROM email_deliveries held WHERE ${heldMailDueSql('?1')} ORDER BY held.updated_at LIMIT 50)`).bind(now)
}

/** Whoever wrote an answer, the ticket's assignee, the owner and the admins learn that it did not leave, if they may read the
 * ticket. One notice stands in each person's list for each answer, whatever they are to the ticket; the mail about them goes
 * once an hour and names them all (answer-not-sent.ts). */
function tellNotSent(env:Env,deliveryId:string,now=Date.now()){
 return env.DB.prepare(`INSERT OR IGNORE INTO notification_inbox(id,project_id,conversation_id,user_id,kind,inbox,email,email_address,created_at)
  SELECT 'answer-not-sent:'||m.id||':'||u.id,m.project_id,m.conversation_id,u.id,'answer_not_sent',1,1,u.email,?
  FROM messages m JOIN conversations c ON c.id=m.conversation_id AND c.project_id=m.project_id
  JOIN memberships member ON member.project_id=m.project_id AND (member.role IN ('owner','admin') OR member.user_id IN (m.actor_id,c.assigned_to)) JOIN users u ON u.id=member.user_id
  WHERE m.id=? AND m.actor_role<>'contact' AND m.erased_at IS NULL AND ${ticketScopeSql('u.id')}
  AND EXISTS(SELECT 1 FROM email_deliveries d WHERE d.id=? AND d.state IN ('failed','uncertain') AND d.error<>'${consentRefused}')`).bind(now,deliveryId.split(':')[1],deliveryId)
}

type Held={id:string;project_id:string;updated_at:number}
/** Ends one held mail, with its event in the security log, and tells the team (`tellNotSent`). */
export async function endProviderHold(env:Env,row:Held,reason:string,event:Pick<AuditEvent,'action'|'outcome'|'detail'>={action:'email.not_sent',outcome:'failed',detail:{reason}}){
 const now=Date.now(),open={sql:"EXISTS(SELECT 1 FROM email_deliveries WHERE id=? AND state='sending' AND error=? AND updated_at=?)",params:[row.id,providerMailHeld,row.updated_at]}
 await env.DB.batch([
  auditStatement(env.DB,{...event,projectId:row.project_id,category:'integration',actor:{type:'system'},source:'system',target:{type:'email_delivery',id:row.id}},now,open),
  env.DB.prepare("UPDATE email_deliveries SET state=?,error=?,provider_id=NULL,updated_at=? WHERE id=? AND state='sending' AND error=? AND updated_at=?").bind(unclear.includes(reason)?'uncertain':'failed',reason,now,row.id,providerMailHeld,row.updated_at),
  tellNotSent(env,row.id,now),
 ])
}

export async function heldByProvider(env:Env,deliveryId:string){
 return (await env.DB.prepare("SELECT id,project_id,updated_at FROM email_deliveries WHERE id>=? AND id<? AND state='sending' AND error=?").bind(deliveryId,deliveryId+';',providerMailHeld).all<Held>()).results
}

/** Ends what may no longer be sent of one notification's held mail, and reports whether any of it may go now. */
export async function openProviderHolds(env:Env,deliveryId:string){
 const now=Date.now(),held=(await env.DB.prepare(`SELECT held.id,held.project_id,held.updated_at,held.provider_id,${endsSql} ends,${dueSql}<=? AND NOT ${waitsSql} due
  FROM email_deliveries held WHERE held.id>=? AND held.id<? AND held.state='sending' AND held.error=?`)
  .bind(now,now,now,now,deliveryId,deliveryId+';',providerMailHeld).all<Held&{provider_id:string|null;ends:string|null;due:number}>()).results
 if(!held.length)return false
 const tried=(row:{provider_id:string|null})=>row.provider_id?.startsWith('tried:'),current=held.some(tried)?await account(env):null
 let open=false
 for(const row of held){
  const ends=row.ends===gaveUp&&tried(row)?maybeTaken:row.ends??(tried(row)&&row.provider_id!==current?providerChanged:null)
  if(ends)await endProviderHold(env,row,ends)
  else if(row.due)open=true
 }
 return open
}

/** Claims one held mail for one more try to its recorded recipient. As with any first try, a process lost after
 * this leaves an unknown outcome that nothing sends again. */
export async function claimProviderHold(env:Env,input:EmailInput){
 const now=Date.now(),guard=await mailClaimSql(env,input)
 const may=`held.id=? AND held.recipient=? AND held.state='sending' AND held.error=? AND held.provider_id IN ('${NOTHING_TAKEN}',?) AND ${dueSql}<=? AND ${endsSql} IS NULL AND NOT ${waitsSql}`,params=[input.idempotencyKey,input.to,providerMailHeld,await account(env),now,now,now,now]
 const claimed=await env.DB.prepare(`${guard.prefix}UPDATE email_deliveries AS held SET error=NULL,provider_id='${TRYING}'||provider_id,updated_at=? WHERE ${may} AND ${guard.sql} RETURNING created_at`).bind(...guard.params,now,...params).first<{created_at:number}>()
 if(claimed)return claimed.created_at
 const refused=await env.DB.prepare(`SELECT held.id,held.project_id,held.updated_at FROM email_deliveries held WHERE ${may}`).bind(...params).first<Held>()
 if(refused)await endProviderHold(env,refused,knowledgeChanged)
 return null
}

/** After another try: a mail that is no longer held needs no account, and one that ended without leaving is told. */
export async function settleProviderTry(env:Env,deliveryId:string){
 await env.DB.batch([
  env.DB.prepare(`UPDATE email_deliveries SET provider_id=NULL WHERE id=? AND state<>'sending' AND substr(provider_id,1,${TRYING.length})='${TRYING}'`).bind(deliveryId),
  tellNotSent(env,deliveryId),
 ])
}

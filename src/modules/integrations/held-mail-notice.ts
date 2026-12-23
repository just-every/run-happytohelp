import type {Env} from '../../platform/env'
import {cronRoom} from '../../platform/cron-budget'
import {serviceSuffix} from '../identity/installation-name'
import {emailConfigured} from './email-config'
import {deliverNotification,loopSuppressionHeaders} from './notification-delivery'

/** Held mail makes no ticket, so the notice about unread customer messages names it here: once after it was held, and
 * once more two days before it is deleted. It goes to the members who are mailed about unassigned messages and may
 * review held mail, at most once an hour each, so a flood is one mail. The notice's own delivery is its receipt: what
 * was held before the last one that left has been told. The mail stays held for the same reason as before.
 *
 * Automatic mail is left out, as in the notice about tickets. So is what the company blocked, and mail from the
 * workspace's own address, because a notice that comes back would be announced again. A member who was mailed that mail
 * for a ticket waits (held-answer.ts) hears of that mail again only before it is deleted. */
const quietMs=60_000,hourMs=3_600_000,lastDaysMs=2*24*hourMs,shown=10
const id=(kind:string)=>`'held-mail:'||m.project_id||':'||m.user_id||':${kind}'`
/** The time a notice looked at the held mail ends its id. */
const told=(kind:string)=>`coalesce((SELECT CAST(substr(max(d.id),-13) AS INTEGER) FROM email_deliveries d WHERE d.id>=${id(kind+':')} AND d.id<${id(kind+';')} AND d.state<>'failed'),0)`
/** The ticket this mail names already told the member, by email, that such mail waits. One notice stands for all of it. */
const heardOnTicket=`EXISTS(SELECT 1 FROM suspended_emails named JOIN notification_inbox heard ON heard.id='held-mail:'||named.id||':'||m.user_id
  WHERE named.project_id=s.project_id AND named.candidate_conversation_id=s.candidate_conversation_id AND named.created_at<=s.created_at AND heard.email=1 AND heard.state NOT IN ('complete','failed'))`
type Kind='new'|'last'
const untold=(kind:Kind,now:string)=>`s.project_id=m.project_id AND s.expires_at>${now} AND s.reason NOT IN ('blocked_sender','mail_loop')
 AND NOT EXISTS(SELECT 1 FROM inbound_emails i WHERE i.id=s.receipt_id AND i.automatic=1)
 AND NOT EXISTS(SELECT 1 FROM contacts leaving WHERE leaving.project_id=s.project_id AND lower(leaving.email)=lower(s.from_address) AND json_extract(leaving.metadata_json,'$.is_erasing')=1)
 AND ${kind==='new'?`s.created_at<=${now}-${quietMs} AND s.created_at>${told('new')}-${quietMs} AND NOT ${heardOnTicket}`:`s.expires_at<=${now}+${lastDaysMs} AND s.expires_at>${told('last')}+${lastDaysMs}`}`
const due=(kind:Kind,now:string)=>`EXISTS(SELECT 1 FROM suspended_emails s WHERE ${untold(kind,now)})`
const recipients=(now:string)=>`FROM memberships m JOIN users u ON u.id=m.user_id JOIN user_project_preferences p ON p.project_id=m.project_id AND p.user_id=m.user_id AND p.is_notified_on_unassigned_activity=1
 WHERE EXISTS(SELECT 1 FROM suspended_emails any_held WHERE any_held.project_id=m.project_id) AND coalesce(u.email,'')<>''
 AND NOT EXISTS(SELECT 1 FROM notification_preferences np WHERE np.project_id=m.project_id AND np.user_id=m.user_id AND np.kind='customer_updated' AND np.email=0)
 AND NOT EXISTS(SELECT 1 FROM email_settings e WHERE e.project_id=m.project_id AND e.is_enabled=0)
 AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=m.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)
 AND (m.role='owner' OR NOT EXISTS(SELECT 1 FROM member_roles mr LEFT JOIN project_roles pr ON pr.id=mr.role_key AND pr.project_id=mr.project_id WHERE mr.project_id=m.project_id AND mr.user_id=m.user_id
  AND (mr.role_key='collaborator' OR pr.base='collaborator' OR pr.id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM json_each(pr.permissions_json) granted WHERE granted.value='conversations.manage'))))
 AND NOT EXISTS(SELECT 1 FROM email_deliveries recent WHERE recent.id>=${id('')} AND recent.id<'held-mail:'||m.project_id||':'||m.user_id||';' AND recent.created_at>${now}-${hourMs})`

/** Whether anybody is still to be told. */
export const heldMailNoticeDueSql=(now:string)=>`SELECT 1 ${recipients(now)} AND (${due('new',now)} OR ${due('last',now)})`

const oneLine=(value:string)=>value.replace(/\s+/g,' ').trim().slice(0,120)
export async function announceHeldMail(env:Env,now=Date.now()){
 if(!emailConfigured(env)||!cronRoom(env,25))return
 const people=(await env.DB.prepare(`SELECT m.project_id,m.user_id,u.email,${due('new','?1')} fresh ${recipients('?1')} AND (${due('new','?1')} OR ${due('last','?1')}) LIMIT 20`).bind(now)
  .all<{project_id:string;user_id:string;email:string;fresh:number}>()).results
 for(const person of people){
  if(!cronRoom(env,24))return
  const kind:Kind=person.fresh?'new':'last'
  const held=(await env.DB.prepare(`SELECT s.from_address,s.subject,s.expires_at,count(*) OVER() total FROM memberships m JOIN suspended_emails s ON ${untold(kind,'?1')}
   WHERE m.project_id=?2 AND m.user_id=?3 ORDER BY s.expires_at,s.id LIMIT ${shown}`).bind(now,person.project_id,person.user_id).all<{from_address:string;subject:string;expires_at:number;total:number}>()).results
  if(!held.length)continue
  const total=held[0].total,one=total===1
  const page=typeof env.APP_ORIGIN==='string'?new URL(`/projects/${encodeURIComponent(person.project_id)}/suspended`,env.APP_ORIGIN).href:null
  const text=['Unread customer messages:',
   kind==='new'?`${one?'1 message was':`${total} messages were`} held back. ${one?'It has':'They have'} no ticket, and the sender has no answer.`:`${one?'1 message that was held back is':`${total} messages that were held back are`} still waiting and will soon be deleted.`,
   held.map(mail=>`- "${oneLine(mail.subject)||'No subject'}", says it is from ${oneLine(mail.from_address)||'nobody'}. Deleted on ${new Date(mail.expires_at).toISOString().slice(0,10)}.`).join('\n')+(total>held.length?`\n- and ${total-held.length} more`:''),
   'The sender of a held message may not be who it says. Read it before you decide.',...(page?[`Open Suspended: ${page}`]:[])].join('\n\n')
  await deliverNotification(env,{projectId:person.project_id,to:person.email,subject:`Unread customer messages${await serviceSuffix(env)}${kind==='last'?': deleted soon':''}`,text,
   headers:loopSuppressionHeaders({}),idempotencyKey:`held-mail:${person.project_id}:${person.user_id}:${kind}:${now}`})
   .catch(()=>console.error('Held mail notice pending'))
 }
}

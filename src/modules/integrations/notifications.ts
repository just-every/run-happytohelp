import {publicationMail,publicationSql,audienceChanged,audienceUnknown} from './notification-publication'
import {problemMessageDelivery} from '../tickets/problem-delivery'
import {notifyTicketEvent} from './triggers'
import type {Actor,Env} from '../../platform/env'
import {sendEmails,resendHeldEmails,emailConfigured,type EmailInput,type EmailOutcome,type DeferEmailDelivery} from './email'
import {openMailHolds,endMailHolds} from './mail-holds'
import {stoppedBecause,workspaceReplyMode} from '../ai-support/reply-mode'
import {auditStatement} from '../audit/record'
import {settleHeldSchedule,resendHeldSchedule} from '../workflows/schedule-mail'
import {renderConversationEmail} from './email-content'
import {recipientReplyAddress} from './email-reply-address'
import {withChatReplyNotice} from './reply-notice'
import {plainSubject} from './agent-mail'
import {loopSuppressionHeaders} from './notification-delivery'
import {queueOperatorActivity} from './operator-activity'
import {agentRecipientsChanged,messageNotificationRecipients,notificationRecipientDigest,type NotificationContact} from './notification-recipients'
import {notificationContactsSql} from './notification-contacts'
import {businessReplyMail} from './business-reply-mail'
import {doNotWriteAtSql} from '../customers/do-not-write'
export {notificationAddress} from './notification-recipients'
export {loopSuppressionHeaders} from './notification-delivery'
export {assignmentNotificationStatement,dispatchOperatorNotifications} from './operator-notifications'

type Recorded={state:string;provider_id:string|null;recipient:string}
const aiMailWithheld='AI-written messages are not emailed to customers while AI replies are drafts or off'
const aiMailStopped='AI-written messages are not emailed to customers while agents are stopped or paused'
/** The security-log event of one AI email withheld because of the reply mode: a reason only, never text or an address. */
const aiMailWithheldEvent={action:'email.ai_withheld',outcome:'refused' as const,detail:{reason:'ai_reply_mode'}}
function outcome(deliveries:EmailOutcome[]){
 const first=deliveries[0]
 const state=['uncertain','sending','failed'].find(state=>deliveries.some(delivery=>delivery.state===state))||first.state
 return {...first,state,recipients:deliveries}
}
async function recorded(env:Env,id:string,observed?:Recorded){
 const first=observed||await env.DB.prepare('SELECT state,provider_id,recipient FROM email_deliveries WHERE id=?').bind(id).first<Recorded>()
 if(!first)return null
 const prefix=id+':',others=await env.DB.prepare('SELECT state,provider_id,recipient FROM email_deliveries WHERE substr(id,1,?)=? ORDER BY id').bind(prefix.length,prefix).all<Recorded>()
 return outcome([first,...others.results].map(row=>({state:row.state,id:row.provider_id,recipient:row.recipient})))
}
/** Called after commit. The historical primary ID fences the entire fan-out;
 * edited addresses or newly added participants cannot turn replay into new mail.
 * Replay only resends a held command (mail-holds.ts), to the recipient it recorded. */
export async function notifyMessage(env:Env,message:any,actor:Actor,defer?:DeferEmailDelivery){
 const problem=await problemMessageDelivery(env,message,actor);if(problem)return problem
 const deliveryId=`message:${message.id}:notification`,configured=emailConfigured(env)
 const senderId=message.actor_id||(message.actor_role==='contact'?actor.contactId||actor.id:message.actor_role==='ai'?null:actor.id)
 // Observe current authority, destinations and preparation together. The primary
 // claim still fences the complete fan-out before any recipient is reconstructed
 // on replay, and sendEmails claims every destination in one transaction.
 const publication={messageId:String(message.id),conversationId:String(message.conversation_id)}
 const data=await env.DB.batch<any>([
  env.DB.prepare(`SELECT d.state,d.provider_id,d.recipient,a.source_kind,p.work_id,
   EXISTS(SELECT 1 FROM email_deliveries WHERE id>=? AND id<?) sibling,${publicationSql(actor.projectId,publication)} authorized,
   json_extract(op.result_json,'$.notification_recipient_digest') recipient_digest,json_extract(op.result_json,'$.notification_mail_digest') mail_digest
   FROM (SELECT 1) base LEFT JOIN email_deliveries d ON d.id=?
   LEFT JOIN notification_publications p ON p.kind='message' AND p.work_id=? AND p.project_id=?
   LEFT JOIN message_authorship a ON a.message_id=? AND a.source_kind='business-agent'
   LEFT JOIN h2h_agent_operations op ON op.id=a.source_id AND op.project_id=a.project_id`).bind(deliveryId+':',deliveryId+';',deliveryId,message.id,actor.projectId,message.id),
  env.DB.prepare("SELECT p.id FROM projects p WHERE p.id=? AND NOT EXISTS(SELECT 1 FROM project_settings s WHERE s.project_id=p.id AND json_extract(s.settings_json,'$.deleted_at') IS NOT NULL)").bind(actor.projectId),
  ...(configured?[
   env.DB.prepare(`SELECT c.*,ct.email,ct.metadata_json,${doNotWriteAtSql('ct')} do_not_write_at,EXISTS(SELECT 1 FROM operator_ticket_commands cmd WHERE cmd.project_id=c.project_id AND cmd.conversation_id=c.id AND cmd.local_id=(SELECT local_id FROM messages WHERE id=?)) operator_ticket_message FROM conversations c JOIN contacts ct ON ct.id=c.contact_id AND ct.project_id=c.project_id WHERE c.id=? AND c.project_id=?`).bind(message.id,message.conversation_id,actor.projectId),
   env.DB.prepare('SELECT * FROM email_settings WHERE project_id=?').bind(actor.projectId),
   env.DB.prepare(`${notificationContactsSql} WHERE c.id=? AND c.project_id=? ORDER BY ct.id=c.contact_id DESC,ct.id`).bind(message.conversation_id,actor.projectId),
   ...(senderId?[message.actor_role==='contact'
    ?env.DB.prepare('SELECT id,email,metadata_json FROM contacts WHERE id=? AND project_id=?').bind(senderId,actor.projectId)
    :env.DB.prepare(`SELECT u.id,u.email,(SELECT json_object('copied',json_extract(i.evidence_json,'$.copied'),'old',coalesce(json_extract(i.evidence_json,'$.sent'),json_extract(i.evidence_json,'$.mailbox_baseline'))) FROM inbound_emails i WHERE i.project_id=m.project_id AND i.local_id=m.local_id) own_mail FROM messages m LEFT JOIN users u ON u.id=m.actor_id WHERE m.actor_id=? AND m.id=? AND m.project_id=? AND m.conversation_id=?`).bind(senderId,message.id,actor.projectId,message.conversation_id)]:[])
  ]:[])
 ])
 const observed=data[0].results[0],prior=observed.state?observed:undefined
 if(!prior&&observed.sibling)return {state:'uncertain'}
 if(prior&&!await openMailHolds(env,deliveryId)){await settleHeldSchedule(env,message.id).run();return recorded(env,deliveryId,prior)}
 // An AI-authored message is emailed to a customer only while the workspace's AI replies are
 // automatic. Otherwise its customer email ends for good, a held send included, so neither outbox
 // replay nor a later switch back to auto sends it. Teammates' notices are unaffected.
 // While agents are stopped or paused it only waits: a held send stays held, and Resume takes up the rest (takeUpAiMail).
 const withheld=message.actor_role==='ai'&&await workspaceReplyMode(env.DB,actor.projectId)!=='auto'
 const stop=withheld&&Boolean(await stoppedBecause(env.DB,actor.projectId))
 if(stop&&prior)return recorded(env,deliveryId,prior)
 if(withheld&&prior){await endMailHolds(env,deliveryId,aiMailWithheld,aiMailWithheldEvent);return recorded(env,deliveryId)}
 if(!data[1].results[0])return {state:'project_deleted'}
 const operatorActivity=!prior&&message.actor_role==='contact'?await queueOperatorActivity(env,message,actor.projectId):null
 if(operatorActivity?.state==='automatic')return operatorActivity
 if(!prior&&message.actor_role==='contact'){
  if(configured)await notifyTicketEvent(env,{projectId:actor.projectId,conversationId:message.conversation_id,event:'request_received',eventId:String(message.id),actorId:senderId})
  await notifyTicketEvent(env,{projectId:actor.projectId,conversationId:message.conversation_id,event:'customer_updated',eventId:String(message.id),actorId:senderId})
 }
 if(!prior&&message.actor_role!=='contact')await notifyTicketEvent(env,{projectId:actor.projectId,conversationId:message.conversation_id,event:'ticket_updated',eventId:String(message.id),actorId:senderId})
 if(withheld){const now=Date.now();await env.DB.batch([
  // Audited only when this send is the one that withholds it: a replay of an already withheld delivery stays silent.
  auditStatement(env.DB,{...aiMailWithheldEvent,projectId:actor.projectId,category:'integration',actor:{type:'system'},source:'system',target:{type:'email_delivery',id:deliveryId}},now,{sql:'NOT EXISTS(SELECT 1 FROM email_deliveries WHERE id=?)',params:[deliveryId]}),
  env.DB.prepare("INSERT OR IGNORE INTO email_deliveries VALUES(?,?,'','','ai-reply-mode','failed',NULL,?,?,?)").bind(deliveryId,actor.projectId,stop?aiMailStopped:aiMailWithheld,now,now),
 ]);return recorded(env,deliveryId)}
 if(!configured)return {state:'not_configured'}
 const conversation=data[2].results[0]
 if(!conversation)return {state:'not_found'}
 // A refusal before recipient preparation is also terminal. Persist it so a
 // later opt-in cannot silently release an already refused operator notice.
 const flags=JSON.parse(conversation.metadata_json||'{}')
 // A first message can wait its turn. A mark set meanwhile stops it.
 if(!prior&&conversation.operator_ticket_message&&(conversation.do_not_write_at>Number(message.created_at)||['is_erasing','is_erased','is_deleted','is_blocked'].some(key=>flags[key])||flags.portal_notification_emails===0)){
  const now=Date.now()
  await env.DB.prepare("INSERT OR IGNORE INTO email_deliveries VALUES(?,?,?,?,?,'failed',NULL,?,?,?)").bind(deliveryId,actor.projectId,'','','consent-refused','Requester unavailable or email notices disabled',now,now).run()
  return {id:null,state:'consent_refused'}
 }
 const settings=data[3].results[0]
 if(settings?.is_enabled===0)return {state:'disabled'}
 const contacts=data[4].results as NotificationContact[]
 const sender=senderId?(message.actor_role==='contact'
   ?contacts.find(contact=>contact.id===senderId)||data[5]?.results[0]
   // API messages and an office's own answers name no teammate.
   :data[5]?.results[0]?.id?data[5].results[0]:undefined):undefined
 const recipientRole=observed.source_kind??message.actor_role
 const selected=messageNotificationRecipients(contacts,sender,recipientRole,message.actor_role==='contact'?senderId:undefined)
 // Whoever a teammate's own mail was addressed to already has the answer (inbound-service.ts).
 // So have the readers of an answer the first sync of a mailbox finds, or that the office wrote in the mailbox itself.
 const ownMail=JSON.parse(data[5]?.results[0]?.own_mail||'{}'),direct=new Set<string>(ownMail.copied||[])
 const recipients=selected.recipients.filter(person=>!ownMail.old&&!direct.has(person.id)),state=selected.recipients.length&&!recipients.length?'sent_directly':selected.state
 if(!observed.authorized||observed.source_kind&&observed.recipient_digest!==await notificationRecipientDigest(conversation.channel,recipients)){
  const reason=!observed.work_id?audienceUnknown:observed.authorized?agentRecipientsChanged:audienceChanged
  if(prior){await endMailHolds(env,deliveryId,reason,{action:'email.recipients_changed',outcome:'refused',detail:{reason:'recipient_changed'}});await settleHeldSchedule(env,message.id).run();return recorded(env,deliveryId)}
  const now=Date.now()
  await env.DB.prepare("INSERT OR IGNORE INTO email_deliveries VALUES(?,?,'','','consent-refused','failed',NULL,?,?,?)").bind(deliveryId,actor.projectId,reason,now,now).run()
  return {id:null,state:'consent_refused'}
 }
 if(!recipients.length){
  if(message.actor_role!=='contact')await env.DB.prepare("UPDATE notification_publications SET disposition=? WHERE kind='message' AND work_id=? AND project_id=? AND disposition IS NULL").bind(state,message.id,actor.projectId).run()
  return operatorActivity||{state}
 }
 const {omitted,...content}=await renderConversationEmail(env,{projectId:actor.projectId,conversationId:conversation.id,messages:[message]})
 const authorization=observed.source_kind?{[businessReplyMail]:{messageId:String(message.id),recipientDigest:String(observed.recipient_digest),...(observed.mail_digest?{mailDigest:String(observed.mail_digest)}:{})}}:{}
 const inputs:EmailInput[]=await Promise.all(recipients.map(async(recipient,index)=>{const route=()=>recipientReplyAddress(env,settings.inbound_address,actor.projectId,conversation.id,recipient.email);
  // An approved mail says whether it can be answered. A name server that did not reply is asked once more before that may change.
  const replyTo=settings?await route()??(observed.mail_digest?await route():undefined):undefined;return {...(replyTo?content:await withChatReplyNotice(env,actor.projectId,content)),...authorization,[publicationMail]:{...publication,contactId:recipient.id,destination:recipient.destination},replyTo,projectId:actor.projectId,to:recipient.email,subject:plainSubject,headers:loopSuppressionHeaders(message),idempotencyKey:index===0?deliveryId:`${deliveryId}:contact:${recipient.id}`}}))
 if(prior){await resendHeldSchedule(env,message.id).run();await resendHeldEmails(env,inputs);await settleHeldSchedule(env,message.id).run();return recorded(env,deliveryId)}
 try{return outcome(await sendEmails(env,inputs,defer,true))}
 catch(error){const existing=await recorded(env,deliveryId);if(existing)return existing;throw error}
}
/** The mail of an AI answer that a Stop or Pause withheld goes out after Resume while that answer is still the last word:
 * its message is delivered again as if for the first time. */
export async function takeUpAiMail(env:Env,projectId:string,at:number){
 const held=`SELECT m.id FROM email_deliveries d JOIN messages m ON 'message:'||m.id||':notification'=d.id AND m.project_id=d.project_id JOIN conversations c ON c.id=m.conversation_id
  WHERE d.project_id=? AND d.state='failed' AND d.error='${aiMailStopped}' AND d.created_at>=? AND c.resolved_at IS NULL AND NOT EXISTS(SELECT 1 FROM messages later WHERE later.conversation_id=c.id AND later.actor_role<>'system' AND later.revision>m.revision)`
 const {results}=await env.DB.prepare(`${held} LIMIT 40`).bind(projectId,at).all<{id:string}>()
 if(!results.length)return
 const ids=JSON.stringify(results.map(row=>row.id))
 await env.DB.batch([
  env.DB.prepare(`UPDATE conversation_outbox SET delivered_at=NULL WHERE message_id IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM email_deliveries d WHERE d.id='message:'||message_id||':notification' AND d.error='${aiMailStopped}')`).bind(ids),
  env.DB.prepare(`DELETE FROM email_deliveries WHERE id IN (SELECT 'message:'||value||':notification' FROM json_each(?)) AND error='${aiMailStopped}'`).bind(ids),
 ])
}

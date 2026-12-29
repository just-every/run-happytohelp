import {reviewNotice} from '../../workflows/change-notice'
import {audienceChanged,publicationMail,publicationSql} from '../notification-publication'
import {noticeAllowedSql} from './control'
import {asksForNoMoreMail} from '../../customers/asks-no-mail'
import {laterAnswerSql} from '../agent-answers'
import {selectedTriggerSql} from './inspection'
import {notificationTemplateContext} from './context'
import type {Env} from '../../../platform/env'
import {emailConfigured,sendEmails,type EmailInput} from '../email'
import {mailboxMode} from '../mailboxes/mode'
import type {MailboxRow} from '../mailboxes/types'
import {loopSuppressionHeaders} from '../notification-delivery'
import {recipientReplyAddress} from '../email-reply-address'
import {customerNoticeAddress,notificationRecipients,type NotificationContact} from '../notification-recipients'
import {notificationContactsSql,noticeParticipantProofSql} from '../notification-contacts'
import {consumedReplyGrantSql} from '../notice-address-proof'
import type {TicketNotificationEvent} from '../triggers'
import {notificationTicket,notificationTicketSql} from './eligibility'
import {defaultTriggers,renderNotificationTemplate} from './templates'
import {legacyWorkflowNotice,type LegacyNotice} from '../legacy-workflow-mail'
import {delegatedNoticeMail,noticeAssertions,type DelegatedNoticeMail} from '../delegated-notice-mail'

/** Whether the request `?` already has a public answer, from staff, an agent or AI. "We will get back to you" is then untrue.
 * An answer whose email failed did not reach the customer, so the receipt still goes. */
const requestAnsweredSql=`EXISTS(SELECT 1 FROM messages request WHERE request.id=? AND ${laterAnswerSql('request')})`

export async function customerTicketNotification(env:Env,event:TicketNotificationEvent & {publicationId?:string;[legacyWorkflowNotice]?:LegacyNotice;delegated?:DelegatedNoticeMail;claimEvent?:string;template?:{subject:string;body:string};guard?:{sql:string;params:unknown[]}}){
 const claimEvent=event.claimEvent??event.event
 const id=`ticket-notice:${event.projectId}:${event.conversationId}:${claimEvent}`
 const prior=await env.DB.prepare('SELECT state,outcome_json FROM notification_trigger_claims WHERE id=?').bind(id).first<any>()
 if(prior)return {state:prior.state,outcome:JSON.parse(prior.outcome_json)}
 const ticket=await notificationTicket(env,event.projectId,event.conversationId)
 if(!ticket||event.event==='ticket_solved'&&!['solved','closed'].includes(ticket.status_category))return {state:'suppressed'}
 // Acknowledgement belongs to the ticket's first customer message, never to empty widget admission.
 const receipt=!event.template&&event.event==='request_received'
 if(receipt){
  const first=await env.DB.prepare(`SELECT id,${requestAnsweredSql} answered FROM messages WHERE conversation_id=? AND project_id=? AND actor_role='contact' ORDER BY revision,id LIMIT 1`).bind(event.eventId,ticket.id,event.projectId).first<{id:string;answered:number}>()
  if(first?.id!==event.eventId)return {state:'not_new_request'}
  // Somebody already wrote to the customer from a mail program: in the mailbox itself, or with the office in copy.
  if(await env.DB.prepare(`SELECT 1 FROM messages m JOIN conversations c ON c.id=m.conversation_id JOIN inbound_emails i ON i.project_id=m.project_id AND i.local_id=m.local_id WHERE m.conversation_id=? AND m.project_id=? AND m.actor_role='operator'
   AND (json_extract(i.evidence_json,'$.sent')=1 OR c.contact_id IN (SELECT value FROM json_each(i.evidence_json,'$.copied'))) LIMIT 1`).bind(ticket.id,event.projectId).first())return {state:'not_new_request'}
  // Mail that was already in the Inbox when live mail was turned on or backfilled is old news to its sender.
  if(await env.DB.prepare("SELECT 1 FROM customer_turns WHERE message_id=? AND project_id=? AND origin='mailbox_history'").bind(first.id,event.projectId).first())return {state:'not_new_request'}
  if(first.answered)return {state:'already_answered'}
 }
 // Their latest words asking for no more mail stop the receipt and solved notices before anybody marks them.
 if(!event.template){
  const latest=await env.DB.prepare("SELECT content FROM messages WHERE conversation_id=? AND project_id=? AND actor_role='contact' ORDER BY revision DESC,id DESC LIMIT 1").bind(ticket.id,event.projectId).first<{content:string}>()
  if(asksForNoMoreMail(latest?.content)||asksForNoMoreMail(ticket.subject))return {state:'held'}
 }
 // The workflow action key owns deduplication. Only its source journal
 // message owns the publication, even when a later edit kept the revision.
 const source=event.template?event.publicationId:event.event==='request_received'?event.eventId:undefined
 // A message event with a missing/mismatched journal reference carries
 // an empty ID. Only non-message actions have no publication to check.
 const publication=source!=null?{messageId:source,conversationId:event.conversationId}:undefined
 const authorized=publication?publicationSql(event.projectId,publication):'1'
 const scope=[event.projectId,event.event,ticket.notification_channel,ticket.brand_id??event.projectId]
 const allowed=noticeAllowedSql(event.event==='request_received'),identity=[event.projectId,event.projectId,ticket.id]
 const custom=event.template?null:await env.DB.prepare(`SELECT * FROM (SELECT 1) LEFT JOIN (${selectedTriggerSql}) ON true WHERE ${allowed}`).bind(...scope,...identity).first<any>()
 if(!event.template&&!custom)return {state:'held'}
 const trigger=event.template?{...event.template,enabled:1,expected_reply_time:event.expectedReplyTime}:custom?.event?custom:defaultTriggers.find(t=>t.event===event.event)!
 if(!trigger.enabled)return {state:'disabled'}
 if(!emailConfigured(env))return {state:'not_configured'}
 const settings=await env.DB.prepare('SELECT inbound_address,is_enabled FROM email_settings WHERE project_id=?').bind(event.projectId).first<any>()
 if(settings?.is_enabled===0)return {state:'disabled'}
 const [proof,contacts]=await env.DB.batch<NotificationContact>([
  env.DB.prepare(`SELECT 1 WHERE ${authorized}`),
  env.DB.prepare(`${notificationContactsSql} WHERE c.id=? AND c.project_id=? AND notice_eligible=1 ORDER BY ct.id=c.contact_id DESC,ct.id`)
 .bind(ticket.id,event.projectId)])
 const stop=async()=>{
  await env.DB.prepare("INSERT OR IGNORE INTO notification_trigger_claims(id,project_id,conversation_id,event,state,created_at) VALUES(?,?,?,?,'recipient_changed',?)")
   .bind(id,event.projectId,ticket.id,claimEvent,Date.now()).run()
  return {state:'recipient_changed'}
 }
 if(!proof.results.length)return stop()
 const {recipients,state:audience}=notificationRecipients(contacts.results,undefined,undefined,contact=>customerNoticeAddress(contact,ticket.channel==='widget'?ticket.contact_id:undefined))
 const change=event[legacyWorkflowNotice]
 if(typeof change==='object'&&(recipients.length!==change.recipients.length||
  recipients.some(({id,email},i)=>id!==change.recipients[i].id||email!==change.recipients[i].email)))return stop()
 if(!recipients.length)return {state:audience}
 // A ticket that came in through a connected mailbox takes the customer's answer there, and its receipt and solved
 // notices leave from there too, as teammates' replies do. A rule's own mail keeps the workspace's sender.
 const connected=ticket.mailbox_id?await env.DB.prepare("SELECT id,address,provider,cursor_json FROM mailbox_connections WHERE id=? AND project_id=? AND status='connected'").bind(ticket.mailbox_id,event.projectId).first<MailboxRow>():null
 const mailboxId=!event.template&&connected&&connected.provider!=='forwarding'&&mailboxMode(connected)==='live'?connected.id:undefined
 const receivedAt=connected?.address||settings?.inbound_address
 const context=await notificationTemplateContext(env,ticket,{expectedReplyTime:event.expectedReplyTime??trigger.expected_reply_time,actorId:event.actorId,customer:true})
 let inputs:EmailInput[]
 try{
  const subject=renderNotificationTemplate(trigger.subject,context),text=renderNotificationTemplate(trigger.body,context)
  if(event.delegated){
   const expected=event.delegated.effect
   if(expected.text!==text||expected.subject!==subject||recipients.length!==expected.recipients.length||
    recipients.some((person,index)=>person.id!==expected.recipients[index].id||person.email!==expected.recipients[index].email))return {state:'cancelled'}
  }
  inputs=await Promise.all(recipients.map(async(recipient,index)=>({[publicationMail]:publication?{...publication,contactId:recipient.id,destination:'notice'}:undefined,[legacyWorkflowNotice]:event[legacyWorkflowNotice],...(event.delegated?{[delegatedNoticeMail]:event.delegated}:{}),projectId:event.projectId,mailboxId,to:recipient.email,subject,text,headers:loopSuppressionHeaders({}),replyTo:receivedAt?await recipientReplyAddress(env,receivedAt,event.projectId,ticket.id,recipient.email):undefined,idempotencyKey:index===0?id:`${id}:contact:${recipient.id}`})))
 }catch(error){
  const message=error instanceof Error?error.message:'Invalid notification template'
  await env.DB.prepare("INSERT OR IGNORE INTO notification_trigger_claims(id,project_id,conversation_id,event,state,outcome_json,created_at) VALUES(?,?,?,?,'template_error',?,?)").bind(id,event.projectId,ticket.id,claimEvent,JSON.stringify({error:message}),Date.now()).run()
  return {state:'template_error',error:message}
 }
 // This fence owns the complete immutable recipient set, including development suppression.
 // Recheck the overlay, winning template, routing and that nobody has answered in the same statement
 // as the once-per-ticket claim. Explicit workflow actions have their own guard.
 const automatic=event.template?null:{
  sql:`${allowed} AND NOT EXISTS(SELECT 1 FROM email_settings WHERE project_id=? AND is_enabled=0)
   AND EXISTS(SELECT 1 FROM (SELECT 1) LEFT JOIN (${selectedTriggerSql}) ON true
    WHERE event IS ? AND enabled IS ? AND subject IS ? AND body IS ? AND expected_reply_time IS ?)
   ${receipt?`AND NOT ${requestAnsweredSql}`:''}`,
  params:[...identity,event.projectId,...scope,custom.event,custom.enabled,custom.subject,custom.body,custom.expected_reply_time,...(receipt?[event.eventId]:[])]
 }
 const snapshot=contacts.results.filter(contact=>recipients.some(r=>r.id===contact.id))
 const bound=event.delegated
 const claim=bound?(await env.DB.batch([
  env.DB.prepare(`INSERT OR IGNORE INTO notification_trigger_claims(id,project_id,conversation_id,event,state,outcome_json,created_at)
   VALUES(?,?,?,?,'claimed',?,?)`).bind(id,event.projectId,ticket.id,claimEvent,JSON.stringify({recipients:recipients.map(r=>r.email)}),Date.now()),
  ...noticeAssertions(env,bound),
 ]))[0]:await env.DB.prepare(`INSERT OR IGNORE INTO notification_trigger_claims(id,project_id,conversation_id,event,state,outcome_json,created_at)
 SELECT ?,?,?,?,'claimed',?,? WHERE ${authorized} AND EXISTS(SELECT 1 FROM (${notificationTicketSql}) eligible ${automatic?'WHERE notification_channel=? AND coalesce(brand_id,project_id)=?':''})
 ${automatic?'AND '+automatic.sql:''}
 ${event.guard?'AND EXISTS(SELECT 1 FROM conversations c WHERE c.id=? AND c.project_id=? AND ('+event.guard.sql+'))':''}
 AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM contacts current
 WHERE current.id=json_extract(j.value,'$.id') AND current.project_id=? AND current.email IS json_extract(j.value,'$.email')
 AND current.metadata_json IS json_extract(j.value,'$.metadata_json')
 AND current.is_verified IS json_extract(j.value,'$.is_verified') AND current.external_id IS json_extract(j.value,'$.external_id')
 AND (json_extract(j.value,'$.notice_grant_proven')!=1 OR ${consumedReplyGrantSql('current','?')})
 AND (current.id=? OR EXISTS(SELECT 1 FROM conversation_participants cp WHERE cp.conversation_id=? AND cp.contact_id=current.id AND ${noticeParticipantProofSql('current','cp')}))))`)
 .bind(id,event.projectId,ticket.id,claimEvent,JSON.stringify({recipients:recipients.map(r=>r.id)}),Date.now(),ticket.id,event.projectId,...(automatic?[...scope.slice(2),...automatic.params]:[]),...(event.guard?[ticket.id,event.projectId,...event.guard.params]:[]),JSON.stringify(snapshot),event.projectId,ticket.id,ticket.contact_id,ticket.id).run()
 if(!claim.meta.changes){const saved=await env.DB.prepare('SELECT state,outcome_json FROM notification_trigger_claims WHERE id=?').bind(id).first<any>();if(saved)return {state:saved.state,outcome:JSON.parse(saved.outcome_json)}
  if(publication&&!await env.DB.prepare(`SELECT 1 WHERE ${authorized}`).first())return stop()
  if(receipt&&await env.DB.prepare(`SELECT 1 WHERE ${requestAnsweredSql}`).bind(event.eventId).first())return {state:'already_answered'}
  return {state:'cancelled'}}
 try{
  const outcomes=await sendEmails(env,inputs)
  const failed=outcomes.some(row=>row.state==='failed')
  const changed=failed&&(publication||typeof change==='object')&&await env.DB.prepare(`SELECT 1 FROM email_deliveries WHERE project_id=?
   AND (id=? OR substr(id,1,?)=?) AND state='failed' AND error=?`).bind(event.projectId,id,id.length+1,id+':',typeof change==='object'?reviewNotice:audienceChanged).first()
  const state=outcomes.some(row=>['sending','uncertain'].includes(row.state))?'uncertain':changed?'recipient_changed':
   failed?'failed':outcomes.every(row=>row.state==='suppressed')?'suppressed':'complete'
  await env.DB.prepare('UPDATE notification_trigger_claims SET state=?,outcome_json=? WHERE id=?').bind(state,JSON.stringify({deliveries:outcomes.map(({state})=>({state}))}),id).run()
  return {state,deliveries:outcomes}
 }catch(error){
  const deliveries=await env.DB.prepare('SELECT state FROM email_deliveries WHERE id=? OR substr(id,1,?)=?').bind(id,id.length+1,id+':').all()
  await env.DB.prepare("UPDATE notification_trigger_claims SET state='uncertain',outcome_json=? WHERE id=?").bind(JSON.stringify({deliveries:deliveries.results,error:error instanceof Error?error.message:'Delivery outcome unknown'}),id).run()
  return {state:'uncertain'}
 }
}

import {publicationMail} from './notification-publication'
import {rerMail} from './rer-mail-contract'
import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import type {EmailInput} from './email'
import {emailThreadingStatements,nativeThreadSubject,recipientThreadPrior} from './email-threading'
import {recipientReplyAddress} from './email-reply-address'
import {selectedEmailProvider} from './email-config'
import {typedRequesterSql} from './inbound-authority'

// Internal preparation metadata stays outside the serialized delivery identity.
export const operatorTicketMessage=Symbol('operator ticket first message')

/** R4 owns notification triggers. R6 enriches their existing immutable mail
 * command at the delivery boundary, shared by every notification caller. */
export async function prepareConversationEmail(env:Env,input:EmailInput):Promise<EmailInput>{
 const match=/^message:([^:]+):notification(?::|$)/.exec(input.idempotencyKey)
 if(!match||!input.projectId)return input
 const row=await env.DB.prepare(`SELECT c.id conversation_id,c.subject,c.mailbox_id conversation_mailbox,m.actor_id,m.actor_role,o.mailbox_id,o.from_address,o.to_address,o.agent_id,o.cc_json,o.bcc_json,
  a.source_kind,json_extract(agent.result_json,'$.notification_subject_digest') authorized_subject_digest,
  EXISTS(SELECT 1 FROM contacts ct WHERE ct.id=c.contact_id AND ct.project_id=c.project_id AND lower(ct.email)=lower(?) AND ${typedRequesterSql('ct','c.id')}) typed_address,
  EXISTS(SELECT 1 FROM operator_ticket_commands cmd WHERE cmd.project_id=m.project_id AND cmd.conversation_id=m.conversation_id AND cmd.local_id=m.local_id) operator_ticket_message
  FROM messages m JOIN conversations c ON c.id=m.conversation_id AND c.project_id=m.project_id
  LEFT JOIN email_message_options o ON o.project_id=m.project_id AND o.conversation_id=m.conversation_id AND o.local_id=m.local_id AND o.agent_id=m.actor_id AND m.actor_role NOT IN ('contact','ai')
  LEFT JOIN message_authorship a ON a.message_id=m.id AND a.project_id=m.project_id AND a.source_kind='business-agent'
  LEFT JOIN h2h_agent_operations agent ON agent.id=a.source_id AND agent.project_id=m.project_id
  WHERE m.id=? AND m.project_id=? AND m.erased_at IS NULL`).bind(input.to,match[1],input.projectId).first<any>()
 if(!row)return input
 const messageId=`<h2h.${await hashToken(input.idempotencyKey)}@happytohelp.invalid>`
 const primary=input.idempotencyKey===`message:${match[1]}:notification`
 const selectedMailbox=row.mailbox_id||row.conversation_mailbox||undefined,to=primary&&!row.source_kind&&row.to_address?row.to_address:input.to
 const prior=await recipientThreadPrior(env,{projectId:input.projectId,conversationId:row.conversation_id,messageId:match[1],recipient:to})
 const mailbox=selectedMailbox?await env.DB.prepare("SELECT address,provider FROM mailbox_connections WHERE id=? AND project_id=? AND status='connected'").bind(selectedMailbox,input.projectId).first<{address:string;provider:string}>():null
 const managed=rerMail(env)&&!selectedMailbox
 // Cloudflare Email Sending replaces every Message-ID (email-provider.ts) and returns none, so one of ours carried
 // there never reaches the customer: send none and record none, and the next reply still names the customer's mail.
 const ownMessageId=!managed&&(Boolean(mailbox&&mailbox.provider!=='forwarding')||selectedEmailProvider(env)!=='cloudflare')
 const receiving=managed?await env.DB.prepare('SELECT inbound_address FROM email_settings WHERE project_id=? AND is_enabled=1').bind(input.projectId).first<{inbound_address:string}>():null
 const replyTo=mailbox?await recipientReplyAddress(env,mailbox.address,input.projectId,row.conversation_id,to):managed?await recipientReplyAddress(env,receiving?.inbound_address,input.projectId,row.conversation_id,to):input.replyTo
 const headers={...input.headers,...(ownMessageId?{'Message-ID':messageId}:{}),...(prior?{'In-Reply-To':prior,References:prior}:{})}
 await env.DB.batch(emailThreadingStatements(env,{projectId:input.projectId,conversationId:row.conversation_id,keys:[...(ownMessageId?[{kind:'message_id' as const,value:messageId,source:'native',sourceRef:input.idempotencyKey}]:[]),{kind:'subject_token',value:`h2h:${row.conversation_id}`,source:'native',sourceRef:match[1]}],createdAt:Date.now()}))
 // Customer-authored fan-out keeps its generic subject: an arbitrary incoming
 // subject must not be propagated to unproven CC participants (R4's notices).
 // A subject edited after a Business reply committed did not receive approval.
 // Nor does a mailbox somebody only typed into a form see what that form said,
 // until it answers: the person who reads it may be a stranger.
 const subject=row.source_kind&&(row.typed_address||row.authorized_subject_digest!==await hashToken(row.subject))?input.subject:row.subject||input.subject
 const slot=input[publicationMail]
 return {...input,...(slot&&primary&&row.to_address&&!row.source_kind?{[publicationMail]:{...slot,destination:'explicit'}}:{}),[operatorTicketMessage]:Boolean(row.operator_ticket_message),to,replyTo,subject:row.actor_role==='contact'?input.subject:nativeThreadSubject(subject,row.conversation_id),headers,
  mailboxId:row.mailbox_id||row.conversation_mailbox||undefined,agentId:row.agent_id||(row.actor_role!=='contact'&&row.actor_role!=='ai'?row.actor_id:undefined),fromAddress:row.from_address||undefined,
  ...(primary&&!row.source_kind?{cc:row.cc_json?JSON.parse(row.cc_json):[],bcc:row.bcc_json?JSON.parse(row.bcc_json):[]}:{})}
}

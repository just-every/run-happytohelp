import {displayName} from '../integrations/workspace-sender'
import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {canonical} from '../../vendor/agent-base/modules/agent-door/policy/document'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/errors'
import {notificationContextValues} from '../integrations/triggers/context'
import {renderNotificationTemplate} from '../integrations/triggers/templates'
import {notificationRecipients,customerNoticeAddress,type NotificationContact} from '../integrations/notification-recipients'
import {mailbox} from '../integrations/inbound-routing'
import {previewReplyAddress} from '../integrations/email-reply-address'
import {reviewedNoticeProvider} from '../integrations/email-config'
import {planCanonicaliseFields} from '../knowledge/canonicaliser'
import {referenceIds} from '../knowledge/reference-store'
import {noticeInputsSql} from './notify-inputs'
import {customerNoticeKind,workflowNoticeTemplate} from './notify-template'

export interface NoticeEffect {
 kind:string;subject:string;text:string;provider:'resend';from:string
 recipients:{id:string;email:string;replyTo:string|null;replyDigest:string|null}[]
}
export const digestNotice=(notice:NoticeEffect)=>hashToken(canonical(notice))

type NoticeInput={projectId:string;conversationId:string;kind:string;message?:string;ticket?:{priority?:string|null;subject?:string}}
/** The one literal notice a workflow would mail now: its words, sender and proven customer recipients. */
export async function renderWorkflowNotice(env:Env,input:NoticeInput){
 const {projectId,conversationId,kind}=input
 const params=[conversationId,projectId]
 const row=await env.DB.prepare(noticeInputsSql).bind(...params).first<{facts:string}>()
 const provider=reviewedNoticeProvider(env)
 if(!row||!customerNoticeKind(kind)||!provider)throw new ToolRefusal('notice_evidence_unavailable')
 const facts=JSON.parse(row.facts),settings=facts.settings
 if(settings?.is_enabled===0||kind==='solved'&&!['solved','closed'].includes(facts.status_category))throw new ToolRefusal('notice_evidence_unavailable')
 const contacts=facts.contacts as NotificationContact[],primary=contacts.find(c=>c.id===facts.contact_id)
 if(!primary)throw new ToolRefusal('notice_evidence_unavailable')
 const {recipients}=notificationRecipients(contacts.filter(c=>c.notice_eligible===1),undefined,undefined,c=>customerNoticeAddress(c,facts.channel==='widget'?facts.contact_id:undefined))
 if(!recipients.length)throw new ToolRefusal('notice_audience_unavailable')
 const ticket={...facts,priority:input.ticket?.priority??facts.priority,subject:input.ticket?.subject??facts.subject}
 const context=notificationContextValues(env,ticket,{customer:true},JSON.parse(primary.metadata_json||'{}'),primary.email??undefined,facts.fields,facts.assignee)
 const template=workflowNoticeTemplate(kind,input.message)
 const subject=renderNotificationTemplate(template.subject,context),text=renderNotificationTemplate(template.body,context)
 // The ordinary mail renderer can substitute recipient-specific knowledge content.
 // This surface binds one literal text for everyone and plans without any write.
 const preview=await planCanonicaliseFields(env,projectId,{subject,text})
 if(preview.value.subject!==subject||preview.value.text!==text||referenceIds(JSON.stringify(preview.value)).length)
  throw new ToolRefusal('notice_evidence_unavailable')
 const fromAddress=settings?.from_address||String(env.EMAIL_FROM||'')
 if(!fromAddress)throw new ToolRefusal('notice_evidence_unavailable')
 const from=settings?.from_name?`${displayName(settings.from_name)} <${fromAddress.match(/<([^>]+)>/)?.[1]||fromAddress}>`:fromAddress
 return {kind,subject,text,from,provider,recipients,settings,facts:row.facts}
}
export async function prepareWorkflowNotice(env:Env,input:NoticeInput){
 const {projectId,conversationId}=input,params=[conversationId,projectId]
 const {kind,subject,text,from,provider,recipients,settings,facts}=await renderWorkflowNotice(env,input)
 const fromAddress=settings?.from_address||String(env.EMAIL_FROM||'')
 const effect:NoticeEffect={kind,subject,text,from,provider,
  recipients:await Promise.all(recipients.map(async recipient=>{
   const reply=await previewReplyAddress(env,settings?.inbound_address,projectId,conversationId,recipient.email,true)
   return {...recipient,replyTo:mailbox(reply?settings.inbound_address:fromAddress),replyDigest:reply?await hashToken(reply.address):null}
  }))}
 return {effect,guard:{sql:`(${noticeInputsSql})=?`,params:[...params,facts]}}
}

import {publicationMail,type PublicationSlot} from './notification-publication'
import {claimEmailBatch,claimSubmission,PublicationStopped} from './notification-claim'
import {canonicaliseMail,mailClaimSql,renderMail} from '../knowledge/mail-door'
import {notificationFetch,notificationSendSignal,withNotificationSendWindow} from './email-send-window'
import {enforceRateLimit,RateLimitExceeded} from '../../platform/rate-limits'
import {rerMail} from './rer-mail-contract'
import {sendRerMail,RerMailFailure} from './rer-mail'
import {holdRerMail,claimRerMailHold} from './rer-mail-hold'
import {ProviderMailRefused,providerRefusedForNow,holdProviderMail,claimProviderHold,settleProviderTry} from './provider-mail-hold'
import {hashToken} from '../../platform/auth'
import {localMailOrigin} from '../../edition/local-mail/configuration'
import {sendDevelopment} from '../../edition/local-mail/sender.mjs'
import {emailMode,emailExplicitlyOff} from './email-provider'
import type {Env} from '../../platform/env'
import {emailConfigured, emailOffMessage, providerRequest, providerReceipt, selectedEmailProvider, sendGridDelivery, providerMessage, validateEmailInput} from './email-provider'
import {SendGridSendError} from '../../vendor/base/modules/sendgrid-email/src/sender'
export {emailConfigured,emailOffMessage} from './email-provider'
import {HTTPException} from 'hono/http-exception'
import {demoEffect} from '../../vendor/base/modules/demo/index.mjs'
import {prepareConversationEmail,operatorTicketMessage} from './email-preparation'
import {sendViaMailbox} from './mailboxes/send'
import {mailAsItLeaves,mailChanged,mailDigest,senderFor} from './email-sender'
import {auditStatement} from '../audit/record'
import {mailboxForDelivery} from './mailboxes/store'
import {legacyWorkflowFetch,legacyWorkflowNotice,type LegacyNotice} from './legacy-workflow-mail'
import {claimDelegatedDelivery,delegatedNoticeMail,type DelegatedNoticeMail} from './delegated-notice-mail'
import {businessReplyMail,type BusinessReplyMail} from './business-reply-mail'
import {hasNoticeRoom} from './notice-room'

/** `headers` are extra message headers (loop suppression on notifications); like every
 * other field they are part of the delivery identity. */
export interface EmailAttachment {filename:string;content:string;contentType:string;contentId?:string}
export interface EmailInput {[publicationMail]?:PublicationSlot;[legacyWorkflowNotice]?:LegacyNotice;[delegatedNoticeMail]?:DelegatedNoticeMail;[operatorTicketMessage]?:boolean;[businessReplyMail]?:BusinessReplyMail;to:string;cc?:readonly string[];bcc?:readonly string[];mailboxId?:string;agentId?:string;fromAddress?:string;subject:string;text:string;html?:string;attachments?:readonly EmailAttachment[];projectId?:string;idempotencyKey:string;replyTo?:string;headers?:Readonly<Record<string,string>>}
/** The host retains provider execution only after every sending claim is durable. */
export type DeferEmailDelivery=(delivery:Promise<unknown>)=>void
type DeliveryRow={state:string;provider_id:string|null;intent_hash:string}

export type EmailOutcome={id:string|null;state:string;recipient?:string;mode?:'local'}
const mayBeSent='The email may have been sent: the mail provider did not confirm it. Check whether it arrived before you send it again.'
async function updateDelivery(env:Env,id:string,state:'sent'|'failed'|'uncertain',error:string|null,providerId:string|null=null){
 await env.DB.prepare('UPDATE email_deliveries SET state=?,provider_id=coalesce(?,provider_id),error=?,updated_at=? WHERE id=?').bind(state,providerId,error,Date.now(),id).run()
}
async function sendThroughSelectedProvider(env:Env,input:EmailInput,from:string,hold?:{since?:number}):Promise<string|null|{resendId:string}>{
 if((input[legacyWorkflowNotice]||input[delegatedNoticeMail])&&input.mailboxId||input[delegatedNoticeMail]&&selectedEmailProvider(env)!=='resend'){
  await updateDelivery(env,input.idempotencyKey,'failed','Delegated notification transport is unavailable')
  throw new Error('Delegated notification transport is unavailable')
 }
 if(input.mailboxId&&input.projectId){
  const selected=await mailboxForDelivery(env,input.projectId,input.mailboxId)
  if(!selected){
   await updateDelivery(env,input.idempotencyKey,'failed','Mailbox is no longer connected')
   throw new HTTPException(409,{message:'Mailbox is no longer connected'})
  }
  const mailboxInput={...input,projectId:input.projectId,mailboxId:input.mailboxId}
  if(selected.provider!=='forwarding')try{return (await sendViaMailbox(env,mailboxInput,()=>claimSubmission(env,input))).id}catch(error){
   // The mailbox stores its own send before it asks its provider for anything. Without that row nothing left.
   if(!await env.DB.prepare('SELECT 1 FROM mailbox_sends WHERE id=?').bind(input.idempotencyKey).first())await updateDelivery(env,input.idempotencyKey,'failed','Connected mailbox could not send')
   throw error
  }
  const {text,html}=await mailAsItLeaves(env,input)
  input={...input,text,html:html||undefined}
 }
 const send=input[legacyWorkflowNotice]?legacyWorkflowFetch(env,input):notificationFetch
 if(rerMail(env))return sendRerMail(env,input,Boolean(hold),send)
 await claimSubmission(env,input)
 if(selectedEmailProvider(env)==='sendgrid'){
  const receipt=await sendGridDelivery(env,input,from,send)
  return receipt.providerMessageId
 }
 if(selectedEmailProvider(env)==='mailgun'&&!emailConfigured(env)){
  await updateDelivery(env,input.idempotencyKey,'failed','Mailgun sending configuration is unavailable')
  throw new HTTPException(503,{message:'Mailgun sending configuration is unavailable'})
 }
 const request=providerRequest(env,input,from)
 if(input[delegatedNoticeMail]){
  request[1].redirect='manual'
  await claimDelegatedDelivery(env,input,from)
 }
 const response=await send(...request)
 if((input[delegatedNoticeMail]||selectedEmailProvider(env)==='mailgun')&&response.status>=300&&response.status<400)throw new Error('Email provider redirect refused; delivery outcome unknown')
 const provider=selectedEmailProvider(env)
 if(hold&&providerRefusedForNow(provider,response.status))throw new ProviderMailRefused(response.status>=500)
 // Resend answers a second try with 409 while the first still runs there, or when it took the first with other content.
 const earlier=hold?.since!==undefined&&provider==='resend'&&response.status===409
 if(earlier&&(await response.json().catch(()=>null) as {name?:string}|null)?.name==='concurrent_idempotent_requests')throw new ProviderMailRefused(true)
 if(!response.ok){const unclear=response.status>=500||earlier;await updateDelivery(env,input.idempotencyKey,unclear?'uncertain':'failed',`Provider HTTP ${response.status}`);throw new HTTPException(502,{message:unclear?mayBeSent:'Email provider rejected delivery'})}
 const receipt=providerReceipt(env,await response.json(),input.to)
 if(!receipt.accepted){await updateDelivery(env,input.idempotencyKey,'failed','Recipient permanently rejected');throw new HTTPException(502,{message:'Email recipient permanently rejected'})}
 if(receipt.id&&selectedEmailProvider(env)==='resend'&&/^message:[^:]+:notification(:|$)/.test(input.idempotencyKey))return {resendId:receipt.id}
 return receipt.id
}
function sendGridFailure(error:unknown){
 if(!(error instanceof SendGridSendError))return null
 const failed=error.outcome==='rejected'||error.outcome==='rate_limited'
 return {state:failed?'failed' as const:'uncertain' as const,message:error.outcome==='rate_limited'?'Email provider rate limited delivery':failed?'Email provider rejected delivery':'Email delivery outcome unknown; reconcile before retrying'}
}
/** `hold` marks a command that outbox replay resends; `since` is the first
 * refusal instant of a held command being sent again. */
async function submitClaimed(env:Env,input:EmailInput,from:string,hold?:{since?:number}):Promise<EmailOutcome>{
 if(emailExplicitlyOff(env)){
  await updateDelivery(env,input.idempotencyKey,'failed',emailOffMessage)
  throw new HTTPException(503,{message:emailOffMessage})
 }
 try{
  const guard=await mailClaimSql(env,input),claimed=guard.prefix||guard.sql!=='1=1'?await env.DB.prepare(`${guard.prefix}UPDATE email_deliveries SET updated_at=? WHERE id=? AND state='sending' AND ${guard.sql} RETURNING id`).bind(...guard.params,Date.now(),input.idempotencyKey).all():undefined;if(claimed&&!claimed.results.length){await updateDelivery(env,input.idempotencyKey,'failed','Knowledge access changed; edit and resend for the current recipients');return {id:null,state:'failed'}}
  input=await renderMail(env,input)
  const approved=input[businessReplyMail]?.mailDigest
  // The sender already claimed for dispatch must also match the fresh approval check.
  const current=approved?await mailAsItLeaves(env,input):null
  if(approved&&current&&(current.from!==from||!approved.split(' ').includes(await mailDigest(current)))){
   await updateDelivery(env,input.idempotencyKey,'failed',mailChanged)
   await auditStatement(env.DB,{projectId:input.projectId!,category:'integration',action:'email.changed_after_approval',outcome:'refused',actor:{type:'system'},source:'system',target:{type:'email_delivery',id:input.idempotencyKey}}).run()
   return {id:null,state:'failed'}
  }
  // Only the durable delivery claimant takes rate capacity. Queue replay and
  // concurrent retries cannot charge or send the same first notice again.
  const first=/^message:([^:]+):notification$/.exec(input.idempotencyKey)
  // Preparation already identifies ordinary replies in its existing message read.
  // Only operator-created first messages need the live consent/rate lookup;
  // unrelated problem batches must retain their D1 request budget.
  if(first&&input.projectId&&input[operatorTicketMessage]!==false){
   const command=await env.DB.prepare(`SELECT ct.metadata_json FROM messages m
    JOIN operator_ticket_commands cmd ON cmd.project_id=m.project_id AND cmd.conversation_id=m.conversation_id AND cmd.local_id=m.local_id
    JOIN conversations c ON c.id=m.conversation_id AND c.project_id=m.project_id
    JOIN contacts ct ON ct.id=c.contact_id AND ct.project_id=c.project_id
    WHERE m.id=? AND m.project_id=?`).bind(first[1],input.projectId).first<{metadata_json:string}>()
   if(command){
    const flags=JSON.parse(command.metadata_json)
    if(['is_erasing','is_erased','is_deleted','is_blocked'].some(key=>flags[key])||flags.portal_notification_emails===0){
     await updateDelivery(env,input.idempotencyKey,'failed','Requester unavailable or email notices disabled')
     return {id:null,state:'failed'}
    }
    // A held first message had its place at its first try.
    try{if(hold?.since===undefined&&!hasNoticeRoom(env,first[1]))await enforceRateLimit(env,'outboundNoticesPerProjectMinute',input.projectId)}
    catch(error){
     if(!(error instanceof RateLimitExceeded))throw error
     await updateDelivery(env,input.idempotencyKey,'failed','Outbound notice rate limit reached; this notice was not sent. No automatic retry.')
     return {id:null,state:'failed'}
    }
   }
  }
  // In a demo copy the send is mocked: it completes with a provider id and nothing leaves.
  const receipt=await demoEffect(()=>sendThroughSelectedProvider(env,input,from,hold),()=>{
   if(input[delegatedNoticeMail])throw new Error('Delegated notification transport is unavailable')
   return `demo_${crypto.randomUUID()}`
  })
  const providerId=receipt&&typeof receipt==='object'?receipt.resendId:receipt
  if(receipt&&typeof receipt==='object'){
   await env.DB.batch([
    env.DB.prepare("UPDATE email_deliveries SET state='sent',provider_id=?,error=NULL,updated_at=? WHERE id=?").bind(providerId,Date.now(),input.idempotencyKey),
    env.DB.prepare('INSERT INTO resend_reply_receipts(delivery_id,provider_id) VALUES(?,?)').bind(input.idempotencyKey,providerId),
   ])
  }else await updateDelivery(env,input.idempotencyKey,'sent',null,providerId)
  return {id:providerId,state:'sent',...(emailMode(env)==='local'?{mode:'local' as const}:{})}
 }catch(error){
  if(error instanceof PublicationStopped)return {id:null,state:'failed'}
  if(input.mailboxId){
   const mailbox=await env.DB.prepare('SELECT state FROM mailbox_sends WHERE id=? AND project_id=? AND mailbox_id=?').bind(input.idempotencyKey,input.projectId??null,input.mailboxId).first<{state:string}>()
   if(mailbox?.state==='failed'){await updateDelivery(env,input.idempotencyKey,'failed','Connected mailbox rejected delivery');throw error}
  }
  if(error instanceof RerMailFailure&&error.state==='held'){
   notificationSendSignal()
   await holdRerMail(env,input,hold?.since??Date.now())
   throw new HTTPException(503,{message:error.message})
  }
  const limited=error instanceof SendGridSendError&&error.outcome==='rate_limited'
  if(hold&&(limited||error instanceof ProviderMailRefused)){
   notificationSendSignal()
   await holdProviderMail(env,input,{taken:error instanceof ProviderMailRefused&&error.taken})
   throw new HTTPException(503,{message:'Email provider refused delivery for now'})
  }
  const classified=error instanceof RerMailFailure&&error.state!=='held'?{state:error.state,message:error.message}:sendGridFailure(error)
  if(classified){
   // Some SDKs classify every fetch exception as uncertain. Keep a durable
   // refusal from the local legacy guard when it stopped before provider I/O.
   if(input[legacyWorkflowNotice])await env.DB.prepare("UPDATE email_deliveries SET state=?,error=?,updated_at=? WHERE id=? AND state='sending'").bind(classified.state,classified.message,Date.now(),input.idempotencyKey).run()
   else await updateDelivery(env,input.idempotencyKey,classified.state,classified.message)
   throw new HTTPException(classified.state==='failed'?502:503,{message:classified.message})
  }
  const lost=await env.DB.prepare("UPDATE email_deliveries SET state='uncertain',error='Delivery outcome unknown',updated_at=? WHERE id=? AND state='sending'").bind(Date.now(),input.idempotencyKey).run()
  throw lost.meta.changes&&!(error instanceof HTTPException)?new HTTPException(502,{message:mayBeSent,cause:error}):error
 }
}
async function suppressDevelopment(env:Env,input:EmailInput,from:string):Promise<EmailOutcome>{
 await sendDevelopment({provider:'development',mode:'development'},providerMessage(input,from))
 return {id:null,state:'suppressed',mode:'local'}
}
export async function sendEmail(env:Env,input:EmailInput,defer?:DeferEmailDelivery,holdable=false):Promise<EmailOutcome>{
 if(emailExplicitlyOff(env))throw new HTTPException(503,{message:emailOffMessage})
 input=await canonicaliseMail(env,await prepareConversationEmail(env,input))
 if(!input.mailboxId&&!emailConfigured(env))throw new HTTPException(503,{message:emailOffMessage})
 const from=await senderFor(env,input)
 validateEmailInput(input,from)
 if(localMailOrigin(env))return suppressDevelopment(env,await renderMail(env,input),from)
 const intentHash=await hashToken(JSON.stringify({...input,from}))
 const now=Date.now(),guard=await mailClaimSql(env,input),claimed=await env.DB.prepare(`${guard.prefix}INSERT OR IGNORE INTO email_deliveries SELECT ?,?,?,?,?,'sending',NULL,NULL,?,? WHERE ${guard.sql}`).bind(...guard.params,input.idempotencyKey,input.projectId||null,input.to,input.subject,intentHash,now,now).run()
 if(!claimed.meta.changes){
  // Only a missed claim needs a replay lookup. Keep first sends within the incident batch budget.
  const existing=await env.DB.prepare('SELECT state,provider_id,intent_hash FROM email_deliveries WHERE id=?').bind(input.idempotencyKey).first<DeliveryRow>()
  if(existing){
   if(existing.intent_hash!==intentHash)throw new HTTPException(409,{message:'Email command identity conflict'})
   if(existing.state==='sent')return {id:existing.provider_id,state:'sent',...(emailMode(env)==='local'?{mode:'local' as const}:{})}
   throw new HTTPException(409,{message:`Email delivery ${existing.state}; reconcile before retrying`})
  }
  if(input[businessReplyMail])throw new HTTPException(409,{message:'Business reply delivery is no longer authorized'})
  await env.DB.prepare("INSERT OR IGNORE INTO email_deliveries VALUES(?,?,?,?,?,'failed',NULL,'Knowledge access changed; edit and resend',?,?)").bind(input.idempotencyKey,input.projectId||null,input.to,input.subject,intentHash,now,now).run()
  throw new HTTPException(409,{message:'Knowledge access changed; edit and resend'})
 }
 const delivery=withNotificationSendWindow([input.idempotencyKey],now,()=>submitClaimed(env,input,from,holdable?{}:undefined))
 if(defer){defer(delivery);return {id:null,state:'sending'}}
 return delivery
}
/** Freeze the complete notification recipient set before any network effect. A
 * process lost after this transaction leaves sending outcomes for reconciliation,
 * never a partially reconstructed recipient list on automatic outbox replay. */
export async function sendEmails(env:Env,inputs:readonly EmailInput[],defer?:DeferEmailDelivery,holdable=false):Promise<EmailOutcome[]>{
 if(!inputs.length)return []
 if(emailExplicitlyOff(env))throw new HTTPException(503,{message:emailOffMessage})
 inputs=await Promise.all(inputs.map(async input=>canonicaliseMail(env,await prepareConversationEmail(env,input))))
 if(inputs.some(input=>!input.mailboxId)&&!emailConfigured(env))throw new HTTPException(503,{message:emailOffMessage})
 const prepared=await Promise.all(inputs.map(async input=>{const from=await senderFor(env,input);validateEmailInput(input,from);return {input,from,intentHash:await hashToken(JSON.stringify({...input,from}))}}))
 if(localMailOrigin(env))return Promise.all(prepared.map(async({input,from})=>{
  if(input[delegatedNoticeMail])throw new Error('Delegated notification transport is unavailable')
  return suppressDevelopment(env,await renderMail(env,input),from)
 }))
 const now=Date.now()
 if(!await claimEmailBatch(env,prepared,now))return prepared.map(()=>({state:'failed',id:null}))
 const submit=async({input,from}:typeof prepared[number])=>{
  try{return {...await submitClaimed(env,input,from,holdable?{}:undefined),recipient:input.to}}
  catch(error){
   const row=await env.DB.prepare('SELECT state,provider_id,recipient FROM email_deliveries WHERE id=?').bind(input.idempotencyKey).first<{state:string;provider_id:string|null;recipient:string}>()
   if(!row)throw error
   return {state:row.state,id:row.provider_id,recipient:row.recipient}
  }
 }
 const delivery=withNotificationSendWindow(prepared.map(({input})=>input.idempotencyKey),now,async()=>{
  const delegated=prepared[0].input[delegatedNoticeMail]
  const guarded=typeof prepared[0].input[legacyWorkflowNotice]==='object'
  if(!delegated&&!guarded&&!prepared[0].input[publicationMail])return Promise.all(prepared.map(submit))
  // Check each published copy in turn so an intervening change stops later copies.
  // A Stop or uncertain outcome on one recipient fences every subsequent one.
  const outcomes:EmailOutcome[]=[]
  for(const entry of prepared){
   if((delegated||guarded)&&outcomes.length&&outcomes[outcomes.length-1].state!=='sent'){
    await updateDelivery(env,entry.input.idempotencyKey,'failed','An earlier delegated delivery did not complete')
    outcomes.push({state:'failed',id:null,recipient:entry.input.to})
   }else outcomes.push(await submit(entry))
  }
  return outcomes
 })
 // A deferred acknowledgement represents the entire immutable recipient set.
 // No provider request starts until the all-or-nothing claim above commits.
 if(defer){defer(delivery);return prepared.map(({input})=>({id:null,state:'sending',recipient:input.to}))}
 return delivery
}
/** Replay resends each held command among `inputs` once: the same identity, and so
 * the same messageKey, to its recorded recipient. Nothing else is ever sent again. */
export async function resendHeldEmails(env:Env,inputs:readonly EmailInput[]){
 if(emailExplicitlyOff(env))return
 for(let input of inputs){
  try{
   input=await canonicaliseMail(env,await prepareConversationEmail(env,input))
   const from=await senderFor(env,input)
   validateEmailInput(input,from)
   const started=Date.now(),since=await claimRerMailHold(env,input)
   if(since!==null){await withNotificationSendWindow([input.idempotencyKey],started,()=>submitClaimed(env,input,from,{since}));continue}
   const first=await claimProviderHold(env,input)
   if(first===null)continue
   try{await withNotificationSendWindow([input.idempotencyKey],started,()=>submitClaimed(env,input,from,{since:first}))}
   finally{await settleProviderTry(env,input.idempotencyKey)}
  }catch{console.error('Held mail remains pending')}
 }
}

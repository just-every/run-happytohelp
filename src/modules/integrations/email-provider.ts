import {notificationFetch} from './email-send-window'
import {emailConfigured,selectedEmailProvider} from './email-config'
export {emailConfigured,emailExplicitlyOff,selectedEmailProvider,type EmailProvider} from './email-config'
import type {Env} from '../../platform/env'
import {localMailOrigin} from '../../edition/local-mail/configuration'
import type {EmailInput} from './email'
// @ts-expect-error The maintained Base adapter is JavaScript without declarations.
import {sendSendGrid} from '../../vendor/base/modules/mail/src/adapters/sendgrid/index.mjs'
import {SendGridSendError} from '../../vendor/base/modules/sendgrid-email/src/sender'
// @ts-expect-error The shared Base validator is JavaScript without declarations.
import {validateMessage} from '../../vendor/base/modules/mail/src/core/validation.mjs'

// @ts-expect-error Shared native configuration is JavaScript without declarations.
import {mailgunConfiguration} from './mailgun-configuration.mjs'

/** What every refusal says when no email provider is set up: the installation sends nothing. */
export const emailOffMessage='Outbound email is off for this installation, so nothing was sent. Turn it on by choosing an email provider and publishing the installation settings (docs/email).'
export function emailMode(env:Env):'local'|'remote'|'unavailable'{return emailConfigured(env)?localMailOrigin(env)?'local':'remote':'unavailable'}
/** What a visitor may be told about mail: none comes while the workspace's own mail switch is off. */
export const workspaceMailMode=(env:Env,enabled:number|null)=>enabled===0?'unavailable':emailMode(env)
function namedAddress(from:string){
 const named=from.match(/^(.*?)\s*<([^>]+)>$/)
 return named?{name:named[1].trim(),address:named[2]}:from
}
export function providerMessage(input:EmailInput,from:string){
 return {from,to:[input.to],...(input.cc?.length?{cc:[...input.cc]}:{}),...(input.bcc?.length?{bcc:[...input.bcc]}:{}),subject:input.subject,text:input.text,...(input.html?{html:input.html}:{}),...(input.replyTo?{replyTo:input.replyTo}:{}),...(input.headers?{headers:input.headers}:{}),...(input.attachments?.length?{attachments:input.attachments.map(file=>({filename:file.filename,contentType:file.contentType,content:Uint8Array.from(atob(file.content),char=>char.charCodeAt(0)),...(file.contentId?{contentId:file.contentId,disposition:'inline' as const}:{})}))}:{}),deliveryId:input.idempotencyKey}
}
export function validateEmailInput(input:EmailInput,from:string){
 if(new TextEncoder().encode(JSON.stringify(input)).byteLength>24*1024*1024)throw new Error('Email content exceeds the total size limit')
 validateMessage(providerMessage(input,from))
}
// Cloudflare Email Sending accepts In-Reply-To, References, Auto-Submitted and X-* headers but
// assigns Date and Message-ID itself and refuses the whole send (E_HEADER_NOT_ALLOWED) if either is
// supplied. A reply therefore threads through In-Reply-To/References and the reply address, not a Message-ID of ours.
// https://developers.cloudflare.com/email-service/reference/headers/
const cloudflareControlled=new Set(['message-id','date','mime-version','content-type','content-transfer-encoding','from','to','cc','bcc','subject','reply-to'])
function cloudflareHeaders(headers:EmailInput['headers']){
 return headers&&Object.fromEntries(Object.entries(headers).filter(([name])=>!cloudflareControlled.has(name.toLowerCase())))
}
export function providerRequest(env:Env,input:EmailInput,from:string):[string,RequestInit]{
 const provider=selectedEmailProvider(env)
 if(!provider||provider==='sendgrid'||provider==='rer')throw new Error('The selected provider has no HTTP message request adapter')
 if(provider==='mailgun'){
  const {key,domain,origin}=mailgunConfiguration(env),body=new FormData()
  body.set('from',from);body.set('to',input.to);body.set('subject',input.subject);body.set('text',input.text)
  for(const recipient of input.cc??[])body.append('cc',recipient)
  for(const recipient of input.bcc??[])body.append('bcc',recipient)
  if(input.html)body.set('html',input.html)
  for(const [name,value]of Object.entries({...input.headers,...(input.replyTo?{'Reply-To':input.replyTo}:{})}))body.set('h:'+name,value)
  for(const file of input.attachments??[]){
   const bytes=Uint8Array.from(atob(file.content),char=>char.charCodeAt(0))
   // Mailgun's inline Content-ID is the uploaded filename, matching the HTML cid.
   body.append(file.contentId?'inline':'attachment',new Blob([bytes],{type:file.contentType}),file.contentId||file.filename)
  }
  // Mailgun documents no message-send idempotency header. The durable native
  // delivery claim fences replays, including a lost response or missing receipt.
  return [origin+'/v3/'+domain+'/messages',{method:'POST',headers:{Authorization:'Basic '+btoa('api:'+key)},body,redirect:'manual',signal:AbortSignal.timeout(20000)}]
 }
 const cloudflare=provider==='cloudflare'
 const headers=cloudflare?cloudflareHeaders(input.headers):input.headers
 return [cloudflare?`https://api.cloudflare.com/client/v4/accounts/${env.EMAIL_ACCOUNT_ID}/email/sending/send`:'https://api.resend.com/emails',{
  method:'POST',headers:{Authorization:`Bearer ${env.EMAIL_API_KEY}`,'Content-Type':'application/json',...(!cloudflare?{'Idempotency-Key':input.idempotencyKey}:{})},
  body:JSON.stringify({from:cloudflare?namedAddress(from):from,to:[input.to],...(input.cc?.length?{cc:[...input.cc]}:{}),...(input.bcc?.length?{bcc:[...input.bcc]}:{}),subject:input.subject,text:input.text,...(input.html?{html:input.html}:{}),...(input.attachments?.length?{attachments:input.attachments.map(file=>cloudflare?{filename:file.filename,content:file.content,type:file.contentType,disposition:file.contentId?'inline':'attachment',...(file.contentId?{content_id:file.contentId}:{})}:{filename:file.filename,content:file.content,content_type:file.contentType,...(file.contentId?{content_id:file.contentId}:{})})}:{}),...(input.replyTo?{reply_to:input.replyTo}:{}),...(headers&&Object.keys(headers).length?{headers}:{})}),signal:AbortSignal.timeout(20000),
 }]
}
export async function sendGridDelivery(env:Env,input:EmailInput,from:string,send:typeof fetch=notificationFetch){
 const result=await sendSendGrid({provider:'sendgrid',mode:'production',apiKey:String(env.EMAIL_API_KEY)},providerMessage(input,from),{timeoutMilliseconds:20000,fetch:send})
 if(result.status==='accepted')return {providerMessageId:result.providerMessageId as string|null}
 throw new SendGridSendError(result.status==='rejected'?'rejected':result.status==='rate_limited'?'rate_limited':'ambiguous','Email provider did not accept delivery')
}
export function providerReceipt(env:Env,body:unknown,recipient:string):{accepted:boolean;id:string|null}{
 const data=body as {id?:string;success?:boolean;result?:{delivered?:string[];queued?:string[];permanent_bounces?:string[]}}
 if(selectedEmailProvider(env)!=='cloudflare'){
  if(typeof data?.id!=='string'||!data.id)throw new Error('Provider omitted delivery identity')
  return {accepted:true,id:data.id}
 }
 // Cloudflare REST returns recipient outcomes, not a provider message ID.
 // The durable local command remains the replay fence, including lost responses.
 if(data?.success!==true||!data.result)throw new Error('Email provider outcome unknown')
 if(data.result.permanent_bounces?.includes(recipient))return {accepted:false,id:null}
 if(data.result.delivered?.includes(recipient)||data.result.queued?.includes(recipient))return {accepted:true,id:null}
 throw new Error('Email provider omitted recipient outcome')
}

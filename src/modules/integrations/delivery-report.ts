import type {Env} from '../../platform/env'
import {headerBlockEntries} from './email-classification'
import {emailAddress,inboundTarget} from './inbound-routing'
import {messageIds} from './email-threading'
import {replyGrant} from './email-reply-address'

type Part={contentType:string;content:ArrayBuffer}
export interface DeliveryReport {conversationId:string;recipient:string;grant?:string;deliveryId?:string;reason:'delivery-failure'|'delivery-delayed';text:string}

const mediaType=(part:Part)=>part.contentType.split(';',1)[0].trim().toLowerCase()
/** The machine-readable parts of a report: its fields and the mail it returns. */
export const isReportPart=(part:Part)=>['message/delivery-status','message/global-delivery-status','message/rfc822','message/global','text/rfc822-headers','message/global-headers'].includes(mediaType(part))
const read=(part:Part|undefined)=>part?new TextDecoder().decode(part.content.slice(0,65536)).replace(/\r\n?/g,'\n'):''
const fields=(block:string)=>new Map(headerBlockEntries(block).map(({key,value}):[string,string]=>[String(key).trim().toLowerCase(),String(value).trim()]))
const address=(value='')=>emailAddress(value.replace(/^[^;]*;/,''))

/** A standard delivery report (RFC 3464) about mail this installation sent. A bounce proves
 * nothing about who wrote it, so it counts only when it returns what the mail server was
 * given with our own mail: that mail's Message-ID or the reply address issued to its
 * recipient. Anything else is held for review like any unproven sender. */
export async function deliveryReport(env:Env,projectId:string,parts:readonly Part[]):Promise<DeliveryReport|null>{
 const status=parts.find(part=>/^message\/(?:global-)?delivery-status$/.test(mediaType(part)))
 if(!status)return null
 const failure=read(status).split(/\n[ \t]*\n/).map(fields).find(block=>/^(?:failed|delayed)\b/i.test(block.get('action')??''))
 if(!failure)return null
 const returned=fields(read(parts.find(part=>part!==status&&isReportPart(part))).replace(/^\n+/,'').split(/\n[ \t]*\n/,1)[0])
 const sent=messageIds(returned.get('message-id'))[0]
 const delivery=sent?await env.DB.prepare(`SELECT d.id,lower(d.recipient) recipient,k.conversation_id FROM email_threading_keys k JOIN email_deliveries d ON d.id=k.source_ref AND d.project_id=k.project_id
  WHERE k.project_id=? AND k.key_kind='message_id' AND k.key_value=? AND k.source='native' AND d.recipient<>'' LIMIT 1`).bind(projectId,sent).first<{id:string;recipient:string;conversation_id:string}>():null
 const token=inboundTarget(returned.get('reply-to'))?.replyToken,issued=token?await replyGrant(env,projectId,token):null
 const found=delivery??issued
 if(!found)return null
 const grant=await env.DB.prepare('SELECT token_hash FROM email_reply_grants WHERE project_id=? AND conversation_id=? AND lower(recipient)=? ORDER BY created_at DESC LIMIT 1').bind(projectId,found.conversation_id,found.recipient).first<{token_hash:string}>()
 const failed=/^failed/i.test(failure.get('action')!),named=[failure.get('original-recipient'),failure.get('final-recipient')].map(address)
 const detail=(failure.get('diagnostic-code')??'').replace(/^[^;]*;\s*/,'')||failure.get('status')||''
 return {conversationId:found.conversation_id,recipient:found.recipient,reason:failed?'delivery-failure':'delivery-delayed',
  ...(grant?{grant:grant.token_hash}:{}),
  // One copy may be forwarded or sent on to others. Only its own recipient's failure is that copy's outcome.
  ...(failed&&delivery&&named.includes(delivery.recipient)?{deliveryId:delivery.id}:{}),
  text:`${failed?'Not delivered to':'Not delivered yet to'} ${found.recipient}${detail?': '+detail.slice(0,500):''}`}
}

/** Record the failure on the exact mail it names, beside the outcomes a provider reports. */
export function deliveryFailureStatements(env:Env,deliveryId:string,receiptId:string,messageId:string){
 return [
  env.DB.prepare("INSERT OR IGNORE INTO resend_reply_receipts(delivery_id,provider_id) SELECT id,'report:'||id FROM email_deliveries WHERE id=? AND EXISTS(SELECT 1 FROM messages WHERE id=?)").bind(deliveryId,messageId),
  env.DB.prepare("INSERT OR IGNORE INTO resend_reply_events(event_hash,delivery_id,state,occurred_at) SELECT 'report:'||?,r.delivery_id,'bounced',? FROM resend_reply_receipts r WHERE r.delivery_id=? AND EXISTS(SELECT 1 FROM messages WHERE id=?)").bind(receiptId,Date.now(),deliveryId,messageId),
 ]
}

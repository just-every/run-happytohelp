import {parseInboundMime,holdRawEmail} from './unreadable-email'
import type {Env} from '../../platform/env'
import type {MailboxIncoming} from './mailboxes'
import {receiveEmail,type IncomingEmail} from './inbound-service'
import {emailEvidence} from './email-classification'
import {headerFromAddress,headerFromName} from './inbound-sender'
import {mailboxAuthentication} from './mailboxes/authentication'
import {plainEmail} from './email-reply'
import {emailAddress} from './inbound-routing'
import {hashToken} from '../../platform/auth'
import {onCustomerMessage} from '../ai-support/service'
import {HTTPException} from 'hono/http-exception'
import {ClosedTicketRefusal,noticeMember} from './closed-ticket-mail'
import {suspendRefusedEmail} from './refused-email'
import {officeAnswerKept,recordOfficeAnswer} from './office-answers'

/** Provider delivery authenticates access to this inbox, not the header From.
 * Only its receiving server's alignment result can authenticate that author. */
export async function receiveMailboxMessage(env:Env,message:MailboxIncoming){
 if(message.place){
  if(await recordOfficeAnswer(env,message))return true
  if(message.place==='sent')return false
 }
 const identity=await hashToken(message.mailboxId+':'+message.providerMessageId)
 if(message.unavailableReason){
  const oversized=message.unavailableReason==='message_too_large'
  await holdRawEmail(env,message.raw.length?message.raw:null,{recipients:[message.address],projectId:message.projectId,identity,reason:message.unavailableReason,
   description:oversized?`This ${message.provider} message exceeds the email size limit. Its content and attachments remain in the connected mailbox ${message.address}. Open provider message ${message.providerMessageId} there to read it.`:
    `This ${message.provider} message could not be processed after repeated attempts. ${message.raw.length?'Its original bytes are retained as original.eml.':'Its content remains in the connected mailbox '+message.address+'.'} Provider message: ${message.providerMessageId}.`})
  return true
 }
 const parsed=await parseInboundMime(env,message.raw,{recipients:[message.address],projectId:message.projectId,identity,
  description:`This ${message.provider} message could not be read. Its original bytes are retained as original.eml. Provider message: ${message.providerMessageId}.`})
 if(!parsed)return true
 const from=headerFromAddress(parsed.headers),envelope=emailAddress(parsed.returnPath)||from
 if(from===message.address.toLowerCase()&&await officeAnswerKept(env,message.projectId,parsed.messageId))return true
 const author=from||envelope||'unknown@invalid.example'
 const verdict=mailboxAuthentication(env,message.provider,parsed.headers,from,envelope||'')
 const evidence=emailEvidence({envelopeFrom:envelope||'',headerFrom:from,subject:parsed.subject,headers:parsed.headers})
 // When it was written, so that an answer from before it is not taken for its answer (office-answers.ts).
 const written=Date.parse(parsed.date??'');if(written>0)evidence.written=Math.min(written,Date.now())
 // Old mail that somebody puts back into the Inbox is as old as what the first sync finds.
 if(!message.incremental||written>0&&await env.DB.prepare('SELECT 1 FROM mailbox_connections WHERE id=? AND created_at>?').bind(message.mailboxId,written+86400000).first())evidence.mailbox_baseline=true
 const addresses=(entries:any[]|undefined):string[]=>(entries||[]).flatMap(entry=>entry.group?addresses(entry.group):entry.address?[entry.address]:[])
 const rawId=parsed.messageId||`<mailbox.${await hashToken(message.mailboxId+':'+message.providerMessageId)}@happytohelp.invalid>`
 const input:IncomingEmail={messageId:rawId.length>200?await hashToken(rawId):rawId,from:author,to:[message.address,...addresses(parsed.to)],cc:addresses(parsed.cc),replyTo:addresses(parsed.replyTo)[0],text:plainEmail(parsed.text||'',parsed.html||'').trim()||parsed.subject||'(Empty email)',subject:parsed.subject,senderAuthenticated:verdict.verified,senderFailed:verdict.failed,fromUnusable:!from,fromName:headerFromName(parsed.headers),evidence,attachments:parsed.attachments.map(file=>({filename:file.filename||'attachment',contentType:file.mimeType,content:file.content as ArrayBuffer}))}
 const result=await receiveEmail(env,input).catch(async error=>{
  if(error instanceof ClosedTicketRefusal&&error.notice){
   // A provider inbox cannot bounce. Use the same receipt-keyed notice as the
   // gateway. An unknown/failed send must not be replayed or pin inbox intake:
   // retain that refused reply visibly for an operator to reconcile instead.
   try{await noticeMember(env,error,message.mailboxId)}catch{
    await suspendRefusedEmail(env,input,{projectId:message.projectId,identity:error.notice.receiptId,reason:'closed_ticket_notice_failed'})
   }
  }else if(error instanceof HTTPException&&[400,413,422].includes(error.status)){
   await suspendRefusedEmail(env,input,{projectId:message.projectId,identity,reason:error instanceof ClosedTicketRefusal?'closed_ticket_unverified':'message_refused'})
  }
  throw error
 })
 if(!result.duplicate&&'message' in result&&result.message&&'actor' in result&&result.actor&&!result.automatic)await onCustomerMessage(env,result.message,result.actor)
 return true
}

import {displayName,senderNameSql,workspaceMailSql} from './workspace-sender'
import {HTTPException} from 'hono/http-exception'
import {hashToken} from '../../platform/auth'
import type {Env} from '../../platform/env'
import type {EmailInput} from './email'
import {mailboxSender} from './mailboxes/send'
import {mailboxForDelivery} from './mailboxes/store'
import {managedMailbox,rerMail} from './rer-mail-contract'

export async function senderFor(env:Env,input:EmailInput){
 if(input.mailboxId&&input.projectId){
  const selected=await mailboxForDelivery(env,input.projectId,input.mailboxId)
  if(!selected)throw new HTTPException(409,{message:'Mailbox is no longer connected'})
  const address=input.fromAddress||selected.sender_address||selected.address,name=selected.display_name.replace(/[\r\n"<>]/g,'')
  return name?`${name} <${address}>`:address
 }
 // A workspace sender is used only while its email is enabled. Account mail for a
 // workspace with email off (such as one moved in from legacy with its sender
 // unverified) comes from the installation's sender.
 const sender=input.projectId?await env.DB.prepare(`SELECT ${senderNameSql} from_name,e.from_address ${workspaceMailSql} WHERE w.id=? AND e.is_enabled=1`).bind(input.projectId).first<{from_name:string;from_address:string}>():null
 const senderAddress=rerMail(env)?(await managedMailbox(env,input.projectId))?.address||String(env.MAIL_FROM||''):sender?.from_address||String(env.EMAIL_FROM||'')
 return sender?.from_name?`${displayName(sender.from_name)} <${String(senderAddress).match(/<([^>]+)>/)?.[1]||senderAddress}>`:senderAddress
}

/** What the customer gets: sender, subject and words, the mailbox's signature among them. */
export interface MailAsItLeaves {from:string;subject:string;text:string;html:string;signatureHtml:string}
/** Made here for the provider and for the request a person approves, so that the two cannot differ. */
export async function mailAsItLeaves(env:Env,input:EmailInput):Promise<MailAsItLeaves>{
 const from=await senderFor(env,input),{subject,text,html=''}=input
 if(!input.mailboxId||!input.projectId)return {from,subject,text,html,signatureHtml:''}
 const signed=await mailboxSender(env,{...input,projectId:input.projectId,mailboxId:input.mailboxId})
 return {from,subject,text:signed.text,html:signed.html??'',signatureHtml:signed.signatureHtml}
}
/** Every word a person approves. The formatted view is made from the same words, apart from a formatted signature, so that is
 * named beside them. A ticket opened by the yes has no number before it, and neither has a link to one of its files. */
export const mailDigest=({from,subject,text,signatureHtml}:MailAsItLeaves)=>hashToken(JSON.stringify([from,subject.replace(/\s*\[H2H:[^\]]*\]/gi,''),
 text.replace(/(\/email\/files\/[^/\s]+\/)[0-9a-f]{32}\b/g,'$1'),signatureHtml]))
export const mailChanged='The sender, the name, the line about AI, the signature or the words of this email changed after it was approved'

import {mailClaimSql} from '../knowledge/mail-door'
import {delegatedNoticeMail,noticeAssertions} from './delegated-notice-mail'
import type {Env} from '../../platform/env'
import type {EmailInput} from './email'
import {businessReplyMail,businessReplyMailSql} from './business-reply-mail'
import {audienceChanged,publicationMail,publicationSql} from './notification-publication'

function approvalGuard(input:EmailInput){
 const approval=input[businessReplyMail]
 return approval?businessReplyMailSql(input.projectId!,approval):'1'
}

// Audience drift consumes the delivery key. An erased approval cannot create
// a delivery record at all, even a refusal. Neither result permits submission.
function publicationClaim(env:Env,input:EmailInput,intentHash:string,now:number,knowledge:{prefix:string;params:unknown[];sql:string}){
 if(!input.projectId)throw new Error('A notification publication needs a workspace')
 return env.DB.prepare(`${knowledge.prefix}INSERT INTO email_deliveries SELECT
  ?,?,iif(refusal IS NULL,?,''),iif(refusal IS NULL,?,''),?,iif(refusal IS NULL,'sending','failed'),NULL,refusal,?,?
  FROM (SELECT CASE WHEN ${publicationSql(input.projectId,input[publicationMail]!)}
    THEN CASE WHEN ${knowledge.sql} THEN NULL ELSE 'Knowledge access changed; edit and resend' END
    ELSE ? END refusal) WHERE ${approvalGuard(input)} RETURNING state`)
  .bind(...knowledge.params,input.idempotencyKey,input.projectId,input.to,input.subject,intentHash,now,now,audienceChanged)
}

export class PublicationStopped extends Error {}
export async function claimSubmission(env:Env,input:EmailInput){
 const slot=input[publicationMail]
 if(!slot)return
 const row=await env.DB.prepare(`UPDATE email_deliveries SET updated_at=? WHERE id=? AND project_id=?
  AND state='sending' AND error IS NULL AND recipient=?
  AND EXISTS(SELECT 1 FROM notification_delivery_contacts slot WHERE slot.delivery_id=email_deliveries.id
   AND slot.project_id=email_deliveries.project_id AND slot.conversation_id=? AND slot.message_id=? AND slot.contact_id=? AND slot.destination=?)
  AND ${publicationSql(input.projectId!,slot)} AND ${approvalGuard(input)} RETURNING id`)
  .bind(Date.now(),input.idempotencyKey,input.projectId!,input.to,slot.conversationId,slot.messageId,slot.contactId,slot.destination).first()
 if(row)return
 await env.DB.prepare(`UPDATE email_deliveries SET state='failed',error=?,updated_at=?
  WHERE id=? AND project_id=? AND state='sending' AND error IS NULL`)
  .bind(audienceChanged,Date.now(),input.idempotencyKey,input.projectId!).run()
 throw new PublicationStopped(audienceChanged)
}

// The first delivery can belong to someone other than the requester. Record
// each association with its claim, never by looking an old address up later.
function recordSlots(env:Env,inputs:readonly EmailInput[]){
 const slots=inputs.map(input=>[input.idempotencyKey,input[publicationMail]!])
 return env.DB.prepare(`INSERT INTO notification_delivery_contacts
  SELECT d.id,d.project_id,json_extract(s.value,'$[1].conversationId'),json_extract(s.value,'$[1].messageId'),
   json_extract(s.value,'$[1].contactId'),json_extract(s.value,'$[1].destination')
  FROM json_each(?) s JOIN email_deliveries d ON d.id=json_extract(s.value,'$[0]')
  WHERE d.state='sending' AND d.project_id=?`).bind(JSON.stringify(slots),inputs[0].projectId!)
}

export async function claimEmailBatch(env:Env,prepared:readonly {input:EmailInput;intentHash:string}[],now:number){
 // D1 batch is one transaction. A duplicate primary claim rolls back every
 // participant claim; only the process that owns the whole set may submit it.
 const guards=await Promise.all(prepared.map(({input})=>mailClaimSql(env,input)))
 const statements=prepared.map(({input,intentHash},index)=>input[publicationMail]
  ?publicationClaim(env,input,intentHash,now,guards[index])
  :env.DB.prepare(`${guards[index].prefix}INSERT INTO email_deliveries SELECT ?,?,?,?,?,'sending',NULL,NULL,?,? WHERE ${guards[index].sql}`).bind(...guards[index].params,input.idempotencyKey,input.projectId||null,input.to,input.subject,intentHash,now,now))
 const authorizations=new Set(prepared.map(({input})=>input[delegatedNoticeMail]))
 for(const authorization of authorizations)if(authorization)statements.push(...noticeAssertions(env,authorization))
 if(prepared[0].input[publicationMail])statements.push(recordSlots(env,prepared.map(p=>p.input)))
 const claims=await env.DB.batch<{state:string}>(statements)
 if(prepared[0].input[publicationMail]&&claims.slice(0,prepared.length).some(row=>row.results[0]?.state!=='sending')){
  // Only live claimed slots can be submitted. Close any siblings still owned
  // by this transaction if knowledge admission refused a different slot.
  const owned=prepared.filter((_,i)=>claims[i].results[0]?.state==='sending')
  if(owned.length)await env.DB.batch(owned.map(({input})=>env.DB.prepare("UPDATE email_deliveries SET state='failed',error='Knowledge access changed; edit and resend' WHERE id=? AND state='sending' AND created_at=?").bind(input.idempotencyKey,now)))
  return false
 }
 if(prepared.some(({input},i)=>input[delegatedNoticeMail]&&!claims[i].meta.changes))throw new Error('Delegated notification authorization changed')
 return true
}

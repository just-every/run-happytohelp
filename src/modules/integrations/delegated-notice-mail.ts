import {hashToken} from '../../platform/auth'
import type {Env} from '../../platform/env'
import type {NoticeEffect} from '../workflows/notify-plan'
import type {WorkflowGuard} from '../workflows/actions'
import {reviewedNoticeProvider} from './email-config'
import type {EmailInput} from './email'

export interface DelegatedNoticeMail {effect:NoticeEffect;checks:WorkflowGuard[]}
export const delegatedNoticeMail=Symbol('approved delegated workflow notice')

// Each SELECT has its own expression depth budget. A failed assertion rolls
// back the entire D1 batch, including the claim and every sibling recipient.
export function noticeAssertions(env:Env,authorization:DelegatedNoticeMail){
 const assertions:D1PreparedStatement[]=[]
 // Workers D1 permits at most five terms in a compound SELECT.
 for(let offset=0;offset<authorization.checks.length;offset+=3){
  const checks=authorization.checks.slice(offset,offset+3)
  const sql=checks.map(check=>`SELECT 0 WHERE NOT coalesce((${check.sql}),0)`).join(' UNION ALL ')
  assertions.push(env.DB.prepare('INSERT INTO ik_d1_assertions(ok) '+sql).bind(...checks.flatMap(check=>check.params)))
 }
 return assertions
}

// The mail renderer, sender and reply router may change a prepared envelope.
// Compare the actual per-recipient command immediately before provider dispatch.
export async function matchesNoticeMail(env:Env,input:EmailInput,from:string){
 const authorization=input[delegatedNoticeMail]
 if(!authorization)return false
 const {effect}=authorization,recipient=effect.recipients.find(person=>person.email===input.to)
 if(!recipient||from!==effect.from||reviewedNoticeProvider(env)!==effect.provider||input.subject!==effect.subject||input.text!==effect.text)return false
 if(input.cc?.length||input.bcc?.length||input.html||input.attachments?.length||input.mailboxId||input.fromAddress)return false
 if(Object.keys(input.headers??{}).length!==2||input.headers?.['Auto-Submitted']!=='auto-generated'||input.headers['X-Auto-Response-Suppress']!=='All')return false
 return recipient.replyDigest===(input.replyTo?await hashToken(input.replyTo):null)
}

export async function claimDelegatedDelivery(env:Env,input:EmailInput,from:string){
 const authorization=input[delegatedNoticeMail]
 if(!authorization)return
 if(await matchesNoticeMail(env,input,from)){
  try{
   const [claim]=await env.DB.batch([
    env.DB.prepare("UPDATE email_deliveries SET updated_at=? WHERE id=? AND state='sending' AND project_id=? AND recipient=? AND subject=?").bind(Date.now(),input.idempotencyKey,input.projectId??null,input.to,input.subject),
    ...noticeAssertions(env,authorization),
   ])
   if(claim.meta.changes)return
  }catch{
   // The provider has received no request from this claimant.
  }
 }
 await env.DB.prepare("UPDATE email_deliveries SET state='failed',error='Delegated notification authorization changed',updated_at=? WHERE id=? AND state='sending'").bind(Date.now(),input.idempotencyKey).run()
 throw new Error('Delegated notification authorization changed')
}

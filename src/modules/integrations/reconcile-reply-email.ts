import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {recordedMessageMail,recordedMessageMailSql} from './message-mail-status'
import {beforeDispatch} from './rer-mail-contract'
import {reconcileManagedDelivery,type ReceiptActor} from './rer-mail-receipt'

export async function reconcileReplyEmail(env:Env,input:ReceiptActor & {conversationId:string;messageId:string}){
 const {projectId,conversationId,messageId}=input,guard=input.guard??{sql:'1',params:[]}
 const target=`m.id=? AND m.project_id=? AND m.conversation_id=? AND m.erased_at IS NULL
  AND m.actor_role NOT IN ('contact','system') AND (${guard.sql})`
 const targetParams=[messageId,projectId,conversationId,...guard.params]
 const readStatus=async()=>{
  const row=await env.DB.prepare(`SELECT ${recordedMessageMailSql} status FROM messages m WHERE ${target}`)
   .bind(...targetParams).first<{status:string|null}>()
  if(!row)throw new HTTPException(404,{message:'Reply unavailable'})
  return recordedMessageMail(row.status)
 }
 let status=await readStatus()
 if(status?.checkable){
  const base=`message:${messageId}:notification`
  const deliveries=await env.DB.prepare(`SELECT d.id FROM email_deliveries d JOIN rer_mail_commands c ON c.command_id=d.id AND c.project_id=d.project_id
   WHERE d.project_id=? AND c.conversation_id=? AND d.id>=? AND d.id<? AND (d.id=? OR substr(d.id,1,length(?))=?)
   AND d.state IN ('uncertain','failed') AND d.error IS NOT ? ORDER BY d.id`)
   .bind(projectId,conversationId,base,base+';',base,base+':',base+':',beforeDispatch).all<{id:string}>()
  const signal=AbortSignal.timeout(15000)
  const actor={...input,guard:{sql:`EXISTS(SELECT 1 FROM messages m WHERE ${target})`,params:targetParams}}
  for(const {id} of deliveries.results){
   if(signal.aborted)break
   await reconcileManagedDelivery(env,actor,id,conversationId,signal)
  }
  status=await readStatus()
 }
 const state=status?.state??'not_recorded'
 let detail='No managed receipt is available for this reply. Ask your mail administrator to trace the original attempt before taking further action.'
 if(state==='sent')detail='The provider accepted the email. Arrival in the recipient’s inbox is unconfirmed.'
 else if(state==='uncertain')detail='Provider acceptance is unknown. Leave this reply in place and ask your mail administrator to trace the original attempt using its message ID.'
 else if(state==='failed'&&status?.reason===beforeDispatch)detail='The relay confirmed a refusal before provider dispatch. Contact your mail administrator about recovery of this reply.'
 else if(state==='sending')detail='A send is in progress. Check this reply again after it finishes.'
 else if(state==='failed')detail='A send failure is recorded. Ask your mail administrator to trace the original attempt before retrying.'
 return {state,detail}
}

import type {Env} from '../../platform/env'
import {recordedMessageMail,recordedMessageMailSql} from '../../modules/integrations/message-mail-status'

export function replyMailStatus(value:string|null){
 const status=recordedMessageMail(value)??{state:'not_recorded'}
 switch(status.state){
  case 'sent':return {...status,detail:'Accepted by the email provider. Recipient delivery is unconfirmed.'}
  case 'uncertain':return {...status,detail:'checkable' in status&&status.checkable
   ?'Email acceptance is unknown. Use Check email outcome or call happytohelp.conversations.reconcile_email to look for a provider receipt.'
   :'Email acceptance is unknown. Check with the provider before resending.'}
  case 'failed':return {...status,detail:('reason' in status&&status.reason)||'The email send failed.'}
  case 'not_recorded':return {...status,detail:'No email attempt is recorded for this message.'}
  default:return status
 }
}

export async function committedReplyMailStatus(env:Env,project:string,id:string){
 try{
  const result=await env.DB.prepare(`SELECT ${recordedMessageMailSql} status FROM messages m WHERE m.project_id=? AND m.id=?`).bind(project,id).first<{status:string|null}>()
  if(result)return replyMailStatus(result.status)
 }catch{
  // A read failure after admission must never turn a committed reply into a
  // failed write that invites a second send. The transcript reads live state.
 }
 return {state:'unavailable',detail:'The reply was saved. Read the conversation to check its email status.'}
}

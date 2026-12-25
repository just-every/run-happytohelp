import type {Env} from '../../platform/env'
import {recordedMessageMail,agentMessageMailSql} from '../../modules/integrations/message-mail-status'

const flag={type:'boolean'}
export const requesterCopySchema={type:'object',description:'The requester recorded when this answer was committed and their own copy.',properties:{
 audience:{enum:['included','excluded','unknown']},reason:{type:'string'},
 copy:{type:'object',properties:{state:{type:'string'},primary:flag,route:{type:'string'},delivery:{enum:['delivered','bounced']}},required:['state','primary'],additionalProperties:false},
 accepted:flag,current_requester:flag,ref:{type:'string'},transcript_access:flag,detail:{type:'string'},
},required:['audience','detail'],additionalProperties:false}

export function replyMailStatus(value:string|null){
 const status=recordedMessageMail(value)??{state:'not_recorded'}
 switch(status.state){
  case 'sent':{
   const destination='detail' in status&&status.detail?' '+status.detail:''
   if('delivery' in status&&status.delivery){
    const detail={delivered:'The provider confirmed delivery to the receiving mail server.',bounced:'The provider reported a bounce. Check the address before following up.',partial:'The provider confirmed delivery for some recipients.'}
    return {...status,detail:detail[status.delivery.state]+destination}
   }
   return {...status,detail:'Accepted by the email provider. Recipient delivery is unconfirmed.'+destination}
  }
  case 'uncertain':return {...status,detail:'The email may have been sent: the mail provider did not confirm it. Do not send the same words again. Tell the owner, who can look for it at the mail provider.'}
  case 'failed':return {...status,detail:'detail' in status&&status.detail?status.detail:'The email send failed.'}
  case 'not_recorded':return {...status,detail:'No email attempt is recorded for this message.'}
  default:return status
 }
}

export async function committedReplyMailStatus(env:Env,project:string,id:string){
 try{
  const result=await env.DB.prepare(`SELECT ${agentMessageMailSql} status FROM messages m WHERE m.project_id=? AND m.id=?`).bind(project,id).first<{status:string|null}>()
  if(result)return replyMailStatus(result.status)
 }catch{
  // A read failure after admission must never turn a committed reply into a
  // failed write that invites a second send. The transcript reads live state.
 }
 return {state:'unavailable',detail:'The reply was saved. Read the conversation to check its email status.'}
}

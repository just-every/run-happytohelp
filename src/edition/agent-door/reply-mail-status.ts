import type {Env} from '../../platform/env'
import {recordedMessageMail,agentMessageMailSql} from '../../modules/integrations/message-mail-status'

const flag={type:'boolean'}
export const requesterCopySchema={type:'object',description:'The requester recorded when this answer was committed and their own copy.',properties:{
 audience:{enum:['included','excluded','unknown']},reason:{type:'string'},
 copy:{type:'object',properties:{state:{type:'string'},primary:flag,route:{type:'string'},delivery:{enum:['delivered','bounced']}},required:['state','primary'],additionalProperties:false},
 accepted:flag,current_requester:flag,ref:{type:'string'},transcript_access:flag,detail:{type:'string'},
},required:['audience','detail'],additionalProperties:false}

/** For a reply of which one copy failed or bounced and another may be with somebody. */
const leaveIt='Do not send the same reply again. Ask the owner to check each copy with the mail provider.'
export function replyMailStatus(value:string|null){
 const mail=recordedMessageMail(value),status=mail??{state:'not_recorded'}
 const accepted=mail?.accepted_copies??0,standing=accepted>(mail?.delivery?.bounced??0)
 switch(status.state){
  case 'sent':{
   const destination='detail' in status&&status.detail?' '+status.detail:''
   if('delivery' in status&&status.delivery){
    const detail={delivered:'The provider confirmed delivery to the receiving mail server.',bounced:'The provider reported a bounce. Check the address before following up.',partial:'The provider confirmed delivery for some recipients.'}
    return {...status,detail:detail[status.delivery.state]+(status.delivery.bounced&&standing?' '+leaveIt:'')+destination}
   }
   return {...status,detail:'Accepted by the email provider. Recipient delivery is unconfirmed.'+destination}
  }
  case 'uncertain':return {...status,detail:'The email may have been sent: the mail provider did not confirm it. Do not send the same words again. Tell the owner, who can look for it at the mail provider.'}
  case 'failed':{
   const detail=mail?.detail||(standing?'At least one copy of this email failed.':'The email send failed.')
   return {...status,detail:standing?`${detail} The provider accepted ${accepted} ${accepted===1?'copy':'copies'}. ${leaveIt}`:detail}
  }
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

import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {memberAccess} from '../access/gate'
import {ticketScopeSql} from '../access/ticket-scope'
import {releaseApiHold} from '../api-integrations/holds'
import {auditStatement,type AuditSource} from '../audit/record'
import {publishActivity} from '../conversations/activity'
import {inboundAttachmentsOverLimit} from './email-limits'
import {emailActor} from './inbound-authority'
import {inboundTarget} from './inbound-routing'
import {receiveEmail,type IncomingEmail} from './inbound-service'
import {newRecoveryTicket} from './suspended-recovery'
import {deleteSuspendedObjects} from './suspended-store'

/** Who releases: a person at the screen, by their session, or an agent under the native authority of its admission. */
export type HeldMailReleaser={source:AuditSource;sessionHash?:string}&Partial<NativeAgentAuthority>
export const heldRow=(env:Env,projectId:string,id:string)=>env.DB.prepare('SELECT * FROM suspended_emails WHERE project_id=? AND id=? AND expires_at>?').bind(projectId,id,Date.now()).first<any>()
export const heldSenderProven=(row:{auth_json:string})=>{const auth=JSON.parse(row.auth_json);return Boolean(auth.verified&&!auth.failed&&!auth.from_unusable)}
export const heldOverLimit=(row:{input_json:string})=>inboundAttachmentsOverLimit((JSON.parse(row.input_json).attachments||[]).map((file:any)=>file.size))
const unproven=()=>new HTTPException(409,{message:'Sender authority is unproven. Recover as a private note after reviewing the message.'})
const changed=()=>new HTTPException(409,{message:'Ticket or authority changed; reload before recovering mail'})

/** The one release of held mail. `conversationId` empty means a new ticket. The caller has checked that
 * the person may review held mail. */
export async function releaseHeldMail(env:Env,actor:Actor,row:any,choice:{asNote:boolean;conversationId:string},by:HeldMailReleaser){
 const input=JSON.parse(row.input_json),{asNote}=choice,key=row.id as string,guard=by[nativeAgentAuthority]
 if(input.api_request)return releaseApiHold(env,actor,by,row)
 // Refuse before creating a recovery ticket or changing the receipt. A public
 // recovery cannot turn an over-limit message into a partial ticket.
 if(!asNote&&heldOverLimit(row))throw new HTTPException(409,{message:'Mail exceeds the attachment limits. Retain it as a private note or request a smaller replacement.'})
 if(!asNote&&!heldSenderProven(row))throw unproven()
 const conversation=choice.conversationId?await env.DB.prepare(`SELECT c.* FROM conversations c WHERE c.project_id=? AND c.id=? AND ${ticketScopeSql('?')}`).bind(actor.projectId,choice.conversationId,actor.id).first<any>():await newRecoveryTicket(env,actor,row,asNote,guard)
 if(!conversation)throw new HTTPException(404,{message:'Choose an existing ticket in this workspace'})
 const conversationId=conversation.id as string,allowed=guard?` AND EXISTS(${guard.sql})`:'',values=guard?.params??[]
 // The held row goes last in each batch, so of two releases only the first finds it and records its work.
 const stillHeld='EXISTS(SELECT 1 FROM suspended_emails WHERE project_id=? AND id=?)',discard=env.DB.prepare('DELETE FROM suspended_emails WHERE project_id=? AND id=?').bind(actor.projectId,key)
 const receipt=(target:string,condition:{sql:string;params:unknown[]},values:Record<string,string>)=>guard?[agentOperation(env,by as NativeAgentAuthority,'conversation',target,condition,{held_id:key,...values})]:[]
 if(asNote){
  // A human may retain a spoof for investigation, but it never speaks as the
  // customer and does not create public messages, AI work or notifications.
  if(!(await memberAccess(env.DB,actor.projectId,actor.id))?.permissions.has('conversations.manage'))throw new HTTPException(403,{message:'Your role cannot review suspended mail'})
  const noteId=`recovered-note-${key}`,committed={sql:`${stillHeld} AND EXISTS(SELECT 1 FROM conversation_notes n JOIN conversations c ON c.id=n.conversation_id WHERE n.id=? AND c.project_id=? AND ${ticketScopeSql('?')})`,params:[actor.projectId,key,noteId,actor.projectId,actor.id]}
  const recovered=await env.DB.batch([
   env.DB.prepare(`INSERT OR IGNORE INTO conversation_notes(id,conversation_id,user_id,content,created_at) SELECT ?,c.id,?,?,? FROM conversations c WHERE c.id=? AND c.project_id=? AND ${ticketScopeSql('?')} AND ${stillHeld}${allowed}`).bind(noteId,actor.id,`Recovered suspended email (unverified sender: ${row.from_address})\nSubject: ${row.subject}\n\n${row.text}`,Date.now(),conversationId,actor.projectId,actor.id,actor.projectId,key,...values),
   // The note takes over the held files where they are, so nothing is copied and nothing is lost.
   env.DB.prepare(`INSERT OR IGNORE INTO media(id,project_id,conversation_id,uploaded_by,object_key,filename,content_type,size,created_at) SELECT ?1||'-'||file.key,?2,?3,?4,json_extract(file.value,'$.objectKey'),json_extract(file.value,'$.filename'),json_extract(file.value,'$.contentType'),json_extract(file.value,'$.size'),?5 FROM json_each(?6) file WHERE EXISTS(SELECT 1 FROM conversation_notes WHERE id=?1 AND conversation_id=?3)`).bind(noteId,actor.projectId,conversationId,actor.id,Date.now(),JSON.stringify(input.attachments||[])),
   env.DB.prepare(`INSERT OR IGNORE INTO conversation_note_media(note_id,media_id) SELECT ?1,f.id FROM json_each(?2) file JOIN media f ON f.id=?1||'-'||file.key`).bind(noteId,JSON.stringify(input.attachments||[])),
   auditStatement(env.DB,{projectId:actor.projectId,category:'integration',action:'email.suspended_recovered_note',actor:{type:'user',id:actor.id},source:by.source,target:{type:'conversation',id:conversationId},detail:{suspendedId:key}},Date.now(),committed),
   ...receipt(conversationId,committed,{note_id:noteId}),
   env.DB.prepare(`DELETE FROM suspended_emails WHERE project_id=? AND id=? AND ${committed.sql}`).bind(actor.projectId,key,...committed.params),
  ])
  if(!recovered.at(-1)!.meta.changes)throw changed()
  await publishActivity(env,actor.projectId,conversationId,'note')
  return {recovered:true,conversationId,asNote:true}
 }
 if(!await emailActor(env,actor.projectId,conversation,row.from_address,true,false))throw unproven()
 // Release only this receipt, then run ordinary admission and its transactional
 // identity checks. No review action grants future mail authority.
 const attachments=[]
 for(const file of input.attachments||[]){const object=await env.FILES.get(file.objectKey);if(!object)throw new HTTPException(409,{message:'Held attachment is unavailable'});attachments.push({filename:file.filename,contentType:file.contentType,content:await object.arrayBuffer()})}
 // A release that stopped half way left the receipt past `suspended`. Admission returns what that one admitted.
 const releasedAt=Date.now(),released=await env.DB.prepare(`UPDATE inbound_emails SET state=CASE WHEN state='suspended' THEN 'failed' ELSE state END WHERE id=? AND project_id=? AND state IN ('suspended','failed','processing','delivered') AND ${stillHeld} AND EXISTS(SELECT 1 FROM conversations c WHERE c.id=? AND c.project_id=inbound_emails.project_id AND ${ticketScopeSql('?')})${allowed}`).bind(row.receipt_id,actor.projectId,actor.projectId,key,conversationId,actor.id,...values).run()
 if(!released.meta.changes)throw changed()
 // Mail that was addressed to another ticket keeps its mailbox only, or that address would contradict this ticket.
 const to=[input.to].flat().map((address:string)=>{const target=inboundTarget(address);return target?.replyToken||target?.conversationId&&target.conversationId!==conversationId?target.mailbox:address})
 const result=await receiveEmail(env,{...input,...(conversationId===row.candidate_conversation_id?{}:{to}),attachments,conversationId} as IncomingEmail,{recoveryId:key,actorId:actor.id,releasedAt})
 if(result.state!=='delivered')throw new HTTPException(409,{message:'Mail still requires review'})
 const ticket=result.conversationId!,first={sql:stillHeld,params:[actor.projectId,key]}
 await env.DB.batch([
  auditStatement(env.DB,{projectId:actor.projectId,category:'integration',action:'email.suspended_recovered',actor:{type:'user',id:actor.id},source:by.source,target:{type:'conversation',id:ticket},detail:{suspendedId:key}},Date.now(),first),
  ...receipt(ticket,first,{}),
  // Recovery does not retroactively acknowledge or ask AI to answer. An operator
  // may reply normally once the recovered message is visible.
  env.DB.prepare('UPDATE conversation_outbox SET delivered_at=? WHERE project_id=? AND message_id=(SELECT message_id FROM inbound_emails WHERE id=? AND project_id=?)').bind(Date.now(),actor.projectId,row.receipt_id,actor.projectId),
  discard,
 ])
 await deleteSuspendedObjects(env,row)
 return {recovered:true,conversationId:ticket,asNote:false}
}

import {changeNoticeGuard,reviewNotice} from './change-notice'
import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {sendTicketNotification,type TicketNotificationAction} from '../integrations/notification-actions'
import {availableTicketSql} from '../tickets/model'
import {conversationHasMessages} from '../management/inbox-visible'
import {workflowNow} from './clock'
import {heldNotice,workflowNoticeHold} from './notice-hold'
import type {WorkflowGuard} from './actions'
import {authorizeWorkflowNotice,type DelegatedNoticeRun} from './notify-provenance'
import {noticeOriginSql,legacyWorkflowAllowedSql,legacyCustomerNoticeSql,managerReplySql,managerReplyNoticeSql} from './run-origin'
import {legacyWorkflowNotice} from '../integrations/legacy-workflow-mail'
import {noticeAssertions} from '../integrations/delegated-notice-mail'
import {workflowNoticeTemplate,customerNoticeKind} from './notify-template'
export interface WorkflowNotification {publicationId?:string;delegated?:DelegatedNoticeRun;projectId:string;conversationId:string;id:string;kind:string;recipientId?:string;message?:string;guard?:WorkflowGuard}
export interface WorkflowNotificationResult {state:'pending'|'complete'|'failed'|'uncertain'|'cancelled'|'not_delivered';detail?:string}
/** The workflow claim owns execution; R4 owns recipient proof, the immutable
 * audience and provider delivery. A lost claim is uncertain, never replayable. */
export async function notifyWorkflow(env:Env,input:WorkflowNotification):Promise<WorkflowNotificationResult>{
 const {projectId,conversationId,id,kind,recipientId,message}=input,now=workflowNow(env)
 const runId=/^(workflow:.+):action:\d+$/.exec(id)?.[1]
 const prior=await env.DB.prepare(`SELECT n.state,n.detail,${runId?`(${noticeOriginSql})`:'NULL'} origin,${runId?`(${managerReplySql})`:'0'} manager_reply,
  ${runId?"(SELECT event_id LIKE 'event:%' FROM workflow_runs WHERE id=?)":'0'} change_event
  FROM (SELECT 1) base LEFT JOIN workflow_notifications n ON n.id=? AND n.project_id=? AND n.conversation_id=?`).bind(...(runId?[runId,runId,runId]:[]),id,projectId,conversationId).first<any>()
 if(prior?.state&&prior.state!=='pending'){
  if(prior.state==='sending'){
   const detail='Notification claim was interrupted; delivery outcome is unknown; no automatic replay'
   await env.DB.prepare("UPDATE workflow_notifications SET state='uncertain',detail=?,updated_at=? WHERE id=? AND project_id=? AND conversation_id=? AND state='sending'").bind(detail,now,id,projectId,conversationId).run()
   return {state:'uncertain',detail}
  }
  return {state:prior.state,detail:prior.detail??undefined}
 }
 if(prior?.origin==='unbound'||prior?.origin==='clock')return {state:'cancelled',detail:'Workflow source event is unavailable'}
 const customer=customerNoticeKind(kind)
 if(customer&&!runId)return {state:'cancelled',detail:'Customer notification is missing its workflow run'}
 let authorization:Awaited<ReturnType<typeof authorizeWorkflowNotice>>|undefined
 if(prior?.origin==='reviewed'||input.delegated){
  if(!runId||!input.guard||!customer||recipientId)return {state:'cancelled',detail:'Delegated notification is unbound'}
  try{authorization=await authorizeWorkflowNotice(env,input,input.guard,runId)}
  catch{return {state:'cancelled',detail:'Delegated notification authority, rule or audience changed'}}
 }
 if(kind.startsWith('sla_')&&!recipientId)return {state:'cancelled',detail:'An SLA alert requires a named current operator'}
 if(customer&&recipientId)return {state:'cancelled',detail:'Customer notices use the ticket’s current proven customer addresses'}
 const audience:TicketNotificationAction['audience']=customer?'requester':kind==='group'||kind==='followers'?kind:recipientId?'member':kind==='assignee'?'assignee':'member'
 if(audience==='member'&&!recipientId)return {state:'cancelled',detail:'The notification requires a named current operator'}
 const authority=authorization?undefined:input.guard
 const legacy=prior?.origin==='legacy'
 const change=legacy&&customer&&prior.change_event
 const plan=change?await changeNoticeGuard(env,runId!,id,projectId,conversationId,kind):null
 const cancelChange=async():Promise<WorkflowNotificationResult>=>{
  await env.DB.prepare("UPDATE workflow_notifications SET state='cancelled',detail=?,updated_at=? WHERE id=? AND project_id=? AND state='pending'").bind(reviewNotice,now,id,projectId).run()
  const row=await env.DB.prepare('SELECT state,detail FROM workflow_notifications WHERE id=? AND project_id=? AND conversation_id=?')
   .bind(id,projectId,conversationId).first<{state:WorkflowNotificationResult['state']|'sending';detail?:string}>()
  return row?{state:row.state==='sending'?'uncertain':row.state,detail:row.detail}:{state:'cancelled',detail:reviewNotice}
 }
 if(change&&!plan)return cancelChange()
 const guard=(authority?`AND (${authority.sql})`:'')+(legacy?' AND '+legacyWorkflowAllowedSql:'')+(legacy&&customer?` AND (${plan?.sql??legacyCustomerNoticeSql})`:'')+(prior?.manager_reply&&customer?' AND '+managerReplyNoticeSql:''),args=[...authority?.params??[],...plan?.params??[]]
 const recipientCheck=recipientId?(kind==='group'?"AND c.assigned_to IS NULL AND c.group_id=? AND EXISTS(SELECT 1 FROM ticket_groups g WHERE g.project_id=c.project_id AND g.id=c.group_id)":'AND EXISTS(SELECT 1 FROM memberships WHERE project_id=c.project_id AND user_id=?)'):''
 const ticket=`SELECT 1 FROM conversations c WHERE c.project_id=? AND c.id=? AND ${availableTicketSql()} AND ${conversationHasMessages()} AND NOT EXISTS(SELECT 1 FROM contact_erasures er WHERE er.project_id=c.project_id AND er.contact_id=c.contact_id) AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=c.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL) ${guard} ${recipientCheck}`
 const ticketArgs=[projectId,conversationId,...args,...(recipientId?[recipientId]:[])]
 if(!authorization&&!await env.DB.prepare(ticket).bind(...ticketArgs).first())return plan?cancelChange():{state:'cancelled',detail:'Ticket, recipient or workflow is no longer eligible'}
 const pending=env.DB.prepare(`INSERT OR IGNORE INTO workflow_notifications(id,project_id,conversation_id,kind,recipient_id,message,state,detail,created_at,updated_at) SELECT ?,?,?,?,?,?,'pending',NULL,?,? WHERE EXISTS(${ticket})`).bind(id,projectId,conversationId,kind,recipientId??null,message??null,now,now,...ticketArgs)
 // Decide and persist the disposition in the very statement that takes the
 // pending claim. An interrupted invocation can never replay a held action.
 const hold=customer&&runId?workflowNoticeHold(projectId,runId):null
 const disposition=hold?`(state,detail)=(SELECT CASE WHEN held THEN 'not_delivered' ELSE 'sending' END,
  CASE WHEN held THEN ? END FROM (SELECT ${hold.sql} held))`:"state='sending',detail=NULL"
 const send=env.DB.prepare(`UPDATE workflow_notifications SET ${disposition},updated_at=? WHERE id=? AND project_id=? AND state='pending' AND EXISTS(${ticket}) RETURNING state`).bind(...(hold?[heldNotice.detail,...hold.params]:[]),now,id,projectId,...ticketArgs)
 let claim:D1Result<{state:string}>
 if(authorization){
  try{const batch=await env.DB.batch<{state:string}>([pending,send,...noticeAssertions(env,authorization)]);claim=batch[1]}
  catch{return {state:'cancelled',detail:'Delegated notification authorization changed'}}
 }else{
  await pending.run()
  claim=await send.all<{state:string}>()
 }
 if(!claim.meta.changes){
  if(plan)return cancelChange()
  if(authorization)await env.DB.prepare("UPDATE workflow_notifications SET state='cancelled',detail='Delegated notification authorization changed',updated_at=? WHERE id=? AND project_id=? AND state='pending'").bind(now,id,projectId).run()
  const row=await env.DB.prepare('SELECT state,detail FROM workflow_notifications WHERE id=? AND project_id=?').bind(id,projectId).first<any>();return {state:row?.state==='sending'?'uncertain':row?.state??'cancelled',detail:row?.detail}}
 if(claim.results[0]?.state==='not_delivered')return heldNotice
 if(claim.results[0]?.state!=='sending')return {state:'uncertain',detail:'The workflow notification claim could not be confirmed'}
 const dispatch:WorkflowGuard={sql:`EXISTS(${ticket})${hold?' AND NOT '+hold.sql:''}`,params:[...ticketArgs,...(hold?.params??[])]}
 let result:WorkflowNotificationResult
 try{
  // Rule/run identities can exceed R4's event-id limit; hash the complete scoped
  // identity, including a named backup recipient, without truncation collisions.
  const eventId=authorization?.eventId??`workflow:${await hashToken(JSON.stringify([projectId,conversationId,id,kind,recipientId??null]))}`
  const mailAuthorization=authorization&&{...authorization,checks:[...authorization.checks,{
   sql:`EXISTS(SELECT 1 FROM workflow_notifications WHERE id=? AND project_id=? AND conversation_id=? AND kind=? AND message IS ? AND recipient_id IS NULL AND state='sending')${hold?' AND NOT '+hold.sql:''}`,
   params:[id,projectId,conversationId,kind,message??null,...(hold?.params??[])]}]}
  const delivered=await sendTicketNotification(env,{projectId,conversationId,eventId,audience,recipientId,publicationId:input.publicationId,template:workflowNoticeTemplate(kind,message),source:'native',[legacyWorkflowNotice]:plan?{recipients:plan.recipients,guard:dispatch,snapshot:plan.snapshot}:legacy,delegated:mailAuthorization,...(kind==='solved'?{customerEvent:'ticket_solved' as const}:{}),guard:dispatch})
  const state=delivered.state
  const locallySuppressed=state==='suppressed'&&('deliveries' in delivered||'outcome' in delivered&&Array.isArray(delivered.outcome?.deliveries))
  result=state==='complete'||state==='sent'||locallySuppressed?{state:'complete',...(state==='suppressed'?{detail:'Development mail was suppressed; no external delivery occurred'}:{})}
   :state==='recipient_changed'?{state:'cancelled',detail:plan?reviewNotice:'Notification audience changed or could not be verified. Review the requester and prior deliveries before following up.'}
   :state==='not_configured'?{state:'not_delivered',detail:'Not sent: outbound email is off for this installation'}
   :state==='no_recipient'?{state:'not_delivered',detail:customer?'Not sent: no proven eligible customer address':'Not sent: no current permitted member is eligible for this notice'}
   :state==='do_not_write'?{state:'not_delivered',detail:'Not sent: this person asked not to be written to'}
   :state==='disabled'?{state:'not_delivered',detail:'Not sent: ticket email is disabled'}
   :state==='cancelled'&&hold&&await env.DB.prepare(`SELECT 1 WHERE ${hold.sql}`).bind(...hold.params).first()?heldNotice
   :state==='cancelled'||state==='not_new_request'||state==='suppressed'?{state:'cancelled',detail:'Ticket, recipient or workflow changed before the delivery claim'}
   :state==='failed'||state==='template_error'?{state:'failed',detail:state==='template_error'?'Notification template could not be rendered':'Email delivery failed'}
   :{state:'uncertain',detail:'Delivery outcome is unknown; automatic replay is forbidden'}
 }catch{result={state:'uncertain',detail:'Delivery outcome is unknown; automatic replay is forbidden'}}
 await env.DB.prepare('UPDATE workflow_notifications SET state=?,detail=?,updated_at=? WHERE id=? AND project_id=?').bind(result.state,result.detail??null,workflowNow(env),id,projectId).run()
 return result
}

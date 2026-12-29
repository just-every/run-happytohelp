import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {customerNoticeAddress,notificationRecipients,type NotificationContact} from '../integrations/notification-recipients'
import {noticeInputsSql} from './notify-inputs'
import {legacyCustomerNoticeSql} from './run-origin'

export const changeNoticeProofs=Symbol('workflow notices on this ticket change')
export const reviewNotice='Notice stopped. The recipients or permission changed or could not be confirmed. Check prior deliveries and review the current ticket and recipients before any new message.'

// The approval and the sender use the same automatic-mail proof and opt-outs.
// Only a digest goes into the ticket operation. Never reconstruct one from
// display text, an old decision, or the address on a contact today.
export async function noticeAudience(env:Env,projectId:string,conversationId:string){
 const facts=await env.DB.prepare(noticeInputsSql).bind(conversationId,projectId).first<string>('facts')
 if(!facts)return null
 const ticket=JSON.parse(facts)
 const contacts:NotificationContact[]=ticket.contacts
 const {recipients}=notificationRecipients(contacts.filter(c=>c.notice_eligible===1),undefined,undefined,
  c=>customerNoticeAddress(c,ticket.channel==='widget'?ticket.contact_id:undefined))
 return {facts,ticket,recipients}
}

type Audience=NonNullable<Awaited<ReturnType<typeof noticeAudience>>>
export function changeNoticeDigest(audience:Audience,rule:string,version:number,index:number,kind:string){
 const {ticket,recipients}=audience
 return hashToken(JSON.stringify([ticket.project_id,ticket.id,ticket.contact_id,rule,version,index,kind,
  recipients.map(({id,email})=>[id,email])]))
}

// A later standing approval cannot supply missing evidence for this change.
// Correlate even same-millisecond events by their committed ticket version.
// A one-change yes can be executing while its synchronous notice runs.
// Once refused, the operation cannot borrow standing from another change.
// Only an operation without reviewers can run under general permission.
const permission=`EXISTS(
 SELECT 1 FROM workflow_runs r JOIN workflow_events e ON r.event_id='event:'||e.id
  AND e.project_id=r.project_id AND e.conversation_id=r.conversation_id AND e.kind='changed' AND e.source='api'
 JOIN ticket_history h ON h.project_id=e.project_id AND h.conversation_id=e.conversation_id AND h.source=e.source AND h.at=e.at
 JOIN h2h_agent_operations op ON op.project_id=e.project_id AND op.target_type='conversation' AND op.target_id=e.conversation_id
  AND json_extract(op.result_json,'$.history_id')=h.id AND json_extract(op.result_json,'$.notice_version')=cast(e.ticket_version AS TEXT)
 JOIN json_each(op.result_json,'$.notice_proofs') proof ON proof.value=?
 WHERE r.id=? AND r.project_id=c.project_id AND r.conversation_id=c.id AND r.rule_id=? AND r.version=? AND r.cursor=?
 AND EXISTS(SELECT 1 FROM agent_door_state st JOIN agent_door_agents ag ON ag.id=op.agent_id
  JOIN memberships member ON member.project_id=op.project_id AND member.user_id=op.sponsor_id
  WHERE st.id=1 AND st.local_paused=0
   AND NOT EXISTS(SELECT 1 FROM agent_door_audit d JOIN json_each(st.envelope,'$.revoked.consents') revoked
    ON revoked.value=json_extract(d.row,'$.consent') WHERE d.id=json_extract(op.result_json,'$.decision_id'))
   AND ag.revoked=0 AND ag.sponsor=op.sponsor_id
   AND (st.envelope IS NULL OR (json_extract(st.envelope,'$.paused')=0 AND json_extract(st.envelope,'$.exp')>unixepoch()
    AND NOT EXISTS(SELECT 1 FROM json_each(st.envelope,'$.revoked.agents') WHERE value=ag.id))))
 AND (json_type(op.result_json,'$.notice_standing') IS NULL OR EXISTS(
  SELECT 1 FROM agent_door_standing_approvals WHERE id=json_extract(op.result_json,'$.notice_standing') AND revoked_at IS NULL))
 AND ((op.approvers_json='[]' AND ${legacyCustomerNoticeSql}) OR EXISTS(
  SELECT 1 FROM agent_door_audit d JOIN agent_door_approvals a ON a.id=json_extract(d.row,'$.approval.id')
  JOIN agent_door_state ds ON ds.id=1 AND ds.local_paused=0
   AND (json_extract(ds.envelope,'$.paused')=0 OR (ds.envelope IS NULL AND NOT EXISTS(SELECT 1 FROM agent_door_business_asks)))
  WHERE d.id=json_extract(op.result_json,'$.decision_id') AND a.state IN ('executing','executed')
   AND json_extract(a.saved,'$.decision_id')=d.id AND json_extract(a.saved,'$.tool')=op.tool
   AND json_extract(a.saved,'$.args.id')=op.target_id
   AND NOT EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=1)
  )))`

export async function changeNoticeGuard(env:Env,runId:string,actionId:string,projectId:string,conversationId:string,kind:string){
 const run=await env.DB.prepare('SELECT rule_id,version,cursor FROM workflow_runs WHERE id=? AND project_id=? AND conversation_id=?')
  .bind(runId,projectId,conversationId).first<{rule_id:string;version:number;cursor:number}>()
 if(!run||actionId!==runId+':action:'+run.cursor)return null
 const audience=await noticeAudience(env,projectId,conversationId)
 if(!audience?.recipients.length)return null
 const proof=await changeNoticeDigest(audience,run.rule_id,run.version,run.cursor,kind)
 return {recipients:audience.recipients,sql:permission,params:[proof,runId,run.rule_id,run.version,run.cursor],
  snapshot:{sql:`(${noticeInputsSql})=? AND EXISTS(SELECT 1 FROM workflow_notifications
   WHERE id=? AND project_id=? AND conversation_id=? AND state='sending')`,
   params:[conversationId,projectId,audience.facts,actionId,projectId,conversationId]}}
}

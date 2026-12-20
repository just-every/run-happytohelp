import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {rulesSql} from './delegated-rule-plan'
import {grantGuard,type V2Grant} from '../../edition/agent-door/effect-authority'
import {noticeReservationGuard,dbNowMs,type NoticeGrant} from '../../edition/agent-door/notice-reservation'
import type {WorkflowGuard} from './actions'
import {prepareWorkflowNotice,digestNotice} from './notify-plan'
import {heldNoticeDetail,workflowNoticeHold} from './notice-hold'

interface BoundNotice {
 operationId:string;projectId:string;conversationId:string;ruleId:string;version:number;index:number
 grant:V2Grant;fingerprint:string;noticeDigest:string;rulesDigest:string
}
export interface DelegatedNoticeRun {operationId:string;ruleId:string;version:number;index:number;runId:string}
export function delegatedNoticeStatement(env:Env,input:BoundNotice,accepted:WorkflowGuard){
 return env.DB.prepare(`INSERT INTO h2h_delegated_notices(operation_id,project_id,conversation_id,rule_id,version,action_index,grant_json,fingerprint,notice_digest,rules_digest)
 SELECT ?,?,?,?,?,?,?,?,?,? WHERE ${accepted.sql}`).bind(input.operationId,input.projectId,input.conversationId,input.ruleId,input.version,input.index,JSON.stringify(input.grant),input.fingerprint,input.noticeDigest,input.rulesDigest,...accepted.params)
}

export async function authorizeWorkflowNotice(env:Env,input:{projectId:string;conversationId:string;kind:string;message?:string;id:string;delegated?:DelegatedNoticeRun},runGuard:WorkflowGuard,runId:string){
 const {projectId,conversationId,id}=input
 const index=Number(id.slice(runId.length+8))
 if(!Number.isSafeInteger(index)||id!==`${runId}:action:${index}`)throw new Error('Unbound workflow action')
 // Select the exact event, rule, immutable version, action index and operation.
 const select=`SELECT n.grant_json,n.fingerprint,n.notice_digest,n.rules_digest,n.rule_id,n.version,n.operation_id
 FROM workflow_runs r JOIN workflow_events e ON e.id=CAST(substr(r.event_id,7) AS INTEGER) AND r.event_id='event:'||e.id AND r.project_id=e.project_id AND r.conversation_id=e.conversation_id
 JOIN h2h_delegated_notices n ON n.project_id=r.project_id AND n.conversation_id=r.conversation_id AND n.rule_id=r.rule_id
  AND n.version=r.version AND e.event_key='delegated-update:'||n.operation_id
 JOIN workflow_rules w ON w.id=r.rule_id AND w.project_id=r.project_id AND w.state='published' AND w.published_version=r.version
 JOIN workflow_rule_versions v ON v.rule_id=w.id AND v.version=r.version AND v.project_id=w.project_id
 JOIN h2h_agent_operations op ON op.id=n.operation_id AND op.project_id=r.project_id AND op.target_id=r.conversation_id
  AND op.target_type='conversation' AND op.tool=json_extract(n.grant_json,'$.tool')
  AND op.agent_id=json_extract(n.grant_json,'$.actor') AND op.sponsor_id=json_extract(n.grant_json,'$.sponsor')
  AND json_array_length(op.approvers_json)=1 AND json_extract(op.approvers_json,'$[0].id')=json_extract(n.grant_json,'$.ownerPerson')
 JOIN ticket_history h ON h.id=json_extract(op.result_json,'$.history_id') AND h.project_id=r.project_id
  AND h.conversation_id=r.conversation_id AND h.source='api' AND h.at=e.at
 WHERE r.id=? AND r.project_id=? AND r.conversation_id=? AND r.cursor=? AND n.action_index=r.cursor
 AND (e.state='complete' AND e.kind='changed' AND e.source='api' AND e.id=json_extract(r.explanation,'$.event')
 AND e.ticket_version=json_extract(r.frontier_json,'$.ticket_version') AND e.revision=json_extract(r.frontier_json,'$.revision')
 AND e.last_message_id IS json_extract(r.frontier_json,'$.last_message_id')
 AND r.lease_until>${dbNowMs})
 AND json_extract(r.explanation,'$.delegatedOperationId')=n.operation_id
 AND json_extract(v.definition_json,'$.actions')=json(r.actions_json)
 AND json_extract(r.actions_json,'$['||r.cursor||'].type')='notify'
 AND json_extract(r.actions_json,'$['||r.cursor||'].kind')=?
 AND json_extract(r.actions_json,'$['||r.cursor||'].message') IS ?
 AND json_extract(r.actions_json,'$['||r.cursor||'].recipient_id') IS NULL`
 const args=[runId,projectId,conversationId,index,input.kind,input.message??null]
 const row=await env.DB.prepare(select).bind(...args).first<{grant_json:string;fingerprint:string;notice_digest:string;rules_digest:string;rule_id:string;version:number;operation_id:string}>()
 if(!row)throw new Error('Unbound workflow notice')
 const marker=input.delegated
 if(marker&&(marker.runId!==runId||marker.index!==index||marker.operationId!==row.operation_id||marker.ruleId!==row.rule_id||marker.version!==row.version))throw new Error('Workflow origin changed')
 const rules=await env.DB.prepare(rulesSql).bind(projectId).first<string>('snapshot')
 if(!rules||await hashToken(rules)!==row.rules_digest)throw new Error('Workflow configuration changed')
 const prepared=await prepareWorkflowNotice(env,input)
 if(await digestNotice(prepared.effect)!==row.notice_digest)throw new Error('Workflow notice changed')
 const grant:NoticeGrant=JSON.parse(row.grant_json)
 if(grant.project!==projectId||grant.ticket!==conversationId)throw new Error('Delegated notice target changed')
 const authority=await grantGuard(env,grant,row.fingerprint)
 const {guard:reservation,actions}=await noticeReservationGuard(env,grant,row.fingerprint,row.operation_id,index,prepared.effect.recipients.length)
 // The reservation covers the entire immutable action list, including actions
 // already completed and repeated addresses in different actions.
 // A held predecessor permits another suppressed receipt only while this
 // same run is fenced. A live send still requires every prior action complete.
 const hold=workflowNoticeHold(projectId,runId)
 const checks:WorkflowGuard[]=[
  {sql:`EXISTS(${authority.sql})`,params:authority.params},
  {sql:`EXISTS(${select} AND n.grant_json=? AND n.fingerprint=? AND n.notice_digest=? AND n.rules_digest=?)`,params:[...args,row.grant_json,row.fingerprint,row.notice_digest,row.rules_digest]},
  {sql:`(${rulesSql})=?`,params:[projectId,rules]},
  prepared.guard,
  {sql:`EXISTS(SELECT 1 FROM conversations c WHERE c.project_id=? AND c.id=? AND (${runGuard.sql}))`,params:[projectId,conversationId,...runGuard.params]},
  // Attempt receipts are keyed by the run ID, so it must be the ID its writer
  // derived from the run's unique rule, version, ticket and event. Binding the
  // version value as the writer did keeps the driver's number text. A run
  // restored under any other ID cannot reach its earlier receipts and is refused.
  {sql:`EXISTS(SELECT 1 FROM workflow_runs WHERE id=? AND project_id=? AND conversation_id=? AND rule_id=? AND version=?
   AND id='workflow:'||?||':'||?||':'||conversation_id||':'||event_id)`,params:[runId,projectId,conversationId,row.rule_id,row.version,row.rule_id,row.version]},
  {sql:`(SELECT count(*) FROM h2h_delegated_notices WHERE operation_id=?)=?
   AND (SELECT count(*) FROM json_each(?) a JOIN h2h_delegated_notices n
    ON n.operation_id=? AND n.project_id=? AND n.conversation_id=? AND n.grant_json=? AND n.fingerprint=? AND n.rules_digest=?
    AND n.rule_id=json_extract(a.value,'$.ruleId') AND n.version=json_extract(a.value,'$.version')
    AND n.action_index=a.key AND n.action_index=json_extract(a.value,'$.index') AND n.notice_digest=json_extract(a.value,'$.digest')
    WHERE a.key>=? OR EXISTS(SELECT 1 FROM workflow_notifications prior WHERE prior.id=?||':action:'||a.key
     AND prior.project_id=n.project_id AND prior.conversation_id=n.conversation_id AND (prior.state='complete'
      OR prior.state='not_delivered' AND prior.detail=? AND ${hold.sql})))=?`,
   params:[row.operation_id,actions.length,JSON.stringify(actions),row.operation_id,projectId,conversationId,row.grant_json,row.fingerprint,row.rules_digest,index,runId,heldNoticeDetail,...hold.params,actions.length]},
  reservation,
 ]
 const eventId='workflow:'+await hashToken(JSON.stringify([projectId,conversationId,id,input.kind,null]))
 return {effect:prepared.effect,checks,eventId,projectId,conversationId}
}

import type {Env} from '../../platform/env'
import type {ReviewedUpdate} from '../tickets/delegated-update'
import {delegatedNoticeStatement} from './notify-provenance'

/** Runs have their ordinary native identity and cursor. Seal the generated event
 * and create only the approved runs in the transaction that updates its ticket.
 * A cron or request arriving after commit can never expand its rule set. */
export function delegatedEventStatements(env:Env,plan:ReviewedUpdate,operationId:string,receipt:string,at:number){
 const {projectId,conversationId,version}=plan.evidence
 const accepted={sql:'EXISTS(SELECT 1 FROM ticket_history WHERE project_id=? AND conversation_id=? AND id=?)',params:[projectId,conversationId,receipt]}
 if(!plan.changed)return []
 const eventKey='delegated-update:'+operationId
 const statements=[env.DB.prepare(`UPDATE workflow_events SET event_key=?,state='complete',rules_done=1,routing_done=1,time_reset_done=1
  WHERE project_id=? AND conversation_id=? AND ticket_version=? AND revision=? AND last_message_id=? AND at=? AND kind='changed'
  AND source='api' AND state='pending' AND ${accepted.sql}`).bind(eventKey,projectId,conversationId,version+1,plan.evidence.revision,plan.evidence.lastMessageId,at,...accepted.params)]
 // Abort the whole batch if the expected native trigger did not journal this change.
 statements.push(env.DB.prepare(`INSERT INTO ik_d1_assertions(ok) SELECT 0 WHERE ${accepted.sql}
  AND NOT EXISTS(SELECT 1 FROM workflow_events WHERE event_key=? AND project_id=? AND conversation_id=? AND ticket_version=?)`).bind(...accepted.params,eventKey,projectId,conversationId,version+1))
 if(plan.evidence.visibility.kind==='internal'){
  // The native history trigger uses the write timestamp to recognize the
  // explicit receipt. Restore public activity time after that trigger journals
  // the change, and keep its single ticket-version advance in both projections.
  statements.push(env.DB.prepare(`UPDATE conversations SET updated_at=? WHERE project_id=? AND id=? AND ${accepted.sql}`)
   .bind(plan.evidence.updatedAt,projectId,conversationId,...accepted.params),
   env.DB.prepare(`UPDATE conversations SET ticket_version=? WHERE project_id=? AND id=? AND ${accepted.sql}`)
   .bind(version+1,projectId,conversationId,...accepted.params))
 }
 for(const {ruleId,version:ruleVersion,definition} of plan.rules){
  statements.push(env.DB.prepare(`INSERT INTO workflow_runs(id,project_id,conversation_id,rule_id,version,event_id,rule_name,state,explanation,actions_json,frontier_json,created_at,updated_at)
   SELECT 'workflow:'||?||':'||?||':'||e.conversation_id||':event:'||e.id,e.project_id,e.conversation_id,?,?,'event:'||e.id,?,'running',
   json_object('delegatedOperationId',?,'event',e.id,'kind',e.kind),?,json_object('ticket_version',e.ticket_version,'revision',e.revision,'last_message_id',e.last_message_id),?,?
   FROM workflow_events e WHERE e.event_key=? AND e.project_id=? AND e.conversation_id=? AND ${accepted.sql}`).bind(ruleId,ruleVersion,ruleId,ruleVersion,definition.name,operationId,JSON.stringify(definition.actions),at,at,eventKey,projectId,conversationId,...accepted.params))
 }
 for(const [i,notice] of plan.evidence.notices.entries()){
  statements.push(delegatedNoticeStatement(env,{operationId,projectId,conversationId,ruleId:notice.ruleId,version:notice.version,index:notice.index,
   grant:plan.grant,fingerprint:plan.fingerprint,noticeDigest:plan.digests[i],rulesDigest:plan.evidence.rulesDigest},accepted))
 }
 return statements
}

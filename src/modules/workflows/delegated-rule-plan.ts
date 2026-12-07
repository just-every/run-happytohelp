import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/errors'
import {evaluateConditions} from './conditions'
import {checkedRule,type RuleDefinition} from './rule-model'
import {type WorkflowGuard} from './actions'
import {digestNotice,prepareWorkflowNotice} from './notify-plan'

export function evidenceUnavailable(reason:string):never {
 throw new ToolRefusal('effect_evidence_unavailable',reason)
}

// Snapshot all published versions, including rules which currently miss. A new
// matching rule, a publication, an order change or a changed owner invalidates it.
export const rulesSql=`SELECT json_group_array(json_array(id,kind,position,version,owner_id,event_after_id,definition_json)) snapshot FROM (
 SELECT r.id,r.kind,r.position,r.published_version version,r.owner_id,v.event_after_id,v.definition_json
 FROM workflow_rules r LEFT JOIN workflow_rule_versions v ON v.rule_id=r.id AND v.project_id=r.project_id AND v.version=r.published_version
 WHERE r.project_id=? AND r.state='published' ORDER BY r.position,r.id)`
const nativeConditions=new Set(['subject','priority','status_id','status_category','channel','brand_id','group_id','assigned_to','requester_id'])
type NativeRule={ruleId:string;version:number;definition:RuleDefinition}
type Notice=Awaited<ReturnType<typeof prepareWorkflowNotice>>['effect']
export type PlannedNotice={ruleId:string;version:number;index:number;notice:Notice}

export async function planUpdateRules(env:Env,projectId:string,before:Record<string,any>,after:Record<string,any>,changed:boolean,historical:boolean){
 const snapshot=await env.DB.prepare(rulesSql).bind(projectId).first<string>('snapshot')
 if(!snapshot)evidenceUnavailable('Published workflow versions are unavailable')
 const rows=JSON.parse(snapshot) as [string,string,number,number,string,number,string][]
 const guards:WorkflowGuard[]=[{sql:`(${rulesSql}) IS ?`,params:[projectId,snapshot]}]
 const rules:NativeRule[]=[],notices:PlannedNotice[]=[],digests:string[]=[]
 for(const [ruleId,kind,,version,,eventAfter,raw] of historical?[]:rows){
  if(!raw||!Number.isSafeInteger(eventAfter)||!Number.isSafeInteger(version)||version<1)evidenceUnavailable('Published workflow version is incomplete')
  // Use the native rule parser. A corrupted or unknown condition/action is held.
  let definition:RuleDefinition
  try{definition=checkedRule(JSON.parse(raw))}catch{evidenceUnavailable('Invalid published workflow definition')}
  if(kind!==definition.kind)evidenceUnavailable('Published workflow kind changed')
  if(kind==='event'&&(!changed||definition.event_kind&&definition.event_kind!=='changed'))continue
  if([...definition.conditions.all,...definition.conditions.any].some(c=>!nativeConditions.has(c.field)))
   evidenceUnavailable('Workflow conditions need additional native evidence')
  if(!evaluateConditions(after,definition.conditions).matched)continue
  if(kind!=='event')evidenceUnavailable('A routing or time workflow can act on the updated ticket')
  // The journal normally executes matches in published order. Independent
  // scheduled runs lack a shared cursor across rules.
  if(rules.length)evidenceUnavailable('Multiple matching workflows require ordered dispatch')
  // Published event_after_id is a committed frontier. A restored/inconsistent
  // definition beyond the next journal ID cannot be projected as a new match.
  guards.push({sql:'coalesce((SELECT next_id FROM workflow_event_sequence WHERE id=1),1)>?',params:[eventAfter]})
  for(const [index,action] of definition.actions.entries()){
   if(action.type!=='notify'||!['customer_update','request_received','solved'].includes(action.kind)||action.recipient_id)
    evidenceUnavailable('A matching workflow has an unclassified action')
   const {effect,guard:noticeGuard}=await prepareWorkflowNotice(env,{projectId,conversationId:before.id,kind:action.kind,message:action.message,ticket:{subject:after.subject,priority:after.priority}})
   if(!effect.recipients.length)evidenceUnavailable('Customer notice has no proven recipient')
   notices.push({ruleId,version,index,notice:effect})
   digests.push(await digestNotice(effect))
   guards.push(noticeGuard)
  }
  rules.push({ruleId,version,definition})
 }
 return {guards,rules,notices,digests,rulesDigest:await hashToken(snapshot)}
}

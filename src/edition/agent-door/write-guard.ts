import type {Actor,Env} from '../../platform/env'
import type {Permission} from '../../modules/access/catalogue'
import {agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'

/** The authority one admitted write commits under: the sponsor's current access, the policy it was decided by and the
 * door's own fence. The admission's stable identity names the native receipt, so a lost answer is recovered from it. */
export async function writeAuthority(env:Env,actor:Actor,ctx:ToolContext,tool:string,permission:Permission,fence?:{sql:string;values:(string|number|null)[]}){
 const authority=await agentAuthority(env,actor,ctx,tool,permission),guard=authority[nativeAgentAuthority]
 guard.operationId=ctx.operationId
 guard.sql+=' AND EXISTS(SELECT 1 FROM h2h_business_project WHERE singleton=1 AND project_id=?)'
 guard.params.push(actor.projectId)
 if(ctx.decidedPolicy){
  const revision=ctx.decidedPolicy.source==='business'?"json_extract(envelope,'$.revision')":'local_revision'
  guard.sql+=` AND EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND ${revision}=?)`
  guard.params.push(ctx.decidedPolicy.revision)
 }
 if(fence){guard.sql+=' AND ('+fence.sql+')';guard.params.push(...fence.values)}
 return authority
}
/** What this admission already committed, or null. */
export async function committedReceipt<T>(env:Env,actor:Actor,ctx:ToolContext,tool:string){
 const row=await env.DB.prepare('SELECT target_id,result_json FROM h2h_agent_operations WHERE id=? AND project_id=? AND tool=? AND agent_id=? AND sponsor_id=?')
  .bind(ctx.operationId,actor.projectId,tool,ctx.agent.id,actor.id).first<{target_id:string;result_json:string}>()
 return row?{target:row.target_id,receipt:JSON.parse(row.result_json) as T}:null
}

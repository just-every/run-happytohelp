import type {Actor,Env} from './env'
import type {ToolContext} from '../vendor/agent-base/modules/agent-door/index.ts'
import {ToolRefusal} from '../vendor/agent-base/modules/agent-door/index.ts'
import {canonical} from '../vendor/agent-base/modules/agent-door/policy/document.ts'
import {accessSql,readAccess,type AccessRow} from '../modules/access/gate'
import type {SqlGuard} from './integration-authority'
import type {Permission} from '../modules/access/catalogue'
import {workspaceFactorMetSql} from '../modules/identity/two-factor/workspace-policy'
/** A server-only capability; no JSON/header/cookie can create this symbol. */
export const nativeAgentAuthority=Symbol('native agent authority')
/** Only attached to the original tool's execution context after the owner's signed, guarded mark. */
export const ownerPressGuard=Symbol('owner press guard')
export interface NativeAgentAuthority {
 [nativeAgentAuthority]:SqlGuard&{ctx:ToolContext;tool:string;projectId:string;operationId:string
  /** Reviewed effect predicates. Each runs as its own statement in the commit batch, within D1's per-statement limits. */
  assertions?:SqlGuard[]}
}
/** A failed assertion aborts the whole batch with IMPORT_ATOMIC_GUARD. */
export function authorityAssertions(env:Env,authority:NativeAgentAuthority){
 return (authority[nativeAgentAuthority].assertions??[]).map(guard=>
  env.DB.prepare(`INSERT INTO ik_d1_assertions(ok) SELECT 0 WHERE NOT coalesce((${guard.sql}),0)`).bind(...guard.params))
}
export function agentOperation(env:Env,authority:NativeAgentAuthority,type:string,id:string,guard:{sql:string;params:unknown[]},nativeReceipt:Record<string,string|readonly string[]>={}){
 const {ctx,tool,operationId,projectId}=authority[nativeAgentAuthority]
 return env.DB.prepare(`INSERT INTO h2h_agent_operations(id,project_id,tool,target_type,target_id,agent_id,agent_name,sponsor_id,sponsor_name,approvers_json,at,result_json) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE ${guard.sql}`).bind(operationId,projectId,tool,type,id,ctx.agent.id,ctx.agent.name,ctx.person.id,ctx.person.name,JSON.stringify(ctx.approvers),Date.now(),JSON.stringify(nativeReceipt),...guard.params)
}
/** Preserve membership, role and policy snapshots when reading or writing native records. */
export async function agentAccessGuard(env:Env,actor:Actor,ctx:Pick<ToolContext,'operationId'|'consent'|'agent'|'grant'|'ownerSponsorGuard'|'held'>,tool:string,permission:Permission,policy?:'signed-business'|'owner-rules'):Promise<SqlGuard>{
 const sponsor=ctx.ownerSponsorGuard,press=(ctx as {[ownerPressGuard]?:SqlGuard})[ownerPressGuard]
 const signed=!!policy||!!sponsor
 // The door writes this audit under the operation ID before it releases admission. A held call keeps that ID, and its
 // approved run adds the audit of the policy it was decided under again. The latest one that is no replay is this run's.
 // One call to the database: a batch counts once, and every guarded write reads this again.
 const [member,assigned,doorState,settings,decided]=await env.DB.batch([env.DB.prepare(accessSql()).bind(actor.projectId,actor.id),
  env.DB.prepare('SELECT mr.role_key,pr.updated_at FROM member_roles mr LEFT JOIN project_roles pr ON pr.project_id=mr.project_id AND pr.id=mr.role_key WHERE mr.project_id=? AND mr.user_id=?').bind(actor.projectId,actor.id),
  env.DB.prepare('SELECT envelope,local_document,local_revision FROM agent_door_state WHERE id=1 AND local_paused=0'),
  env.DB.prepare('SELECT settings_json FROM project_settings WHERE project_id=?').bind(actor.projectId),
  ...(signed?[env.DB.prepare(`SELECT json_extract(row,'$.revision') revision,json_extract(evidence,'$.document') document
   FROM agent_door_audit WHERE agent=? AND json_extract(row,'$.operation_id')=? AND json_extract(row,'$.outcome')<>'replayed' AND json_extract(row,'$.tool')=?
   AND json_extract(row,'$.sponsor.id')=? AND json_extract(row,'$.consent')${policy==='owner-rules'?' IS ':'='}? ORDER BY sequence DESC LIMIT 1`).bind(ctx.agent.id,ctx.operationId,tool,actor.id,ctx.consent??null)]:[])])
 const access=readAccess(member!.results[0] as AccessRow|undefined)
 if(!access?.permissions.has(permission))throw new ToolRefusal('permission_denied')
 const role=assigned!.results[0] as any
 const state=doorState!.results[0] as any
 if(!state)throw new ToolRefusal('agents_paused')
 const envelope=state.envelope?JSON.parse(state.envelope):null
 if(envelope?.paused)throw new ToolRefusal('agents_paused')
 if(envelope?.exp&&envelope.exp*1000<=Date.now())throw new ToolRefusal('policy_unavailable')
 if(envelope?.revoked?.agents?.includes(ctx.agent.id)||ctx.consent&&envelope?.revoked?.consents?.includes(ctx.consent))throw new ToolRefusal('consent_revoked')
 if(signed){
  const decision=decided!.results[0] as {revision:number;document:string|null}|undefined
  const predecessor=ctx.grant?.catalogue==='rer-agent-classes/1'&&envelope?.catalogue==='rer-agent-classes/2'
   ?envelope.effect_adoption?.predecessor:undefined
  // The rules it was decided under: the ones the Business signed, or the ones the owner saved here.
  const [document,revision]=policy==='owner-rules'?[state.local_document&&JSON.parse(state.local_document),state.local_revision]:[predecessor?.document??envelope?.document,envelope?.revision]
  // An answer under the owner's yes to its kind was decided with that yes in the place of the rule that asks him. `asked` holds the
  // policy's own rules, and those are compared (edition/agent-door/kind-policy.ts).
  const {asked,...recorded}=decision?.document?JSON.parse(decision.document):{} as Record<string,unknown>
  if(!document||!decision?.document||revision!==decision.revision||canonical(document)!==canonical(asked?{...recorded,rules:asked}:recorded))throw new ToolRefusal('policy_changed')
 }
 const projectSettings=settings!.results[0] as {settings_json:string}|undefined
 const sql=`SELECT 1 FROM memberships m JOIN users u ON u.id=m.user_id JOIN projects p ON p.id=m.project_id WHERE m.project_id=? AND m.user_id=? AND m.role=?
 AND (SELECT role_key FROM member_roles WHERE project_id=m.project_id AND user_id=m.user_id) IS ?
 AND (SELECT pr.updated_at FROM member_roles mr JOIN project_roles pr ON pr.project_id=mr.project_id AND pr.id=mr.role_key WHERE mr.project_id=m.project_id AND mr.user_id=m.user_id) IS ?
 AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=m.project_id AND (json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL OR json_extract(ps.settings_json,'$.suspended_at') IS NOT NULL))
 AND (SELECT settings_json FROM project_settings WHERE project_id=m.project_id) IS ?
 AND EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND local_paused=0 AND envelope IS ? AND local_document IS ? AND local_revision=?
  AND (envelope IS NULL OR json_extract(envelope,'$.exp')*1000>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)))
 ${ctx.consent?"AND NOT EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=1)":''}
 AND NOT EXISTS(SELECT 1 FROM agent_door_agents WHERE id=? AND revoked=1)
 ${sponsor?`AND EXISTS(${sponsor.sql}) AND ${workspaceFactorMetSql('m.project_id','m.user_id')}`:''}`
 // The yes this write carries out is still its own: one that was given back to the owner, or closed, writes nothing any more.
 return {sql:[sql,...(press?['('+press.sql+')']:[]),...(ctx.held?[ctx.held.sql]:[])].join(' AND '),params:[actor.projectId,actor.id,actor.role,role?.role_key??null,role?.updated_at??null,projectSettings?.settings_json??null,state.envelope,state.local_document,state.local_revision,ctx.agent.id,...(sponsor?.params??[]),...(press?.params??[]),...(ctx.held?.values??[])]}
}

export async function agentAuthority(env:Env,actor:Actor,ctx:ToolContext,tool:string,permission:Permission,policy?:'signed-business'|'owner-rules'):Promise<NativeAgentAuthority>{
 const guard=await agentAccessGuard(env,actor,ctx,tool,permission,policy)
 // A send under the owner's standing approval asserts the row in the native write, so a take-back that lands first refuses it whole.
 const standing=ctx.standing&&{sql:ctx.standing.sql,params:[...ctx.standing.values]}
 return {[nativeAgentAuthority]:{...guard,...(standing?{sql:`${guard.sql} AND ${standing.sql}`,params:[...guard.params,...standing.params],assertions:[standing]}:{}),
  operationId:crypto.randomUUID(),projectId:actor.projectId,ctx,tool}}
}

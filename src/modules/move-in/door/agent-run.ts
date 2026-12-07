import type {Actor,Env} from '../../../platform/env'
import {agentAuthority,nativeAgentAuthority} from '../../../platform/agent-authority'
import {actorFor} from '../../../edition/agent-door/read'
import {ToolRefusal,type ToolContext} from '../../../vendor/agent-base/modules/agent-door/index'
import {requestDatabase} from '../../import-kit/src/d1/budget'
import {apply, status, undo} from '../../import-kit/src/door/jobs'
import {plan} from '../../import-kit/src/door/planning'
import {authorized,doorFence,erasures,loadSnapshot,planRow,schemaCurrent,sql} from '../../import-kit/src/door/store'
import {DoorError,type DoorAction,type DoorRequest,type ImportDoorClaimConfig} from '../../import-kit/src/door/index'
import type {D1Sql} from '../../import-kit/src/d1/types'
import {sha256} from '../../import-kit/src/provenance/identity'
import {nativeTargetsFor} from '../targets'
import {LIMITS,RECORD_LIMITS} from '../types'
import {claimConfiguration,claimedDestination,ownerPredicate,authorizedDatabase,newPlanSource,type ClaimDestination} from './authority'
import {importDoorSource,type DoorVendor} from './source'
import {protectPlan} from './publication'
import {doorReviewDispositions} from '../staff-review'

export const agentImportScope='happytohelp.import'
export const agentUploadPrefix=(ctx:ToolContext,installationId:string,vendor:DoorVendor)=>
 'agent-'+sha256(JSON.stringify([installationId,vendor,ctx.person.id,ctx.agent.id,ctx.clientId]))+'-'

export async function agentImportAccess(env:Env,ctx:ToolContext){
 if(ctx.door!=='mcp'||!ctx.consent||!ctx.scopes.includes(agentImportScope))throw new ToolRefusal('insufficient_scope')
 const actor=await actorFor(env,ctx,'data.import')
 if(actor.role!=='owner'&&actor.role!=='admin')throw new ToolRefusal('permission_denied')
 const claim=claimConfiguration(env,ctx.origin),binding=claim&&await claimedDestination(env,claim)
 if(!claim||!binding||binding.project_id!==actor.projectId)throw new ToolRefusal('not_found')
 if(!await env.DB.prepare('SELECT 1 FROM ik_door_settings WHERE installation_id=? AND enabled=1').bind(claim.installationId).first())throw new ToolRefusal('not_found')
 return {actor,claim,binding}
}

export interface ImportAdmission {actor:Actor;claim:ImportDoorClaimConfig;binding:ClaimDestination}
const generalGate=({claim}:ImportAdmission)=>sql('EXISTS(SELECT 1 FROM ik_door_settings WHERE installation_id=? AND enabled=1)',claim.installationId)

/** Native predicates survive the awaited planning and commit with every kit batch. */
export async function agentImportRequest(env:Env,ctx:ToolContext,vendor:DoorVendor,action:DoorAction,uploadId?:string){
 const admission=await agentImportAccess(env,ctx)
 return importRequest(env,ctx,vendor,action,admission,{gate:generalGate(admission),tool:agentImportScope},uploadId)
}

/** One kit request under the acting person's native authority. The lane's gate
 * (the general import switch, or a signed work order) joins every batch. */
export async function importRequest(env:Env,ctx:ToolContext,vendor:DoorVendor,action:DoorAction,{actor,claim,binding}:ImportAdmission,lane:{gate:D1Sql;tool:string;policy?:'signed-business'},uploadId?:string){
 const capability=await agentAuthority(env,actor,ctx,lane.tool,'data.import',lane.policy)
 const sponsor=capability[nativeAgentAuthority],owner=ownerPredicate(claim,binding)
 const authority=sql(`(${owner.sql}) AND EXISTS(${sponsor.sql})
  AND EXISTS(SELECT 1 FROM h2h_business_project WHERE singleton=1 AND project_id=? AND owner_user_id=?)
  AND EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=0)
  AND (?=? OR EXISTS(SELECT 1 FROM bs_team WHERE operator_id=? AND business_id IS NOT NULL AND state IN ('active','invited')))
  AND (${lane.gate.sql})`,...owner.params??[],...sponsor.params,binding.project_id,binding.owner_id,actor.id,binding.owner_id,actor.id,...lane.gate.params??[])
 const extra:ReturnType<typeof sql>[]=[]
 let sourceHash:string|undefined
 const db=authorizedDatabase(env.DB,authority,queries=>[...extra,...newPlanSource(queries,claim.installationId,vendor,uploadId,sourceHash)],true)
 const database=requestDatabase(db)
 await schemaCurrent(database)
 const epoch=await erasures(database,binding.project_id)
 const fence=doorFence(claim.installationId,vendor,binding.project_id,epoch)
 const reader=importDoorSource({...env,DB:database as D1Database},binding.project_id,binding.owner_id,vendor,hash=>{
  sourceHash=hash
  extra.push(sql('NOT EXISTS(SELECT 1 FROM move_in_contact_keys WHERE project_id=? AND email_digest IS NULL)',binding.project_id))
 },actor.id)
 const limits={maxBytes:LIMITS.inputBytes,maxRecords:LIMITS.records,maxRecordBytes:RECORD_LIMITS.recordBytes}
 const request:DoorRequest={options:{...reader.source,database,destination:binding.project_id,ownerPrincipalId:binding.owner_id,targets:nativeTargetsFor(actor.id),limits,reversalPolicy:'strict'},via:'grant',epoch,
  access:{installationId:claim.installationId,namespace:vendor,action,email:actor.id===binding.owner_id?claim.expectedEmail:ctx.person.email,maxBytes:limits.maxBytes,maxRecords:limits.maxRecords,maxChunks:32},
  authority:sql(`(${authority.sql}) AND (${fence.sql})`,...authority.params??[],...fence.params??[])}
 await authorized(request)
 return {request,extra,reader,actor}
}

export const actions={plan,apply,status,undo}
export type AgentImportAction=keyof typeof actions

/** Plan and status answers carry review dispositions, never source values. */
export async function reviewedResult(request:DoorRequest,action:string,result:any){
 if(action!=='plan'&&action!=='status')return result
 const snapshot=await loadSnapshot(request,await planRow(request,result.planId)).catch(error=>{
  if(action==='status'&&error instanceof DoorError&&error.code==='snapshot_withdrawn')return null
  throw error
 })
 if(!snapshot)return result
 const {unmapped,counts,diagnostics}=doorReviewDispositions(snapshot.plan)
 return {...result,...(action==='plan'?{counts,diagnostics}:{}),...('job' in result&&result.job?{job:{...result.job,counts}}:{}),
  unmapped:unmapped.map(entry=>({kind:entry.source.kind,sourceId:entry.source.sourceId,reasons:entry.unmapped.map(item=>item.reason)}))}
}

/** Keep the same custody check on live execution and the Agent Door's cached
 * result path. IDs alone cannot reveal another agent's file or report. */
export async function assertAgentImportTarget(env:Env,ctx:ToolContext,vendor:DoorVendor,action:AgentImportAction,id:string){
 const {claim,binding}=await agentImportAccess(env,ctx),prefix=agentUploadPrefix(ctx,claim.installationId,vendor)
 const source=action==='plan'?'u.id=?':'EXISTS(SELECT 1 FROM ik_door_plans p WHERE p.id=? AND p.installation_id=u.installation_id AND p.namespace=u.namespace AND p.bundle_sha256=u.bundle_sha256)'
 const owns=await env.DB.prepare(`SELECT 1 FROM ik_door_uploads u WHERE u.installation_id=? AND u.namespace=? AND substr(u.id,1,length(?))=? AND ${source} LIMIT 1`).bind(claim.installationId,vendor,prefix,prefix,id).first()
 if(!owns)throw new ToolRefusal('not_found')
 return {claim,binding}
}

export async function reviewedAgentImportMeasure(env:Env,ctx:ToolContext,vendor:DoorVendor,action:'apply'|'undo',id:string){
 await assertAgentImportTarget(env,ctx,vendor,action,id)
 const {request}=await agentImportRequest(env,ctx,vendor,action)
 try{
  const snapshot=await loadSnapshot(request,await planRow(request,id))
  const effects=snapshot.plan.entries.flatMap(entry=>entry.effects)
  return new Set(effects.filter(effect=>action==='undo'||effect.targetKind==='staff').map(effect=>`${effect.targetKind}/${effect.targetId}`)).size
 }catch(error){
  if(error instanceof DoorError)throw new ToolRefusal(error.code,error.code,error.details)
  throw error
 }
}

export async function runAgentImport(env:Env,ctx:ToolContext,vendor:DoorVendor,action:AgentImportAction,input:Record<string,string>){
 await assertAgentImportTarget(env,ctx,vendor,action,input.planId??input.uploadId)
 const admitted=await agentImportRequest(env,ctx,vendor,action,input.uploadId)
 return executeImport(admitted,ctx,action,input,'agent:'+sha256(JSON.stringify([ctx.person.id,ctx.agent.id,ctx.clientId,input.planId,input.reviewedFingerprint])))
}

/** Run one kit action. Apply binds its reviewed fingerprint to this lane's approval record. */
export async function executeImport({request,extra,reader,actor}:Awaited<ReturnType<typeof importRequest>>,ctx:ToolContext,action:AgentImportAction,input:Record<string,string>,approvalRecordId:string){
 const {database}=request.options,vendor=request.access.namespace
 try{
  if(action==='apply'||action==='undo')extra.push(...await protectPlan(request,action,input.planId,actor.id))
  if(action==='apply'){
   const approval=await database.prepare('SELECT a.approval_id,a.approved_at FROM ik_door_approvals a JOIN ik_door_plans p ON p.id=a.plan_id WHERE p.id=? AND p.installation_id=? AND p.namespace=?').bind(input.planId,request.access.installationId,vendor).first<{approval_id:string;approved_at:string}>()
   if(approval&&approval.approval_id!==approvalRecordId)throw new DoorError('approval_mismatch',409)
   request.access={...request.access,fingerprint:input.reviewedFingerprint,approvalRecordId,approvedAt:approval?.approved_at??new Date(ctx.now()).toISOString()}
  }
  const result=await actions[action](request,input)
  await authorized(request)
  return await reviewedResult(request,action,result)
 }catch(error){
  if(reader.refusal==='source_erased'&&action==='plan'){
   const keys=[input.uploadId,request.access.installationId,vendor]
   await database.batch([
    database.prepare('DELETE FROM ik_door_chunks WHERE upload_id IN (SELECT id FROM ik_door_uploads WHERE id=? AND installation_id=? AND namespace=?)').bind(...keys),
    database.prepare('DELETE FROM ik_door_uploads WHERE id=? AND installation_id=? AND namespace=?').bind(...keys)
   ])
  }
  if(error instanceof DoorError)throw new ToolRefusal(error.code,error.code,error.details)
  throw error
 }
}

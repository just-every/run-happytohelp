import type {Env} from '../../../../platform/env'
import {ToolRefusal,type ToolContext} from '../../../../vendor/agent-base/modules/agent-door/index'
import {cancel,reconcile} from '../../../import-kit/src/door/jobs'
import {DoorError,type DoorRequest} from '../../../import-kit/src/door/index'
import {authorized,loadSnapshot,planRow,sql,transact} from '../../../import-kit/src/door/store'
import {sha256} from '../../../import-kit/src/provenance/identity'
import {executeImport,type AgentImportAction} from '../agent-run'
import {catchupAccess,catchupRequest,catchupUploadPrefix} from './access'
import {sourceManifest} from './manifest'

export type CatchupAction=AgentImportAction|'reconcile'
const refusal=(error:unknown)=>error instanceof DoorError?new ToolRefusal(error.code,error.code,error.details):error

/** An upload is this order's only when this manager staged it under this
 * order's custody prefix; a plan only when this order's lineage recorded it. */
export async function assertCatchupTarget(env:Env,ctx:ToolContext,action:CatchupAction,id:string){
 const admission=await catchupAccess(env,ctx),prefix=catchupUploadPrefix(admission,ctx),{order,claim}=admission
 const owned=action==='plan'
  ?await env.DB.prepare("SELECT 1 FROM ik_door_uploads WHERE id=? AND installation_id=? AND namespace='zendesk' AND substr(id,1,length(?))=?").bind(id,claim.installationId,prefix,prefix).first()
  :await env.DB.prepare(`SELECT 1 FROM h2h_import_order_plans l JOIN ik_door_plans p ON p.id=l.plan_id AND p.installation_id=? AND p.namespace='zendesk'
    JOIN ik_door_uploads u ON u.id=l.upload_id AND u.installation_id=p.installation_id AND u.namespace=p.namespace AND u.bundle_sha256=p.bundle_sha256
    WHERE l.order_digest=? AND l.plan_id=? AND l.agent_id=? AND substr(u.id,1,length(?))=?`).bind(claim.installationId,order.digest,id,ctx.agent.id,prefix,prefix).first()
 if(!owned)throw new ToolRefusal('not_found')
 return admission
}

/** Base keeps reviewed plans immutable; the order adds that a plan covers its
 * exact source and changes no staff access. */
async function coverage(request:DoorRequest,planId:string,expected:string){
 const snapshot=await loadSnapshot(request,await planRow(request,planId))
 const manifest=sourceManifest(snapshot.plan.entries)
 const staff=snapshot.plan.entries.some(entry=>entry.effects.some(effect=>effect.targetKind==='staff'))
 return {manifest,staff,matches:manifest.digest===expected&&!staff}
}

export async function measureCatchup(env:Env,ctx:ToolContext,action:'apply'|'undo',id:string){
 await assertCatchupTarget(env,ctx,action,id)
 const {request}=await catchupRequest(env,ctx,action,'',undefined)
 try{
  const snapshot=await loadSnapshot(request,await planRow(request,id)),effects=snapshot.plan.entries.flatMap(entry=>entry.effects)
  return new Set(effects.filter(effect=>action==='undo'||effect.targetKind==='staff').map(effect=>`${effect.targetKind}/${effect.targetId}`)).size
 }catch(error){throw refusal(error)}
}

export async function runCatchup(env:Env,ctx:ToolContext,action:CatchupAction,input:Record<string,string>,tool:string){
 await assertCatchupTarget(env,ctx,action,input.planId??input.uploadId)
 const admitted=await catchupRequest(env,ctx,action==='reconcile'?'reconcile':action,tool,'signed-business',input.uploadId)
 const {request,admission}=admitted,{order}=admission
 if(action==='reconcile'){
  try{
   const result=await reconcile(request,{planId:input.planId}) as any
   await authorized(request)
   const byKind:Record<string,number>={}
   for(const row of result.sourceIds??[])byKind[row.kind]=(byKind[row.kind]??0)+1
   return {...result,order:order.digest,counts:{...result.counts,nativeByKind:result.counts.byKind,byKind}}
  }catch(error){throw refusal(error)}
 }
 if(action==='apply'){
  const job=await request.options.database.prepare('SELECT job_id FROM ik_door_plans WHERE id=?').bind(input.planId).first<{job_id:string|null}>()
  if(!job?.job_id){
   const covered=await coverage(request,input.planId,order.source_manifest).catch(error=>{throw refusal(error)})
   if(!covered.matches)throw new ToolRefusal(covered.staff?'order_staff_effect_refused':'order_source_mismatch')
  }
 }
 const approval='catchup:'+sha256(JSON.stringify([order.digest,ctx.person.id,ctx.agent.id,input.planId,input.reviewedFingerprint]))
 const result=await executeImport(admitted,ctx,action,input,approval)
 if(action!=='plan')return {...result,order:order.digest}
 const covered=await coverage(request,result.planId,order.source_manifest).catch(error=>{throw refusal(error)})
 if(!covered.matches){
  await discardPlan(request,result.planId,catchupUploadPrefix(admission,ctx))
  throw new ToolRefusal(covered.staff?'order_staff_effect_refused':'order_source_mismatch','order_source_mismatch',{expected:order.source_manifest,actual:covered.manifest.digest,records:covered.manifest.records,byKind:covered.manifest.byKind})
 }
 await transact(request.options.database,request.authority,[sql('INSERT INTO h2h_import_order_plans(order_digest,plan_id,upload_id,manifest,agent_id,at) VALUES(?,?,?,?,?,?) ON CONFLICT(order_digest,plan_id) DO NOTHING',
  order.digest,result.planId,input.uploadId,covered.manifest.digest,ctx.agent.id,ctx.now())])
 return {...result,order:order.digest,manifest:covered.manifest}
}

/** A plan outside the order is cancelled with its private upload in one fenced batch. */
async function discardPlan(request:DoorRequest,planId:string,prefix:string){
 const {database:db}=request.options,{installationId,namespace}=request.access
 const hash=(await db.prepare('SELECT bundle_sha256 hash FROM ik_door_plans WHERE id=?').bind(planId).first<{hash:string}>())?.hash
 const removable=`installation_id=?1 AND namespace=?2 AND bundle_sha256=?3 AND substr(id,1,length(?4))=?4
  AND NOT EXISTS(SELECT 1 FROM ik_door_plans WHERE installation_id=?1 AND namespace=?2 AND bundle_sha256=?3)`
 const cleanup=[
  db.prepare(`DELETE FROM ik_door_chunks WHERE upload_id IN (SELECT id FROM ik_door_uploads WHERE ${removable})`).bind(installationId,namespace,hash,prefix),
  db.prepare(`DELETE FROM ik_door_uploads WHERE ${removable}`).bind(installationId,namespace,hash,prefix),
 ]
 const database={...db,batch:(statements:Parameters<typeof db.batch>[0])=>db.batch([...statements,...cleanup])}
 await cancel({...request,options:{...request.options,database}},{planId}).catch(error=>{throw refusal(error)})
}

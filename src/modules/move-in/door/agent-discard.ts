import type {Env} from '../../../platform/env'
import {ToolRefusal,type ToolContext} from '../../../vendor/agent-base/modules/agent-door/index'
import {cancel} from '../../import-kit/src/door/jobs'
import {DoorError} from '../../import-kit/src/door/index'
import type {DoorRequest} from '../../import-kit/src/door/index'
import type {Run} from '../types'
import {discardableUpload,discardReview,type DiscardWriter} from '../discard'
import {agentImportAccess,agentImportRequest,agentUploadPrefix} from './agent-run'
import type {DoorVendor} from './source'

/** Reviews nobody approved, which discard removes without writing to the workspace:
 * this agent's door plans that were never applied, and the acting person's own
 * Ready uploads under Settings → Move in → Your imports. */
export async function agentReviews(env:Env,ctx:ToolContext,vendor:DoorVendor){
 const {actor,claim}=await agentImportAccess(env,ctx),prefix=agentUploadPrefix(ctx,claim.installationId,vendor)
 const plans=(await env.DB.prepare(`SELECT p.id,u.name FROM ik_door_plans p JOIN ik_door_uploads u ON u.installation_id=p.installation_id AND u.namespace=p.namespace AND u.bundle_sha256=p.bundle_sha256
  WHERE p.installation_id=? AND p.namespace=? AND substr(u.id,1,length(?))=? AND p.complete=1 AND p.job_id IS NULL
  AND NOT EXISTS(SELECT 1 FROM ik_jobs j WHERE j.operation_key='door:'||p.id) AND NOT EXISTS(SELECT 1 FROM ik_door_approvals a WHERE a.plan_id=p.id)
  AND NOT EXISTS(SELECT 1 FROM ik_door_apply_failures f WHERE f.plan_id=p.id) ORDER BY p.rowid LIMIT 100`).bind(claim.installationId,vendor,prefix,prefix).all<{id:string;name:string}>()).results
 const runs=(await env.DB.prepare(`SELECT id,filename,state,created_at,json_extract(plan_json,'$.counts') counts FROM move_in_runs WHERE project_id=? AND actor_id=? AND vendor=? AND state IN ('ready','discarding') AND ${discardableUpload} ORDER BY created_at LIMIT 100`).bind(actor.projectId,actor.id,vendor).all<{id:string;filename:string;state:string;created_at:number;counts:string|null}>()).results
 return {reviews:[
  ...plans.map(plan=>({kind:'plan',id:plan.id,name:plan.name})),
  ...runs.map(run=>({kind:'upload',id:run.id,name:run.filename,state:run.state,createdAt:run.created_at,counts:run.counts?JSON.parse(run.counts):null}))]}
}

/** An id is the acting person's own Ready upload, or this agent's never-applied
 * door plan. Every write is fenced by the same agent authority as the door's own. */
export async function agentDiscard(env:Env,ctx:ToolContext,vendor:DoorVendor,id:string){
 const {request,actor}=await agentImportRequest(env,ctx,vendor,'cancel')
 const run=await env.DB.prepare('SELECT * FROM move_in_runs WHERE id=? AND project_id=? AND actor_id=? AND vendor=?').bind(id,actor.projectId,actor.id,vendor).first<Run>()
 try{
  if(run){
   // The door's database guards every batch with this agent's authority.
   await discardReview(env,run,request.options.database as DiscardWriter).catch(error=>{throw new ToolRefusal('discard_refused',error instanceof Error?error.message:'discard_refused')})
   return {kind:'upload',id,state:'discarded'}
  }
  const result=await discardPlan(request,ctx,vendor,id)
  return {kind:'plan',id,state:result.state}
 }catch(error){
  if(error instanceof DoorError)throw new ToolRefusal(error.code==='plan_cancel_refused'?'discard_refused':error.code,error.code,error.details)
  throw error
 }
}

async function discardPlan(request:DoorRequest,ctx:ToolContext,vendor:DoorVendor,id:string){
 const {database:db,destination}=request.options,{installationId,namespace}=request.access
 const prefix=agentUploadPrefix(ctx,installationId,vendor)
 const owned=await db.prepare(`SELECT p.bundle_sha256 hash FROM ik_door_plans p
  JOIN ik_door_uploads u ON u.installation_id=p.installation_id AND u.namespace=p.namespace AND u.bundle_sha256=p.bundle_sha256
  WHERE p.id=? AND p.installation_id=? AND p.namespace=? AND substr(u.id,1,length(?))=? LIMIT 1`)
  .bind(id,installationId,namespace,prefix,prefix).first<{hash:string}>()
 if(!owned)throw new ToolRefusal('not_found')
 const {hash}=owned
 const removable=`installation_id=?1 AND namespace=?2 AND bundle_sha256=?3 AND substr(id,1,length(?4))=?4
  AND NOT EXISTS(SELECT 1 FROM ik_door_plans WHERE installation_id=?1 AND namespace=?2 AND bundle_sha256=?3)`
 const cleanup=[
  db.prepare(`DELETE FROM ik_door_chunks WHERE upload_id IN (SELECT id FROM ik_door_uploads WHERE ${removable})`).bind(installationId,namespace,hash,prefix),
  db.prepare(`DELETE FROM ik_door_uploads WHERE ${removable}`).bind(installationId,namespace,hash,prefix),
  db.prepare(`DELETE FROM h2h_import_door_identities WHERE project_id=?1 AND bundle_sha256=?2
   AND NOT EXISTS(SELECT 1 FROM ik_door_uploads WHERE bundle_sha256=?2)
   AND NOT EXISTS(SELECT 1 FROM ik_door_plans WHERE bundle_sha256=?2)
   AND NOT EXISTS(SELECT 1 FROM ik_door_archives WHERE bundle_sha256=?2)`).bind(destination,hash)
 ]
 // Base cancels an unapproved plan in one fenced transaction. Add source
 // cleanup to that same batch so a cut-off request leaves a retryable review.
 const database={...db,batch:(statements:Parameters<typeof db.batch>[0])=>db.batch([...statements,...cleanup])}
 return cancel({...request,options:{...request.options,database}},{planId:id})
}

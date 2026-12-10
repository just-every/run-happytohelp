import type {Env} from '../../../platform/env'
import type {LegacyPackageManifest} from '../worker-contract'
import {refuse} from './errors'
import {getRun,enqueue,view,runAuthority,type Run} from './state'
import {firstOwnerPredicate,expectedOwnerEmail} from '../adoption/authority'
import {getAdoption} from '../adoption/store'
import {renewCustody,activeCustody,type Custody} from '../custody'
import {dbNow} from '../lease'
import {result} from './result'

/** Who controls a run: a native owner/admin session, or the owner's Business
 * agent principal. Each door authenticates its caller before reaching here. */
export interface RunActor {project_id:string;actor_id:string;session_hash:string}
export interface RunPackage {sha:string;id:string;version:1|2;manifest:LegacyPackageManifest;held:Custody|null}

export async function controlCommit(env:Env,run:Pick<Run,'id'|'project_id'|'actor_id'|'session_hash'>&Partial<Run>,statements:D1PreparedStatement[],expected?:{version:number;state:string}){
 const a=runAuthority(run,expectedOwnerEmail(env)),guard=expected?` AND EXISTS(SELECT 1 FROM legacy_import_worker_runs WHERE id=? AND version=? AND state=?)`:''
 try{return await env.DB.batch([env.DB.prepare(`INSERT INTO ik_d1_assertions(ok) SELECT (${a.sql})${guard}`).bind(...a.params,...(expected?[run.id,expected.version,expected.state]:[])),...statements,env.DB.prepare('DELETE FROM ik_d1_assertions')])}
 catch(error){if(expected){const current=await getRun(env,run.id);if(current?.version!==expected.version||current?.state!==expected.state)refuse('run_state_conflict')}throw error}
}

/** A v2 package runs only under the exact principal that approved it. */
async function requireApproval(env:Env,actor:RunActor,{sha,version}:RunPackage){
 if(version!==2)return
 const approved=await getAdoption(env.DB,sha)
 if(!approved||approved.session_hash!==actor.session_hash||approved.approver_id!==actor.actor_id)refuse('adoption_approval_required')
}
function destination(pkg:RunPackage,actor:RunActor){if(pkg.version===1&&pkg.manifest.source.projectId!==actor.project_id)refuse('destination_policy_required')}

export async function startRun(env:Env,actor:RunActor,pkg:RunPackage,input:Record<string,unknown>){
 const {sha,id,manifest,held,version}=pkg
 if(input.approvedManifestSha256!==sha)refuse('approval_mismatch')
 destination(pkg,actor)
 await requireApproval(env,actor,pkg)
 if(Object.keys(input).some(key=>!['approvedManifestSha256','excludeTables','replay'].includes(key))||input.replay!==undefined&&typeof input.replay!=='boolean')refuse('invalid_request',400)
 const exclude=input.excludeTables??['ai_usages'];if(!Array.isArray(exclude)||exclude.length>1||exclude.some(value=>value!=='ai_usages'))refuse('invalid_request',400)
 let run=await getRun(env,id)
 if(run){
  if(run.project_id!==actor.project_id)refuse('run_not_found',404)
  if(run.exclude_json!==JSON.stringify(exclude))refuse('run_options_conflict')
  if(run.contract_version!==version)refuse('unsupported_contract_version')
  if(run.state!=='complete'||!input.replay)return {status:200,run}
  await controlCommit(env,{...run,...actor},[env.DB.prepare(`UPDATE legacy_import_worker_runs SET state='queued',phase='verify_package',cursor_json='{}',attempt=attempt+1,version=version+1,actor_id=?,session_hash=?,lease_token=NULL,lease_until=NULL,next_at=0,error_code=NULL,completed_at=NULL,verified_at=NULL,work_before_json=NULL,work_after_json=NULL,objects_json='{}',metrics_json='{}' WHERE id=? AND version=? AND state='complete'`).bind(actor.actor_id,actor.session_hash,id,run.version),env.DB.prepare('UPDATE legacy_import_worker_parts SET verified=0,loaded_rows=0,preflight_rows=0,applied_rows=0,checked_rows=0 WHERE run_id=?').bind(id),env.DB.prepare('UPDATE legacy_import_worker_counts SET journal_rows=0,mapped_rows=0,archived_rows=0,erased_rows=0,applied_rows=0,replayed_rows=0,holds=0 WHERE run_id=?').bind(id)],{version:run.version,state:'complete'})
 }else{
  const other=await env.DB.prepare("SELECT 1 FROM legacy_import_worker_runs WHERE project_id=? AND state IN ('queued','running','paused')").bind(actor.project_id).first();if(other)refuse('run_state_conflict')
  const now=Date.now(),mode=manifest.source.delta!==undefined||manifest.source.since!==undefined?'delta':'full'
  await controlCommit(env,{id,...actor,contract_version:version,manifest_sha256:sha,source_project_id:manifest.source.projectId},[env.DB.prepare(`INSERT INTO legacy_import_worker_runs(id,contract_version,manifest_sha256,project_id,source_project_id,actor_id,session_hash,mode,exclude_json,state,phase,created_at,updated_at,started_at) VALUES(?,?,?,?,?,?,?,?,?,'queued','verify_package',?,?,?)`).bind(id,version,sha,actor.project_id,manifest.source.projectId,actor.actor_id,actor.session_hash,mode,JSON.stringify(exclude),now,now,now)])
 }
 run=(await getRun(env,id))!;if(held)await renewCustody(env,{sha,generation:held.generation},{projectId:actor.project_id,actorId:actor.actor_id,sessionHash:actor.session_hash},'resume');await enqueue(env,run);return {status:202,run}
}

export async function resumeRun(env:Env,actor:RunActor,pkg:RunPackage,input:Record<string,unknown>){
 const {sha,id,held,version}=pkg
 if(input.approvedManifestSha256!==sha)refuse('approval_mismatch')
 destination(pkg,actor)
 await requireApproval(env,actor,pkg)
 const run=await getRun(env,id);if(!run||run.project_id!==actor.project_id)refuse('run_not_found',404)
 if(run.contract_version!==version)refuse('unsupported_contract_version')
 if(run.state==='complete'||run.state==='queued'||run.state==='running')return {status:200,run}
 if(await env.DB.prepare("SELECT 1 FROM legacy_import_worker_runs WHERE project_id=? AND id<>? AND state IN ('queued','running','paused')").bind(actor.project_id,id).first())refuse('run_state_conflict')
 await controlCommit(env,{...run,...actor},[env.DB.prepare(`UPDATE legacy_import_worker_runs SET state='queued',actor_id=?,session_hash=?,version=version+1,lease_token=NULL,lease_until=NULL,error_code=NULL,next_at=0,updated_at=${dbNow} WHERE id=? AND version=?`).bind(actor.actor_id,actor.session_hash,id,run.version)])
 const resumed=(await getRun(env,id))!;if(held)await renewCustody(env,{sha,generation:held.generation},{projectId:actor.project_id,actorId:actor.actor_id,sessionHash:actor.session_hash},'resume');await enqueue(env,resumed);return {status:202,run:resumed}
}

/** The run's verified outcome. Installation-wide work counts and diagnostics
 * go only to the original installation owner's own principal. */
export async function runResult(env:Env,actor:RunActor,held:Custody|null,run:Run){
 const value=await result(env,run)
 const owner=firstOwnerPredicate({actorId:actor.actor_id,sessionHash:actor.session_hash,setupProjectId:actor.project_id,expectedEmail:expectedOwnerEmail(env)})
 const installationOwner=!!await env.DB.prepare(owner.sql).bind(...owner.params!).first()
 const {diagnostics,work,...scoped}=value
 const source=held?!!await env.DB.prepare(`SELECT 1 FROM legacy_package_custody c WHERE manifest_sha256=? AND ${activeCustody}`).bind(run.manifest_sha256).first():true
 return {...scoped,run:{...value.run,canResume:value.run.canResume&&source},...(installationOwner?{diagnostics,work}:{work:{before:{},after:null,delta:null,unchanged:null},diagnosticsUnavailable:'installation_owner_required'}),...(held?{sourceCustody:{status:!source&&['ready','admitting'].includes(held.status)?Math.min(held.expires_at,held.absolute_expires_at)<=Date.now()?'expired':'invalidated':held.status,expiresAt:held.expires_at,absoluteExpiresAt:held.absolute_expires_at,sourcePurged:held.status==='purged',invalidated:!source,cleanupPending:!source&&held.status!=='purged',canResume:source&&value.run.canResume},...(run.contract_version===2?{adoption:{destinationProjectId:run.source_project_id,membershipPolicy:'historical memberships; no access created'}}:{syntheticOnly:true,cleanupOnly:true})}:{syntheticOnly:true})}
}
export {view}

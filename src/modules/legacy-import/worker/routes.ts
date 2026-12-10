import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv} from '../../../platform/env'
import {importActor} from '../../move-in/routes'
import {memberAccess} from '../../access/gate'
import {LEGACY_ROUTE,LEGACY_LIMITS} from '../worker-contract'
import {readManifest} from './reader'
import {refuse,WorkerImportError} from './errors'
import {getRun,view,type Run} from './state'
import {requireInstallationOwner,firstOwnerPredicate} from '../adoption/authority'
import {CustodyError,getCustody,renewCustody,discardCustody,enqueueCleanup,beginLegacyCleanup,cleanupStep} from '../custody'
import {readCustodyManifest} from '../package-in/v2'
import {requireStepUp} from '../../identity/two-factor/step-up'
import {dbNow} from '../lease'
import {controlCommit,startRun,resumeRun,runResult} from './control'
export const legacyRunnerRoutes=new Hono<AppEnv>()
legacyRunnerRoutes.onError((error,c)=>{c.header('Cache-Control','no-store');if(error instanceof CustodyError)return c.json({error:error.code.replaceAll('_',' '),code:error.code},error.status as 400);if(error instanceof HTTPException)return error.res?error.getResponse():c.json({error:error.message},error.status);return c.json({error:'Import storage unavailable',code:'database_unavailable'},503)})
const root=LEGACY_ROUTE+'/:sha'
legacyRunnerRoutes.use(`${root}/*`,async(c,next)=>{c.header('Cache-Control','no-store');await next()})
async function admission(c:any,readPackage=true){
 const actor=await importActor(c),access=await memberAccess(c.env.DB,actor.project_id,actor.actor_id)
 if(!access?.permissions.has('data.import'))throw new HTTPException(403)
 const sha=c.req.param('sha');if(!/^[a-f0-9]{64}$/.test(sha))refuse('invalid_request',400)
 const held=await getCustody(c.env.DB,sha),stored=await getRun(c.env,`legacy-package:${sha}`),v2=held!==null&&!held.cleanup_only
 if(held&&held.custody_project_id!==actor.project_id)refuse('run_not_found',404)
 if(held?.cleanup_only&&readPackage)refuse('source_invalidated')
 if(v2)await requireInstallationOwner(c,actor.project_id)
 const manifest=readPackage?(v2?await readCustodyManifest(c.env,actor.project_id,sha,{projectId:actor.project_id,actorId:actor.actor_id,sessionHash:actor.session_hash}):await readManifest(c.env.FILES,sha,actor.project_id,1)):undefined
 return {actor,sha,held,version:(v2?2:1) as 1|2,manifest:manifest!,id:`legacy-package:${sha}`}
}
async function body(c:any){
 const reader=c.req.raw.body?.getReader();let bytes=0,text=''
 if(reader){const decoder=new TextDecoder('utf-8',{fatal:true});try{for(;;){const next=await reader.read();if(next.done)break;bytes+=next.value.length;if(bytes>LEGACY_LIMITS.controlBytes){await reader.cancel();refuse('invalid_request',400)}text+=decoder.decode(next.value,{stream:true})}text+=decoder.decode()}catch(error){if(error instanceof WorkerImportError)throw error;refuse('invalid_request',400)}finally{reader.releaseLock()}}
 let value;try{value=JSON.parse(text)}catch{refuse('invalid_request',400)}
 if(!value||typeof value!=='object'||Array.isArray(value))refuse('invalid_request',400)
 return value as Record<string,unknown>
}
legacyRunnerRoutes.post(`${root}/start`,async c=>{
 const {actor,sha,manifest,id,held,version}=await admission(c),input=await body(c)
 const {status,run}=await startRun(c.env,actor,{sha,id,manifest,held,version},input)
 return c.json({data:view(run)},status as 200)
})
legacyRunnerRoutes.post(`${root}/resume`,async c=>{
 const {actor,sha,manifest,id,held,version}=await admission(c),input=await body(c)
 const {status,run}=await resumeRun(c.env,actor,{sha,id,manifest,held,version},input)
 return c.json({data:view(run)},status as 200)
})
legacyRunnerRoutes.post(`${root}/stop`,async c=>{
 const {actor,id,held,sha}=await admission(c,false);await body(c)
 const run=await getRun(c.env,id);if(!run||run.project_id!==actor.project_id)refuse('run_not_found',404)
 if(run.state==='complete'||run.state==='stopped')return c.json({data:view(run)},200)
 const stopped=await controlCommit(c.env,{...run,...actor},[c.env.DB.prepare(`UPDATE legacy_import_worker_runs SET state='stopped',version=version+1,lease_token=NULL,lease_until=NULL,updated_at=${dbNow} WHERE id=? AND state NOT IN ('complete','stopped')`).bind(id),...(held?[c.env.DB.prepare(`UPDATE legacy_package_custody SET retention_state='stopped',last_explicit_activity_at=${dbNow},expires_at=min(absolute_expires_at,${dbNow}+86400000) WHERE manifest_sha256=? AND generation=? AND retention_state<>'stopped'`).bind(sha,held.generation)]:[])])
 if(held)await renewCustody(c.env,{sha,generation:held.generation},{projectId:actor.project_id,actorId:actor.actor_id,sessionHash:actor.session_hash},'stopped')
 return c.json({data:view((await getRun(c.env,id))!)},stopped[1].meta.changes?202:200)
})
legacyRunnerRoutes.get(`${root}/result`,async c=>{
 const {actor,id,held}=await admission(c,false),run=await getRun(c.env,id);if(!run||run.project_id!==actor.project_id)refuse('run_not_found',404)
 return c.json({data:await runResult(c.env,actor,held,run)})
})
legacyRunnerRoutes.post(`${root}/discard`,async c=>{
 const {actor,sha,held}=await admission(c,false);await body(c)
 if(!held)refuse('unsupported_contract_version')
 const native=c.get('actor');await requireStepUp(c,native,'legacy.discard')
 await discardCustody(c.env,{sha,generation:held.generation},{projectId:actor.project_id,actorId:actor.actor_id,sessionHash:actor.session_hash})
 const closed=(await getCustody(c.env.DB,sha))!;await enqueueCleanup(c.env,closed)
 return c.json({data:{manifestSha256:sha,status:closed.status,cleanupPending:true}},202)
})

legacyRunnerRoutes.get(LEGACY_ROUTE,async c=>{
 const actor=await importActor(c);await requireInstallationOwner(c,actor.project_id)
 const rows=await c.env.DB.prepare('SELECT * FROM legacy_import_worker_runs WHERE project_id=? ORDER BY updated_at DESC,id LIMIT 50').bind(actor.project_id).all<Run>()
 return c.json({data:rows.results.map(run=>view(run))})
})

/** Explicit first-owner cleanup of a known old synthetic v1 package. Never starts/imports it. */
legacyRunnerRoutes.post(`${root}/cleanup-v1`,async c=>{
 const setup=c.req.param('projectId')!,sha=c.req.param('sha')!
 const {principal}=await requireInstallationOwner(c,setup)
 await requireStepUp(c,c.get('actor'),'legacy.cleanup-v1');await body(c)
 const held=await beginLegacyCleanup(c.env,sha,setup,firstOwnerPredicate(principal))
 await cleanupStep(c.env,sha,held.generation)
 const current=(await getCustody(c.env.DB,sha))!
 await enqueueCleanup(c.env,current)
 return c.json({data:{manifestSha256:sha,status:current.status,cleanupOnly:true,seedingComplete:!!current.seeding_complete,cleanupPending:current.status!=='purged'}},202)
})

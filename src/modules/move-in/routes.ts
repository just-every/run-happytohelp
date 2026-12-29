import {createLegacyAdoptionRoutes} from '../legacy-import/adoption/routes'
import {readAdoptionReview} from '../legacy-import/package-in/v2'
import {legacyRunnerRoutes} from '../legacy-import/worker/routes'
import {importDoorSettings} from './door/settings'
import {ownershipOptions,previewOwnership,activateOwnership} from './ownership'
import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {Context} from 'hono'
import type {AppEnv,Env} from '../../platform/env'
import {requireActor,hashToken} from '../../platform/auth'
import {sha256} from '../import-kit/src/d1/index'
import {boundedDatabase} from '../../platform/d1-budget'
import {LIMITS,RECORD_LIMITS,type Run,type RunSource,type Vendor} from './types'
import {approve,enqueue,getRun} from './service'
import {discardReview,sessionWriter} from './discard'
import {guarded} from './context'
import {putPrivate} from './private-custody'
import {updateRun} from './run-store'
import {undoProgress} from './undo-progress'
import {checkTickets,undoScope} from './ticket-check'
import {canReviewAgain,latestUpload,previousReviewGuard,reviewNumber,reviewOriginal,uploadDigest,uploadKey,zendeskUpload} from './upload-history'
import {requireAuditedCustody} from './legacy-identities'
import {AdmissionError} from './readers/admission-error'
import {uploadIdentities,erasedUpload,identityStatements} from './identities'
import {putUninterpretedIndex} from './uninterpreted-identities'
import {planSummary,reviewPlan} from './review-report'
import type {Next} from 'hono'
import {auditStatement,requestSource} from '../audit/record'
import {zendeskConnectionRoutes} from './zendesk-connection/routes'
import {zendeskPullRoutes} from './zendesk-source/routes'
import {cutoverRoutes} from './cutover/routes'
import {zendeskAttachmentRoutes} from './zendesk-attachments/routes'
export async function importActor(c:Context<AppEnv>){const actor=await requireActor(c),project=c.req.param('projectId')!;if(actor.role==='contact')throw new HTTPException(403);const membership=await c.env.DB.prepare(`SELECT m.role FROM memberships m JOIN projects p ON p.id=m.project_id WHERE m.project_id=? AND m.user_id=? AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=m.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)`).bind(project,actor.id).first<{role:string}>();if(!membership)throw new HTTPException(404);if(!['owner','admin'].includes(membership.role))throw new HTTPException(403,{message:'Workspace owner or admin required'});const token=c.req.header('Authorization')?.replace(/^Bearer /,'')||c.req.header('Cookie')?.match(/(?:^|;\s*)h2h_session=([^;]+)/)?.[1];return {project_id:project,actor_id:actor.id,session_hash:await hashToken(token!),role:membership.role as 'owner'|'admin'}}
async function owned(c:Context<AppEnv>){const actor=await importActor(c),run=await getRun(c.env,c.req.param('runId')!);if(!run||run.project_id!==actor.project_id||run.actor_id!==actor.actor_id)throw new HTTPException(404);return {run,actor}}
/** One run with its full review report; the list returns summaries. */
async function runView(env:Env,run:Run){
 const plan=await reviewPlan(env,run),stopped=!!run.error&&['applying','undoing'].includes(run.state)
 const undoable=run.state==='completed'||stopped&&run.state==='applying'
 const latest=canReviewAgain(run)?await latestUpload(env,run.project_id,uploadDigest(run)):null
 const tickets=zendeskUpload(run)&&plan?.decisions&&(stopped||['ready','completed','undone'].includes(run.state))
  ?await checkTickets(env,run,plan.decisions):undefined
 return {...publicRun(run),plan,ticketCheck:tickets,
  ...(latest&&latest.actor_id===run.actor_id&&latest.state!=='erased'?{latestReviewId:latest.id}:{}),
  ...(undoable?{undoScope:await undoScope(env,run)}:{}),
  ...(['undoing','undone'].includes(run.state)?{report:{...(run.report_json?JSON.parse(run.report_json):{}),state:run.state,...await undoProgress(env,run)}}:{})}
}
export function publicRun(run:Run){return {id:run.id,...(zendeskUpload(run)?{reviewNumber:reviewNumber(run)}:{}),source:run.source??'upload',vendor:run.vendor,filename:run.filename,bytes:run.bytes,state:run.state,cursor:run.cursor,parsed:run.parsed_total,error:run.error,createdAt:run.created_at,plan:planSummary(run.plan_json),report:run.report_json?JSON.parse(run.report_json):null}}
async function uploadBytes(request:Request){if(Number(request.headers.get('content-length'))>LIMITS.inputBytes)throw new HTTPException(413,{message:'Upload limit is 2 MiB'});const reader=request.body?.getReader();if(!reader)return new Uint8Array(0);let length=0;const chunks:Uint8Array[]=[];try{for(;;){const next=await reader.read();if(next.done)break;length+=next.value.length;if(length>LIMITS.inputBytes){await reader.cancel();throw new HTTPException(413,{message:'Upload limit is 2 MiB'})}chunks.push(next.value)}}finally{reader.releaseLock()}const result=new Uint8Array(length);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length}return result}
export const moveInRoutes=new Hono<AppEnv>()
moveInRoutes.route('/',importDoorSettings)
moveInRoutes.use('*',async(c,next)=>{c.env={...c.env,DB:boundedDatabase(c.env.DB).database};await next()})
moveInRoutes.route('/',createLegacyAdoptionRoutes(readAdoptionReview))
moveInRoutes.route('/',legacyRunnerRoutes)
moveInRoutes.route('/',zendeskConnectionRoutes)
moveInRoutes.route('/',zendeskPullRoutes)
moveInRoutes.route('/',cutoverRoutes)
moveInRoutes.route('/',zendeskAttachmentRoutes)
const root='/projects/:projectId/imports'
// Starting, applying, resuming and undoing an import are recorded in the workspace's security log.
moveInRoutes.use(`${root}/*`,recordImport)
moveInRoutes.use(root,recordImport)
async function recordImport(c:Context<AppEnv>,next:Next){
 await next()
 const actor=c.get('actor')
 if(c.req.method!=='POST'||c.res.status>=300||!actor||c.req.path.endsWith('/ownership/preview'))return
 const step=c.req.path.split('/').at(-1),ownership=c.req.path.includes('/ownership/'),action=ownership?'import.ownership.'+step:['apply','resume','undo','discard'].includes(step!)?`import.${step}`:'import.started'
 const result=await c.res.clone().json().catch(()=>null) as {alreadyImported?:boolean;writes?:number;data?:{id?:string}}|null
 // An upload already on record is a no-op that writes nothing, the log included.
 if(result?.alreadyImported||result?.writes===0)return
 const run=step==='review-again'?result?.data?.id:c.req.param('runId')||result?.data?.id
 await auditStatement(c.env.DB,{projectId:c.req.param('projectId')!,category:'data',action,actor:{type:'user',id:actor.id},source:requestSource(c),...(run?{target:{type:'import',id:String(run)}}:{}),detail:{vendor:c.req.query('vendor')||null}}).run()
}
function filenameHeader(value:string|undefined){try{return value?decodeURIComponent(value):''}catch{throw new HTTPException(400,{message:'Invalid encoded filename'})}}
moveInRoutes.get(root,async c=>{const actor=await importActor(c),rows=await c.env.DB.prepare('SELECT * FROM move_in_runs WHERE project_id=? AND actor_id=? ORDER BY created_at DESC LIMIT 100').bind(actor.project_id,actor.actor_id).all<Run>();return c.json({data:rows.results.map(publicRun),limits:{...LIMITS,recordBytes:RECORD_LIMITS.recordBytes}})})
moveInRoutes.post(root,async c=>{const actor=await importActor(c),vendor=c.req.query('vendor') as Vendor,filename=filenameHeader(c.req.header('X-Import-Filename'));if(!['zendesk','intercom','helpscout','freshdesk'].includes(vendor)||!filename||filename.length>200||filename.includes('/')||filename.includes('\\')||/[\x00-\x1f]/.test(filename))throw new HTTPException(400,{message:'Choose a supported export and filename'});if(vendor==='intercom'&&c.req.header('X-Import-Schema')!=='2.16')throw new HTTPException(400,{message:'Select the Data API 2.16 export schema'});const result=await admitExport(c.env,actor,vendor,filename,await uploadBytes(c.req.raw));if(result.body.data?.id)c.header('Location',c.req.path+'/'+encodeURIComponent(result.body.data.id));return c.json(result.body,result.status as 200)})
export type ImportActor={project_id:string;actor_id:string;session_hash:string;role?:'owner'|'admin'}
/** Every export enters Move in here: an upload, or a batch a Zendesk pull packed.
 * Identity indexing, erased-identity refusals, private custody and the queued
 * review are the same for both; a pull run only carries its source's record bounds. */
export async function admitExport(env:Env,actor:ImportActor,vendor:Vendor,filename:string,bytes:Uint8Array,source:RunSource='upload'):Promise<{status:number;body:any}>{
 const hash=sha256(bytes)
 const prior=vendor==='zendesk'&&source==='upload'
  ?await latestUpload(env,actor.project_id,hash)
  :await env.DB.prepare('SELECT * FROM move_in_runs WHERE project_id=? AND vendor=? AND artifact_hash=?').bind(actor.project_id,vendor,hash).first<Run>()
 if(!prior)return storeUpload(env,actor,vendor,filename,bytes,source,hash)
 if(prior.actor_id!==actor.actor_id)throw new HTTPException(409,{message:'This export belongs to another import reviewer'})
 if(prior.state==='erased')throw new HTTPException(410,{message:'This export contains erased data and cannot be replayed'})
 if(prior.state==='uploading'){
  try{await requireAuditedCustody(env,{...prior,...actor})}catch{throw new HTTPException(409,{message:'This older export cannot yet be fully indexed. Its existing custody is retained; native contact erasure remains available.'})}
  const retained=await uploadIdentities(actor.project_id,vendor,prior.filename,bytes)
  if(!retained.complete)await putUninterpretedIndex(env,{...prior,...actor},retained.uninterpreted)
  await putPrivate(env,{...prior,...actor},prior.object_key,bytes,{httpMetadata:{contentType:'application/octet-stream'}})
  await updateRun(env,{...prior,...actor},{state:'uploaded',session_hash:actor.session_hash})
  const resumed=(await getRun(env,prior.id))!
  await enqueue(env,resumed)
  return {status:201,body:{data:await runView(env,resumed)}}
 }
 const data=await runView(env,prior)
 const alreadyImported=prior.state==='completed'&&!data.ticketCheck?.tickets.some(t=>t.refused||!t.conversationId)
 return {status:200,body:{data,alreadyImported,writes:0}}
}

// A new review is an explicit request against a particular historical plan.
// It follows normal upload admission and never carries approval forward.
moveInRoutes.post(`${root}/:runId/review-again`,async c=>{
 const {run,actor}=await owned(c),body=await c.req.json().catch(()=>null)
 const bytes=await reviewOriginal(c.env,run,body?.fingerprint)
 const hash=uploadDigest(run),latest=await latestUpload(c.env,actor.project_id,hash)
 if(latest?.id!==run.id||latest.state!==run.state)throw reviewChanged()
 await requireAuditedCustody(c.env,{...run,...actor})
 const result=await storeUpload(c.env,actor,run.vendor,run.filename,bytes,'upload',hash,run)
 if(result.body.data?.id)c.header('Location',c.req.path.replace(/[^/]+\/review-again$/,result.body.data.id))
 return c.json(result.body,result.status as 201)
})
const reviewChanged=()=>new HTTPException(409,{message:'This import has changed. Open the latest review for this file in Your imports.'})

async function storeUpload(env:Env,actor:ImportActor,vendor:Vendor,filename:string,bytes:Uint8Array,source:RunSource,digest:string,previous?:Run):Promise<{status:number;body:any}>{
 const hash=previous?uploadKey(digest,reviewNumber(previous)+1):digest
 let indexed;try{indexed=await uploadIdentities(actor.project_id,vendor,filename,bytes)}catch(error){if(error instanceof AdmissionError)return {status:422,body:{error:`Upload refused: ${error.artifact}, line ${error.row}, path ${error.pointer||'/'}: ${error.message}. No source files or import were saved.`,diagnostic:error.diagnostic}};throw error}const {links:identities,complete,uninterpreted}=indexed;if(await env.DB.prepare("SELECT 1 FROM move_in_runs WHERE project_id=? AND vendor=? AND state='erased' AND identity_audited<>1 LIMIT 1").bind(actor.project_id,vendor).first())throw new HTTPException(410,{message:'An older export could not be fully indexed before contact erasure. New imports of this format are refused because its erased identities cannot be checked'});if(await erasedUpload(env,actor.project_id,identities))return {status:410,body:{error:'This export contains erased identities and cannot be restored',code:'erased_identity_match'}}
 if(!complete&&await env.DB.prepare('SELECT 1 FROM move_in_erased_identities WHERE project_id=? LIMIT 1').bind(actor.project_id).first()){
  const diagnostic=indexed.incomplete!,{artifact,row,pointer}=diagnostic.location
  return {status:410,body:{error:`This export's identity check is incomplete, so it cannot be checked safely against this workspace's erased identities. ${artifact}, line ${row}, path ${pointer||'/'}: ${diagnostic.code.replaceAll('_',' ')}${diagnostic.reason?` (${diagnostic.reason.replaceAll('_',' ')})`:''}. Supply a complete supported export and upload again. No source files or import were saved.`,code:'source_identity_index_incomplete',diagnostic}}
 }
 const id=crypto.randomUUID(),key=`move-in/${actor.project_id}/${id}/original`,now=Date.now();
 try{await guarded(env,actor as Run,[
  ...(previous?[previousReviewGuard(env,previous)]:[]),
  env.DB.prepare("INSERT INTO move_in_runs(id,source,project_id,actor_id,session_hash,vendor,filename,artifact_hash,object_key,bytes,state,created_at,updated_at,identity_complete,identity_audited) VALUES(?,?,?,?,?,?,?,?,?,?,'uploading',?,?,?,1)").bind(id,source,actor.project_id,actor.actor_id,actor.session_hash,vendor,filename,hash,key,bytes.length,now,now,complete?1:0),...identityStatements(env,actor.project_id,id,identities),env.DB.prepare("INSERT INTO ik_d1_assertions(ok) SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM move_in_runs WHERE project_id=? AND vendor=? AND state='erased' AND identity_audited<>1) THEN 1 ELSE 0 END").bind(actor.project_id,vendor),env.DB.prepare('INSERT INTO ik_d1_assertions(ok) SELECT CASE WHEN ? OR NOT EXISTS(SELECT 1 FROM move_in_erased_identities WHERE project_id=?) THEN 1 ELSE 0 END').bind(complete?1:0,actor.project_id)])}catch(error){
  // A concurrent review can win the unique key. Never queue a second one.
  if(previous){
   const current=await latestUpload(env,actor.project_id,digest)
   if(current?.id!==previous.id||current.state!==previous.state)throw reviewChanged()
  }
  throw error
 }
 let run=(await getRun(env,id))!;if(!complete)await putUninterpretedIndex(env,run,uninterpreted);await putPrivate(env,run,key,bytes,{httpMetadata:{contentType:'application/octet-stream'},customMetadata:{projectId:actor.project_id,runId:id}});await updateRun(env,run,{state:'uploaded'});run=(await getRun(env,id))!;await enqueue(env,run);return {status:201,body:{data:await runView(env,run)}}
}
moveInRoutes.get(`${root}/:runId`,async c=>{const {run}=await owned(c);return c.json({data:await runView(c.env,run)})})
moveInRoutes.post(`${root}/:runId/apply`,async c=>{const {run,actor}=await owned(c),body=await c.req.json();if(run.state!=='ready'||typeof body.fingerprint!=='string'||JSON.parse(run.plan_json!).fingerprint!==body.fingerprint)throw new HTTPException(409,{message:'Review the current import plan before approving'});if(!run.total)throw new HTTPException(409,{message:'Nothing in this file can be imported. Fix the rejected records shown in the review, then upload the corrected file.'});await approve(c.env,{...run,...actor},body.fingerprint);return c.json({data:await runView(c.env,(await getRun(c.env,run.id))!)},202)})
moveInRoutes.post(`${root}/:runId/resume`,async c=>{const {run,actor}=await owned(c);if(!['uploaded','parsing','planning','applying','undoing'].includes(run.state))throw new HTTPException(409);await guarded(c.env,{...run,...actor},[c.env.DB.prepare("UPDATE move_in_runs SET error=NULL,session_hash=?,report_json=CASE WHEN state='undoing' THEN json_remove(json_set(COALESCE(report_json,'{}'),'$.referencesChecked',json('false')),'$.undoConflicts','$.undoConflictScan') ELSE report_json END WHERE id=?").bind(actor.session_hash,run.id)]);await enqueue(c.env,run);return c.json({data:await runView(c.env,(await getRun(c.env,run.id))!)},202)})
moveInRoutes.post(`${root}/:runId/undo`,async c=>{const {run,actor}=await owned(c);if(run.state!=='completed'&&!(run.state==='applying'&&run.error))throw new HTTPException(409,{message:'Only a completed or stopped import can be undone'});const progress=await undoProgress(c.env,run);await updateRun(c.env,{...run,...actor},{state:'undoing',cursor:progress.checkpoint,error:null,session_hash:actor.session_hash,report_json:JSON.stringify({state:'undoing',...progress,referencesChecked:false})});await enqueue(c.env,run);return c.json({data:await runView(c.env,(await getRun(c.env,run.id))!)},202)})

// A Ready review that is not wanted goes, writing nothing to the workspace.
moveInRoutes.post(`${root}/:runId/discard`,async c=>{const {run,actor}=await owned(c);await discardReview(c.env,run,sessionWriter(c.env,{...run,...actor}));return c.json({data:{id:run.id,discarded:true}})})
moveInRoutes.get(`${root}/:runId/ownership`,async c=>{const {run}=await owned(c);return c.json(await ownershipOptions(c.env,run))})
moveInRoutes.post(`${root}/:runId/ownership/preview`,async c=>{const {run,actor}=await owned(c);return c.json(await previewOwnership(c.env,{...run,...actor},await c.req.json()))})
moveInRoutes.post(`${root}/:runId/ownership/apply`,async c=>{const {run,actor}=await owned(c),body=await c.req.json();return c.json(await activateOwnership(c.env,{...run,...actor},body.bindings,body.fingerprint))})

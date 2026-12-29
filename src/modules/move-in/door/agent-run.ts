import type {Actor,Env} from '../../../platform/env'
import {agentAuthority,nativeAgentAuthority} from '../../../platform/agent-authority'
import {actorFor} from '../../../edition/agent-door/read'
import {ToolRefusal,type ToolContext} from '../../../vendor/agent-base/modules/agent-door/index'
import {requestDatabase} from '../../import-kit/src/d1/budget'
import {apply, status, undo} from '../../import-kit/src/door/jobs'
import {plan} from '../../import-kit/src/door/planning'
import {authorized,doorFence,erasures,lineage,loadSnapshot,planRow,schemaCurrent,sql} from '../../import-kit/src/door/store'
import {DoorError,type DoorAction,type DoorRequest,type ImportDoorClaimConfig} from '../../import-kit/src/door/index'
import type {DoorSnapshot} from '../../import-kit/src/door/types'
import type {D1Sql} from '../../import-kit/src/d1/types'
import {sha256} from '../../import-kit/src/provenance/identity'
import {comparedTargets,nativeTargetsFor} from '../targets'
import {LIMITS,MAPPING_VERSION,RECORD_LIMITS} from '../types'
import {claimConfiguration,claimTrust,claimedDestination,ownerPredicate,authorizedDatabase,newPlanSource,type ClaimDestination} from './authority'
import {importDoorSource,type DoorVendor} from './source'
import {compareImported,protectPlan} from './publication'
import {contactKeysClear,fillContactKeys} from '../contact-keys'
import type {NativeValue} from '../readers/normalise'
import {recordKey,withdrawn,withdrawnPlans} from '../../import-kit/src/door/inventory'
import {earlierFiles} from './earlier-files'
import {ALREADY_HERE,KEPT_AS_IMPORTED} from '../preparation'
import {explainPending} from './pending-import'
import {planLaterFile} from './later-file'
import {OWN_TICKET,PERSON_HERE} from '../own-tickets'
import {callHelp,recordHelp} from './refusal-help'
import {ticketReview} from './ticket-review'
import {doorReviewDispositions} from '../staff-review'

export const agentImportScope='happytohelp.import'
export const agentUploadPrefix=(ctx:ToolContext,installationId:string,vendor:DoorVendor)=>
 'agent-'+sha256(JSON.stringify([installationId,vendor,ctx.person.id,ctx.agent.id,ctx.clientId]))+'-'

/** Why agent imports are closed, and who can open them. The caller already holds the import permission here. */
function importsClosed(why:'switch'|'link'|'owner',projectId:string){
 const reason={
  switch:'Agent imports are not allowed on this installation. Ask the owner to allow them. Whoever deploys HappyToHelp then sets RER_IMPORT_DOOR to on and deploys again.',
  link:'Agent imports work only in the workspace the owner claimed through Business, and this one is not linked that way. Ask the owner to connect it in Business.',
  owner:`Agent imports are turned off for this workspace. Only its owner can turn them on again, signed in here, with POST /api/move-in/projects/${projectId}/business-imports and {"enabled":true}. That needs no new deploy.`,
 }[why]
 return new ToolRefusal('not_found',undefined,{reason:reason+' Until then an owner or admin can bring the same export in under Move in.'})
}

export async function agentImportAccess(env:Env,ctx:ToolContext){
 if(ctx.door!=='mcp'||!ctx.consent||!ctx.scopes.includes(agentImportScope))throw new ToolRefusal('insufficient_scope')
 const actor=await actorFor(env,ctx,'data.import')
 if(actor.role!=='owner'&&actor.role!=='admin')throw new ToolRefusal('permission_denied')
 const claim=claimConfiguration(env,ctx.origin)
 if(!claim)throw importsClosed(claimTrust(env,ctx.origin)?'switch':'link',actor.projectId)
 const binding=await claimedDestination(env,claim)
 if(!binding||binding.project_id!==actor.projectId)throw importsClosed('link',actor.projectId)
 if(!await env.DB.prepare('SELECT 1 FROM ik_door_settings WHERE installation_id=? AND enabled=1').bind(claim.installationId).first())throw importsClosed('owner',actor.projectId)
 return {actor,claim,binding}
}

export interface ImportAdmission {actor:Actor;claim:ImportDoorClaimConfig;binding:ClaimDestination}
const generalGate=({claim}:ImportAdmission)=>sql('EXISTS(SELECT 1 FROM ik_door_settings WHERE installation_id=? AND enabled=1)',claim.installationId)

/** Native predicates survive the awaited planning and commit with every kit batch. */
export async function agentImportRequest(env:Env,ctx:ToolContext,vendor:DoorVendor,action:DoorAction,uploadId?:string){
 const admission=await agentImportAccess(env,ctx)
 return importRequest(env,ctx,vendor,action,admission,{gate:generalGate(admission),tool:agentImportScope},uploadId)
}

/** What this vendor's earlier files brought in, from the kit's own saved plan. */
async function filesBefore(request:DoorRequest){
 const {head_id}=await lineage(request)
 if(!head_id)return
 const row=await planRow(request,head_id),snapshot=await loadSnapshot(request,row).catch(error=>{if(error instanceof DoorError&&error.code==='snapshot_withdrawn')return null;throw error})
 if(!snapshot||snapshot.plan.mappingVersion!==MAPPING_VERSION)return
 const undone=await withdrawnPlans(request,snapshot.records)
 return earlierFiles({...snapshot,records:snapshot.records.filter(record=>!withdrawn(record,undone))},row.job_id??'')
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
  extra.push(contactKeysClear(binding.project_id))
 },actor.id,()=>filesBefore(request))
 const limits={maxBytes:LIMITS.inputBytes,maxRecords:LIMITS.records,maxRecordBytes:RECORD_LIMITS.recordBytes}
 // A changed record is refused here, never replaced, so a plan compares none.
 const native=nativeTargetsFor(actor.id),targets=action==='plan'?comparedTargets(native,[]):native
 const request:DoorRequest={options:{...reader.source,database,destination:binding.project_id,ownerPrincipalId:binding.owner_id,targets,limits,reversalPolicy:'strict'},via:'grant',epoch,
  access:{installationId:claim.installationId,namespace:vendor,action,email:actor.id===binding.owner_id?claim.expectedEmail:ctx.person.email,maxBytes:limits.maxBytes,maxRecords:limits.maxRecords,maxChunks:32},
  authority:sql(`(${authority.sql}) AND (${fence.sql})`,...authority.params??[],...fence.params??[])}
 await authorized(request)
 return {request,extra,reader,actor}
}

export const actions={plan,apply,status,undo}
export type AgentImportAction=keyof typeof actions

/** An account larger than one file moves in several. Each file after the first
 * adds to the imports already applied: earlier records are kept, and the agent
 * reviews and applies each file by its own fingerprint. */
async function planFile(request:DoorRequest,input:Record<string,unknown>){
 try{return await plan(request,input)}catch(error){
  if(!(error instanceof DoorError)||error.code!=='catchup_required')throw error
  return planLaterFile(request,String(input.uploadId))
 }
}

/** The answer to a large file must still fit one saved call. Counts, refused
 * records and conflicts stay whole. Notes about records that came across are
 * grouped by reason, and lists of plain source IDs give way to the summary. */
const ANSWER_BYTES=256*1024,NAMED=20,LISTED=500
export function fittedReview(answer:any){
 if(JSON.stringify(answer).length<=ANSWER_BYTES)return answer
 type Group={kind:string;reason:string;records:number;sourceIds:string[]}
 const groups=new Map<string,Group>()
 for(const entry of answer.unmapped??[])for(const reason of entry.reasons){
  const key=JSON.stringify([entry.kind,reason]),group:Group=groups.get(key)??{kind:entry.kind,reason,records:0,sourceIds:[]}
  group.records++
  if(group.sourceIds.length<NAMED)group.sourceIds.push(entry.sourceId)
  groups.set(key,group)
 }
 const {unmapped:_unmapped,diagnostics,differences,tickets,...rest}=answer
 return {...rest,...(tickets?{tickets:{...tickets,list:tickets.list.slice(0,LISTED)}}:{}),unmappedByReason:[...groups.values()].sort((a,b)=>b.records-a.records),
  ...(diagnostics?{diagnostics:diagnostics.filter((item:any)=>item.code!=='REJECTED'&&item.code!=='UNMAPPED')}:{}),
  ...(differences?{differences:{replacements:differences.replacements,conflicts:differences.conflicts}}:{}),
  shortened:`This file's review is long. Notes are grouped by reason with up to ${NAMED} source IDs each, and unchanged, added and earlier records are counted in summary. Refused records are all listed.${tickets?.list.length>LISTED?` Of ${tickets.list.length} tickets, the first ${LISTED} are listed. A smaller file lists each.`:''}`}
}

/** A finished file against the workspace as it stands: which of its records still
 * hold exactly what the import wrote, and how much those records hold. */
async function arrived(request:DoorRequest,snapshot:DoorSnapshot){
 const own=snapshot.records.flatMap(record=>record.targets).filter(target=>target.ownerPlanId===snapshot.id)
 const found=await compareImported(request,own).catch(error=>{if(error instanceof DoorError)return null;throw error})
 if(!found)return {}
 const same=new Set(own.filter((_,index)=>found[index].matches).map(({kind,id})=>JSON.stringify([kind,id]))),byKind:Record<string,number>={}
 const holds={public_messages:0,private_notes:0,files:0}
 for(const effect of snapshot.plan.entries.flatMap(entry=>entry.effects)){
  if(!same.has(JSON.stringify([effect.targetKind,effect.targetId])))continue
  byKind[effect.targetKind]=(byKind[effect.targetKind]??0)+1
  const {tables}=effect.value as unknown as NativeValue
  holds.public_messages+=tables.messages?.length??0
  holds.private_notes+=tables.move_in_notes?.length??0
  holds.files+=(tables.media?.length??0)+(tables.move_in_note_media?.length??0)
 }
 return {arrived:{records:own.length,same:same.size,byKind,...holds,
  differs:own.filter((_,index)=>!found[index].matches).map(({kind,id})=>({kind,id}))}}
}

/** "Unchanged" also covers a record an earlier file refused: the kit remembers the
 * refusal, so the same bytes never bring it in. Name those rather than count them as here. */
const CARRIED=new Set(['ticket','ticket_comment','ticket_status','conversation','user','customer','organization','macro','view','trigger','automation','article'])
const refusedEarlier=(snapshot:DoorSnapshot):{refusedEarlier?:{kind:string;sourceId:string;reason:string}[]}=>{
 const unchanged=new Set(snapshot.differences.unchanged)
 // One a pull or the Move in page brought in, and a person who first wrote here, is here, though no file holds it.
 const here=(explanation:string)=>explanation.split('; ').some(reason=>[ALREADY_HERE,KEPT_AS_IMPORTED,PERSON_HERE].includes(reason))
 const refused=snapshot.records.filter(record=>CARRIED.has(record.kind)&&!record.targets.length&&record.explanation&&!here(record.explanation)&&unchanged.has(recordKey(record))).map(({kind,sourceId,explanation})=>({kind,sourceId,reason:explanation!}))
 return refused.length?{refusedEarlier:refused}:{}
}

/** Copies of this workspace's own conversations, left out of the import, and what each one brought. */
const ownConversations=(plan:DoorSnapshot['plan'])=>{
 const copies=plan.entries.filter(entry=>entry.source.kind===OWN_TICKET).map(entry=>entry.source.payload as {id:string;conversation:string;brought:string[]})
 return copies.length?{own_conversations:copies.map(({id,conversation,brought})=>({ticket_id:id,conversation_id:conversation,messages_brought_in:brought.length}))}:{}
}

async function finishedImport(request:DoorRequest,planId:string){
 const {job}=await status(request,{planId})
 return {planId,job}
}

const ALREADY_APPLIED='This same file was applied before. The counts are from then. Nothing is new in it, and applying it again changes nothing.'
const REFUSED_THEN='This same file was applied before. This is the review from then, and applying it again changes nothing. What it refused did not come in with it, and may now: send those records again in another file, with the people they name. The very same file always gets this answer.'
const COMMENT_CONFLICT='This review refused a change to an earlier Zendesk comment. New replies and private notes may still come in. Completion and the arrived counts cover only accepted changes. Check public replies with happytohelp.conversations.read and private notes separately with happytohelp.notes.read before relying on the transcript.'
const REPEATED_CONFLICT='This is the earlier review. Applying it again changes nothing. The changed comment was refused and the file cannot replace its earlier wording.'

/** Plan and status answers carry review dispositions, never source values. */
export async function reviewedResult(request:DoorRequest,action:string,result:any){
 if(action!=='plan'&&action!=='status')return result
 const row=await planRow(request,result.planId)
 const snapshot=await loadSnapshot(request,row).catch(error=>{
  if(action==='status'&&error instanceof DoorError&&error.code==='snapshot_withdrawn')return null
  throw error
 })
 if(!snapshot)return result
 const {unmapped,counts,diagnostics}=doorReviewDispositions(snapshot.plan),refused=refusedEarlier(snapshot)
 // The kit answers a file it knows with the review it had then.
 const applied=action==='plan'&&row.job_id&&await request.options.database.prepare("SELECT 1 FROM ik_jobs WHERE id=? AND state='completed'").bind(row.job_id).first()
 // A complete catch-up can hold every new reply while keeping an old comment.
 // Keep the warning on later status reads without returning any comment text.
 const changedComment=request.access.namespace==='zendesk'&&snapshot.plan.entries.some(e=>e.source.kind==='ticket_comment'&&e.rejection==='source_changed_conflict')
 return fittedReview({...result,...(changedComment?{reviewWarning:COMMENT_CONFLICT}:{}),
  ...(action==='status'&&result.job?.state==='completed'?await arrived(request,snapshot):{}),
  ...(action==='plan'?{counts,diagnostics,...refused,...recordHelp(request.access.namespace as DoorVendor,[...result.rejected,...refused.refusedEarlier??[]].map(({reason})=>reason)),...ownConversations(snapshot.plan),
   ...(applied?{alreadyApplied:changedComment?REPEATED_CONFLICT:result.rejected.length?REFUSED_THEN:ALREADY_APPLIED}:{}),
   ...(!applied||changedComment?ticketReview(snapshot):{})}:{}),
  ...('job' in result&&result.job?{job:{...result.job,counts}}:{}),
  unmapped:unmapped.map(entry=>({kind:entry.source.kind,sourceId:entry.source.sourceId,reasons:entry.unmapped.map(item=>item.reason)}))})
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
 return executeImport(admitted,ctx,action,input,'agent:'+sha256(JSON.stringify([ctx.person.id,ctx.agent.id,ctx.clientId,input.planId,input.reviewedFingerprint]))).catch(async error=>{
  if(error instanceof ToolRefusal&&error.code==='namespace_has_pending_import')throw await explainPending(admitted.request,agentUploadPrefix(ctx,admitted.request.access.installationId,vendor),error)
  throw error
 })
}

const contactsChanging=()=>new DoorError('move_in_contact_index_retry',409,{retryable:true,reason:'New customers wrote while this file waited or ran, and are being matched first. What was written stays. Call again with the same planId and reviewedFingerprint, and a new idempotency_key'})
const contactsArrived=async(database:DoorRequest['options']['database'],project:string)=>{
 const clear=contactKeysClear(project)
 return (await database.prepare(`SELECT (${clear.sql}) clear`).bind(...clear.params).first<{clear:number}>())?.clear!==1
}

const interrupted={reason:'An earlier preview of this file stopped while it was being saved. Discard it with happytohelp.import.discard, giving this planId as id. Then upload the file again and preview it. Nothing in the workspace changed.'}

/** Run one kit action. Apply binds its reviewed fingerprint to this lane's approval record. */
export async function executeImport({request,extra,reader,actor}:Awaited<ReturnType<typeof importRequest>>,ctx:ToolContext,action:AgentImportAction,input:Record<string,string>,approvalRecordId:string){
 const {database,destination}=request.options,vendor=request.access.namespace
 try{
  // Mail from a new address since the review leaves a contact whose key is not worked out yet.
  if(action==='apply'&&!await fillContactKeys(database as D1Database,destination))throw contactsChanging()
  if(action==='apply'||action==='undo')extra.push(...await protectPlan(request,action,input.planId,actor.id))
  if(action==='apply'){
   const approval=await database.prepare('SELECT a.approval_id,a.approved_at FROM ik_door_approvals a JOIN ik_door_plans p ON p.id=a.plan_id WHERE p.id=? AND p.installation_id=? AND p.namespace=?').bind(input.planId,request.access.installationId,vendor).first<{approval_id:string;approved_at:string}>()
   if(approval&&approval.approval_id!==approvalRecordId)throw new DoorError('approval_mismatch',409)
   request.access={...request.access,fingerprint:input.reviewedFingerprint,approvalRecordId,approvedAt:approval?.approved_at??new Date(ctx.now()).toISOString()}
  }
  // A file applied earlier, with others applied since, is done: say so again.
  const applied=action==='apply'&&await database.prepare("SELECT 1 FROM ik_door_plans p JOIN ik_jobs j ON j.id=p.job_id JOIN ik_door_approvals a ON a.plan_id=p.id AND a.fingerprint=p.fingerprint WHERE p.id=? AND p.fingerprint=? AND p.installation_id=? AND p.namespace=? AND j.state='completed'").bind(input.planId,input.reviewedFingerprint,request.access.installationId,vendor).first()
  const result=await (action==='plan'?planFile(request,input):applied?finishedImport(request,input.planId):actions[action](request,input))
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
  // One more arrived while this ran: nothing of the refused step was written.
  if(action==='apply'&&!(error instanceof DoorError)){
   if(await contactsArrived(database,destination))error=contactsChanging()
   else await protectPlan(request,action,input.planId,actor.id).catch(changed=>{if(changed instanceof DoorError)error=changed})
  }
  if(error instanceof DoorError)throw new ToolRefusal(error.code,error.code,{...error.details,...(error.code==='source_raw_reader_failed'?reader.problem:error.code==='plan_staging_interrupted_cancel_and_replan'?interrupted:callHelp(vendor as DoorVendor,error.code))})
  throw error
 }
}

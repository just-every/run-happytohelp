import {categoryPublicationPredicates,publicationCategory} from '../category-publication'
import {identitiesFree,peopleGiven,peopleStillHere,publicationPredicates,publicationContact,type PublicationContact} from '../publication'
import {neverApplied} from './pending-import'
import {undoReferencesClear} from '../undo-references'
import type {Run} from '../types'
import {DoorError,type DoorRequest} from '../../import-kit/src/door/index'
import {loadSnapshot} from '../../import-kit/src/door/store'
import type {ImportedTarget} from '../../import-kit/src/door/inventory'
import {requestContext} from '../../import-kit/src/d1/budget'
import {captureCustody} from '../../import-kit/src/d1/custody-fence'
import {authorize,guard,readAtomic,sql} from '../../import-kit/src/d1/database'
import {provenanceSet} from '../../import-kit/src/d1/provenance-set'
import {attachmentHash,canonicalJson,sha256} from '../../import-kit/src/provenance/identity'
import type {DoorPlanRow,DoorTarget} from '../../import-kit/src/door/types'
import {comparedTargets} from '../targets'
import {reviewedStaffGrant,staffGrantAccess} from '../staff-target'

/** Whether these imported records still hold what the import wrote. The kit's own answer reads the custody of every
 * import in the workspace, however few records are asked about. This reads, checks and fences in the same way the
 * custody of only the files that brought these records in. */
export async function compareImported(request:DoorRequest,targets:DoorTarget[]):Promise<ImportedTarget[]>{
 if(!targets.length)return []
 const {options,access}=request,{database,destination}=options
 const files=new Map((await database.prepare('SELECT id,job_id FROM ik_door_plans WHERE id IN (SELECT value FROM json_each(?)) AND installation_id=? AND namespace=? AND complete=1').bind(JSON.stringify([...new Set(targets.map(target=>target.ownerPlanId))]),access.installationId,access.namespace).all<{id:string;job_id:string|null}>()).results.map(row=>[row.id,row.job_id]))
 for(const {ownerPlanId} of targets){
  if(!files.has(ownerPlanId))throw new DoorError('plan_not_found',404)
  if(!files.get(ownerPlanId))throw new DoorError('import_lineage_incomplete',409)
 }
 const context=requestContext({destination,namespace:access.namespace,mappingVersion:options.mapping.version,storage:{database,targets:options.targets},
  authorization:{principalId:options.ownerPrincipalId,predicate:action=>action==='read'?request.authority:{sql:'0'}}})
 await authorize(context,'read')
 const fence=await captureCustody(context),rows=await comparedTargets(options.targets,targets).list(context.storage.database,destination)
 const jobs=JSON.stringify([...files.values()]),live='FROM json_each(?) file CROSS JOIN ik_provenance p ON p.job_id=file.value AND p.reversed=0 AND p.destination=?'
 const {results}=await context.storage.database.prepare('SELECT p.* '+live).bind(jobs,destination).all<any>()
 const custody=await provenanceSet(results,context,undefined)
 await readAtomic({...context,maxBatchBytes:2*1024*1024},[...fence(custody.jobs),guard(sql(`(SELECT COUNT(*) ${live})=?`,jobs,destination,results.length))])
 const held=new Map(custody.decoded.map(record=>[canonicalJson([record.jobId,record.sourceIdentity,record.targetKind,record.targetId]),record]))
 const now=new Map(rows.map(row=>[canonicalJson([row.targetKind,row.targetId]),row]))
 return targets.map(target=>{
  const provenance=held.get(canonicalJson([files.get(target.ownerPlanId),target.sourceIdentity,target.kind,target.id])),row=now.get(canonicalJson([target.kind,target.id]))
  if(!provenance)throw new DoorError('import_attribution_missing',409)
  return {provenance,matches:!!row&&row.revision===provenance.appliedRevision&&sha256(canonicalJson(row.value))===provenance.valueHash&&attachmentHash(row.attachment)===provenance.attachmentHash}
 })
}

/** Somebody in the file wrote here for the first time since the review, so a person here holds their address now. The
 * review would make them a second person. A new review of the same file joins the two, or says why it cannot. */
async function peopleAsReviewed(database:DoorRequest['options']['database'],id:string,destination:string,people:PublicationContact[]){
 for(const free of identitiesFree(destination,people)){
  if((await database.prepare(`SELECT (${free.sql}) free`).bind(...free.params??[]).first<{free:number}>())?.free===1)continue
  const waits=await database.prepare(`SELECT 1 FROM ik_door_plans p WHERE p.id=? AND ${neverApplied}`).bind(id).first()
  throw new DoorError('native_contact_changed_since_review',409,{planId:id,reason:'Somebody in this file has become a customer here since the review, by writing in or because a person added them. What they wrote is safe in its own ticket, and nothing more of the file came in. '+
   (waits?'Drop this review with happytohelp.import.discard, giving this planId as id. Then upload the same file for a new review.':'Check committed changes with happytohelp.import.status and the owner. Do not undo live work to restart this import.')})
 }
}

export async function protectPlan(request:DoorRequest,action:'apply'|'undo',id:string,grantor=request.options.ownerPrincipalId){
 const {database,destination}=request.options,{installationId,namespace}=request.access
 const row=await database.prepare('SELECT * FROM ik_door_plans WHERE id=? AND installation_id=? AND namespace=? AND complete=1').bind(id,installationId,namespace).first<DoorPlanRow>()
 if(!row)return []
 const job=row.job_id&&await database.prepare('SELECT state FROM ik_jobs WHERE id=?').bind(row.job_id).first<{state:string}>()
 if(action==='apply'){
  if(job&&job.state==='completed')return []
  const snapshot=await loadSnapshot(request,row),effects=snapshot.plan.entries.flatMap(entry=>entry.effects)
  const staff=effects.filter(effect=>effect.targetKind==='staff')
  const role=staff.some(effect=>(effect.value as any).tables.memberships[0].role==='admin')?'admin':'operator'
  const people=effects.filter(effect=>effect.targetKind==='contact').map(effect=>publicationContact(destination,effect.targetId,effect.value))
  await peopleAsReviewed(database,id,destination,people)
  if(staff.length&&!(await staffGrantAccess(database,destination,grantor))?.[role])throw new DoorError('permission_denied',403)
  return [
   ...(staff.length?[reviewedStaffGrant(destination,grantor,role)]:[]),
   ...categoryPublicationPredicates(destination,effects.filter(effect=>effect.targetKind==='category').map(effect=>publicationCategory(effect.value))),
   ...publicationPredicates(destination,people),
   ...peopleStillHere(destination,peopleGiven(destination,effects))
  ]
 }
 if(!row.job_id)return []
 if(job&&job.state==='completed'){
  // Refuse a known native edit before the first reversal batch, even if the
  // changed record is late in the dependency order. Records that earlier files
  // brought in stay, so an edit to one of those does not hold this undo.
  const snapshot=await loadSnapshot(request,row)
  // A record that a newer file wrote again is not this file's any more. The undo itself then names the newer file.
  const own=await compareImported(request,snapshot.records.flatMap(record=>record.targets).filter(target=>target.ownerPlanId===id)).catch(error=>{
   if(error instanceof DoorError&&error.code==='import_attribution_missing')return []
   throw error
  })
  if(own.some(target=>!target.matches))throw new DoorError('native_edit_conflict',409)
 }
 return [undoReferencesClear({project_id:destination} as Run,row.job_id)]
}

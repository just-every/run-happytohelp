import {randomUUID} from 'node:crypto'
import {planD1Import} from '../../import-kit/src/d1/jobs'
import {kitContext} from '../../import-kit/src/door/authority'
import {DoorError,type DoorRequest} from '../../import-kit/src/door/index'
import {recordKey,withdrawn,withdrawnPlans} from '../../import-kit/src/door/inventory'
import {preview,refuseErased} from '../../import-kit/src/door/planning'
import {readRawSource} from '../../import-kit/src/door/raw'
import {sourceRefusal} from '../../import-kit/src/door/refusals'
import {lineage,loadSnapshot,planRow,saveSnapshot} from '../../import-kit/src/door/store'
import type {DoorRecord,DoorSnapshot,ImportDoorRawRuntimeOptions} from '../../import-kit/src/door/types'
import {bundleBytes,uploadRow} from '../../import-kit/src/door/uploads'
import {canonicalJson,sha256} from '../../import-kit/src/provenance/identity'
import type {ImportPlan,MappingResult} from '../../import-kit/src/types'

/** Every record the earlier files brought in must still be held by the file that did, or a plan on top of it would
 * call a record unchanged that is gone. Counted per file, so the question costs the same small read whatever those
 * files hold. */
async function earlierFilesStand({options,access}:DoorRequest,previous:DoorRecord[]){
 const wanted=new Map<string,number>()
 for(const {ownerPlanId} of previous.flatMap(record=>record.targets))wanted.set(ownerPlanId,(wanted.get(ownerPlanId)??0)+1)
 const files=new Map((await options.database.prepare('SELECT id,job_id FROM ik_door_plans WHERE id IN (SELECT value FROM json_each(?)) AND installation_id=? AND namespace=? AND complete=1').bind(JSON.stringify([...wanted.keys()]),access.installationId,access.namespace).all<{id:string;job_id:string|null}>()).results.map(row=>[row.id,row.job_id]))
 const held=new Map((await options.database.prepare('SELECT job_id,COUNT(*) records FROM ik_provenance WHERE reversed=0 AND destination=? GROUP BY job_id').bind(options.destination).all<{job_id:string;records:number}>()).results.map(row=>[row.job_id,row.records]))
 for(const [id,records] of wanted){
  if(!files.has(id))throw new DoorError('plan_not_found',404)
  const job=files.get(id)
  if(!job)throw new DoorError('import_lineage_incomplete',409)
  if((held.get(job)??0)<records)throw new DoorError('import_attribution_missing',409)
 }
}

/** Plan a file that comes after others. The kit's own catch-up plan first reads back every record all earlier files
 * brought in, to learn which it may replace: millions of rows for one ticket, in a workspace of some thousand
 * conversations. A later file here only adds, and a record it changes is refused, so nothing has to be read back. The kit has
 * already checked this upload (complete, not erased, no other file pending) before it answered `catchup_required`,
 * and it still saves the plan, builds it and holds it to the same head. */
export async function planLaterFile(request:DoorRequest,uploadId:string){
 try{
  const options=request.options as DoorRequest['options']&ImportDoorRawRuntimeOptions,{access}=request,version=options.mapping.version
  const upload=await uploadRow(request,uploadId),{head_id,pending_id}=await lineage(request)
  if(pending_id)throw new DoorError('namespace_has_pending_import',409)
  if(!head_id)throw new DoorError('catchup_requires_baseline',409)
  const previous=await loadSnapshot(request,await planRow(request,head_id))
  // What an undone earlier file brought in left with it, so this file may bring it in again.
  const undone=await withdrawnPlans(request,previous.records),earlier=previous.records.filter(record=>!withdrawn(record,undone))
  await earlierFilesStand(request,earlier)
  const id=randomUUID(),kitNamespace='door:'+sha256(canonicalJson([access.namespace,upload.bundle_sha256,id]))
  const source=await readRawSource(options,upload,await bundleBytes(request,upload),kitNamespace,{...options.limits,
   maxBytes:Math.min(options.limits?.maxBytes??access.maxBytes,access.maxBytes),maxRecords:Math.min(options.limits?.maxRecords??access.maxRecords,access.maxRecords)})
  const prior=new Map(earlier.map(record=>[recordKey(record),record])),unchanged=new Set<string>()
  const differences:DoorSnapshot['differences']={additions:[],replacements:[],unchanged:[],gone:[],conflicts:[]}
  const mapping={version,map(record:typeof source.records[number]):MappingResult{
   const key=recordKey(record),old=prior.get(key)
   if(old&&(old.targets.length||old.explanation)&&old.sourceHash===record.payloadHash&&previous.plan.mappingVersion===version){
    unchanged.add(key);differences.unchanged.push(key)
    return {effects:[],unmapped:[{reason:'Unchanged source; previous imported targets retained.'}]}
   }
   let result=options.mapping.map(record)
   if(old?.targets.length&&!result.rejection){
    const keys=(targets:{kind:string;id:string}[])=>canonicalJson(targets.map(target=>canonicalJson([target.kind,target.id])).sort())
    result={effects:[],rejection:keys(result.effects.map(effect=>({kind:effect.targetKind,id:effect.targetId})))===keys(old.targets)
     ?'Native edit conflict; previous imported targets preserved.':'Changed target set requires a separate owner proposal; previous targets retained.'}
   }else if(result.effects.some(effect=>effect.expectedRevision!==undefined))result={effects:[],rejection:'Catch-up additions cannot replace records outside this import.'}
   if(result.rejection)differences.conflicts.push(key)
   else if(result.effects.length)differences.additions.push(key)
   return result
  }}
  const plan=await planD1Import(source,mapping,kitContext(request,{id,kitNamespace,plan:{mappingVersion:version} as ImportPlan})),seen=new Set<string>()
  const records=plan.entries.map(({source,identity,effects,rejection,unmapped}):DoorRecord=>{
   const key=recordKey(source),old=prior.get(key);seen.add(key)
   const explanation=unchanged.has(key)?(old?.targets.length?undefined:old?.explanation):rejection??(unmapped.map(item=>item.reason).join('; ')||undefined)
   return {kind:source.kind,sourceId:source.sourceId,sourceHash:rejection&&old?old.sourceHash:source.payloadHash,
    targets:effects.length?effects.map(effect=>({kind:effect.targetKind,id:effect.targetId,ownerPlanId:id,sourceIdentity:identity})):old?.targets??[],...(explanation?{explanation}:{})}
  })
  for(const [key,old] of prior)if(!seen.has(key)){
   differences.gone.push(key)
   // Why nothing of it came in stays known, for the file that names it again.
   records.push({...old,explanation:!old.targets.length&&old.explanation||'Absent from source snapshot; retained in the seed. No deletion proposed.'})
  }
  const snapshot:DoorSnapshot={id,namespace:access.namespace,bundleSha256:upload.bundle_sha256,kitNamespace,previous:previous.id,records,sourceCount:seen.size,plan,differences,standingApproval:null}
  await refuseErased(request,upload,plan)
  await saveSnapshot(request,snapshot,upload)
  return preview(snapshot,true)
 }catch(error){throw error instanceof DoorError?error:sourceRefusal(error)??error}
}

import {categoryPublicationPredicates,publicationCategory} from '../category-publication'
import {peopleGiven,peopleStillHere,publicationPredicates,publicationContact} from '../publication'
import {undoReferencesClear} from '../undo-references'
import type {Run} from '../types'
import {DoorError,type DoorRequest} from '../../import-kit/src/door/index'
import {loadSnapshot} from '../../import-kit/src/door/store'
import {importedTargets} from '../../import-kit/src/door/inventory'
import type {DoorPlanRow,DoorTarget} from '../../import-kit/src/door/types'
import {comparedTargets} from '../targets'
import {reviewedStaffGrant,staffGrantAccess} from '../staff-target'

/** Whether these imported records still hold what the import wrote. */
export const compareImported=(request:DoorRequest,targets:DoorTarget[])=>importedTargets({...request,options:{...request.options,targets:comparedTargets(request.options.targets,targets)}},targets)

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
  if(staff.length&&!(await staffGrantAccess(database,destination,grantor))?.[role])throw new DoorError('permission_denied',403)
  return [
   ...(staff.length?[reviewedStaffGrant(destination,grantor,role)]:[]),
   ...categoryPublicationPredicates(destination,effects.filter(effect=>effect.targetKind==='category').map(effect=>publicationCategory(effect.value))),
   ...publicationPredicates(destination,effects.filter(effect=>effect.targetKind==='contact').map(effect=>publicationContact(destination,effect.targetId,effect.value))),
   ...peopleStillHere(destination,peopleGiven(destination,effects))
  ]
 }
 if(!row.job_id)return []
 if(job&&job.state==='completed'){
  // Refuse a known native edit before the first reversal batch, even if the
  // changed record is late in the dependency order. Records that earlier files
  // brought in stay, so an edit to one of those does not hold this undo.
  const snapshot=await loadSnapshot(request,row)
  if((await compareImported(request,snapshot.records.flatMap(record=>record.targets).filter(target=>target.ownerPlanId===id))).some(target=>!target.matches))throw new DoorError('native_edit_conflict',409)
 }
 return [undoReferencesClear({project_id:destination} as Run,row.job_id)]
}

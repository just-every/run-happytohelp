import {ToolRefusal} from '../../../vendor/agent-base/modules/agent-door/index'
import {lineage} from '../../import-kit/src/door/store'
import type {DoorRequest} from '../../import-kit/src/door/index'

/** A plan `p` that nobody approved and nothing began to apply: discard can still remove it. */
export const neverApplied=`p.job_id IS NULL
 AND NOT EXISTS(SELECT 1 FROM ik_jobs j WHERE j.operation_key='door:'||p.id) AND NOT EXISTS(SELECT 1 FROM ik_door_approvals a WHERE a.plan_id=p.id)
 AND NOT EXISTS(SELECT 1 FROM ik_door_apply_failures f WHERE f.plan_id=p.id)`

/** One source takes one import at a time. The refusal names the import in the way and what this agent can do about it. */
export async function explainPending(request:DoorRequest,uploadPrefix:string,refusal:ToolRefusal){
 const {pending_id:planId}=await lineage(request)
 const pending=planId&&await request.options.database.prepare(`SELECT (${neverApplied}) waits,EXISTS(SELECT 1 FROM ik_door_uploads u WHERE u.installation_id=p.installation_id
   AND u.namespace=p.namespace AND u.bundle_sha256=p.bundle_sha256 AND substr(u.id,1,length(?))=?) own FROM ik_door_plans p WHERE p.id=?`)
  .bind(uploadPrefix,uploadPrefix,planId).first<{waits:number;own:number}>()
 if(!pending)return refusal
 const reason=!pending.own?`The import ${planId} is in the way. Another agent or connection made it, and only that one can apply it, or drop it with happytohelp.import.discard while nobody has approved it.`
  :pending.waits?`Your review ${planId} is still waiting. Apply it with happytohelp.import.apply, or drop it with happytohelp.import.discard and this id. Then preview this file again.`
  :`Your import ${planId} was approved and is not finished, so happytohelp.import.discard can no longer drop it. Check happytohelp.import.status and the tickets with the owner before continuing the approved import. Do not undo live work to start another review.`
 return new ToolRefusal(refusal.code,refusal.code,{planId,reason})
}

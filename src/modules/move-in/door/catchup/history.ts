import {Buffer} from 'node:buffer'
import type {Env} from '../../../../platform/env'
import {ToolRefusal,type ToolContext} from '../../../../vendor/agent-base/modules/agent-door/index'
import type {EffectPlan} from '../../../../vendor/agent-base/modules/agent-door/effect-types'
import type {D1Sql} from '../../../import-kit/src/d1/types'
import {loadSnapshot,planRow,sql,statement} from '../../../import-kit/src/door/store'
import {importedTargets} from '../../../import-kit/src/door/inventory'
import {canonicalJson,sha256} from '../../../import-kit/src/provenance/identity'
import {undoReferencesClear} from '../../undo-references'
import type {Run} from '../../types'
import type {NativeValue} from '../../readers/normalise'
import {historySource} from './packed-history'
import {sourceManifest} from './manifest'
import {catchupRequest} from './access'
import {assertCatchupTarget} from './run'

const held=():never=>{throw new ToolRefusal('effect_evidence_unavailable')}
type HistoryOperation='apply'|'undo'

export async function reviewedHistory(env:Env,ctx:ToolContext,action:HistoryOperation,args:Record<string,unknown>){
 const id=String(args.planId)
 await assertCatchupTarget(env,ctx,action,id)
 const {request,admission}=await catchupRequest(env,ctx,action,'',undefined)
 const row=await planRow(request,id),snapshot=await loadSnapshot(request,row),{plan}=snapshot
 if(action==='apply'&&args.reviewedFingerprint!==row.fingerprint)throw new ToolRefusal('review_fingerprint_mismatch')
 if(sourceManifest(plan.entries).digest!==admission.order.source_manifest||plan.entries.some(e=>e.erased||e.rejection)||
  snapshot.differences.replacements.length||snapshot.differences.conflicts.length)return held()
 // Source records, mapped target images and retained original bytes all come
 // from the server's verified snapshot. No caller classification is trusted.
 const contactIds=new Set<string>(),targets=plan.entries.flatMap(entry=>entry.effects)
 if(!plan.entries.every(entry=>historySource(entry.source)))return held()
 for(const effect of targets){
  const {tables}=effect.value as unknown as NativeValue
  if(effect.expectedRevision!==undefined||effect.attachment)return held()
  if(effect.targetKind==='conversation'){
   const conversation=tables.conversations?.[0],history=tables.move_in_conversations?.[0]
   if(!conversation||history?.vendor!=='zendesk'||history.source_state!=='closed'||tables.media?.length||tables.move_in_attachment_bytes?.length)return held()
   contactIds.add(conversation.contact_id)
  }else if(effect.targetKind==='contact'){
   if(tables.contacts?.[0]?.is_verified!==0||tables.contact_companies?.length)return held()
   contactIds.add(effect.targetId)
  }else return held()
 }
 const [artifact]=plan.source.artifacts
 if(plan.source.artifacts.length!==1||artifact.sha256!==row.bundle_sha256||artifact.original?.status!=='available')return held()
 const bytes=Buffer.from(artifact.original.base64,'base64')
 if(bytes.length!==artifact.size||sha256(bytes)!==artifact.sha256)return held()
 // Publishing a closed ticket into an already accessible customer account
 // would change what that customer sees. Keep that path outside this grant.
 const project=request.options.destination
 const guard:D1Sql[]= [
  sql(`NOT EXISTS(SELECT 1 FROM json_each(?) c WHERE
   EXISTS(SELECT 1 FROM contacts t WHERE t.project_id=? AND t.id=c.value AND t.is_verified<>0)
   OR EXISTS(SELECT 1 FROM sessions s WHERE s.project_id=? AND s.contact_id=c.value)
   OR EXISTS(SELECT 1 FROM portal_identities i WHERE i.project_id=? AND i.contact_id=c.value)
   OR EXISTS(SELECT 1 FROM contact_companies link WHERE link.project_id=? AND link.contact_id=c.value))`,JSON.stringify([...contactIds]),project,project,project,project),
  sql(`EXISTS(SELECT 1 FROM ik_door_plans WHERE id=? AND snapshot_hash=? AND complete=1)
   AND EXISTS(SELECT 1 FROM ik_door_plan_chunks WHERE plan_id=?)`,row.id,row.snapshot_hash,row.id)
 ]
 const effects:EffectPlan['effects']=[{kind:'internal',write:action==='apply'?'copy-closed-zendesk-history':'reverse-reviewed-history'}]
 const details:Record<string,unknown>={plan:id,namespace:'zendesk',reviewedFingerprint:row.fingerprint,originals:'verified'}
 if(action==='undo'){
  const job=row.job_id&&await request.options.database.prepare(`SELECT j.state,n.head_id,n.pending_id FROM ik_jobs j
   JOIN ik_door_namespaces n ON n.installation_id=? AND n.namespace='zendesk'
   WHERE j.id=? AND j.destination=? AND j.operation_key=? AND j.fingerprint=?`)
   .bind(row.installation_id,row.job_id,project,'door:'+id,row.fingerprint).first<{state:string;head_id:string|null;pending_id:string|null}>()
  if(!job||!row.job_id||job.head_id!==id||job.pending_id!==null||!['completed','undoing'].includes(job.state))return held()
  const approval='catchup:'+sha256(JSON.stringify([admission.order.digest,ctx.person.id,ctx.agent.id,id,row.fingerprint]))
  guard.push(sql(`EXISTS(SELECT 1 FROM ik_door_approvals a WHERE a.plan_id=? AND a.fingerprint=? AND a.approval_id=? AND a.reviewer=a.approval_id)
   AND EXISTS(SELECT 1 FROM ik_door_namespaces n JOIN ik_jobs j ON j.id=? WHERE n.installation_id=? AND n.namespace='zendesk'
    AND n.pending_id IS NULL AND (n.head_id=? OR (j.state='undone' AND n.head_id IS ?)))`,
   id,row.fingerprint,approval,row.job_id,row.installation_id,id,row.previous_id))
  guard.push(undoReferencesClear({project_id:project} as Run,row.job_id))
  // Native strict undo also checks each remaining revision within its deleting
  // transaction. Already-reversed rows drop out on a bounded resume.
  const reversed=(await request.options.database.prepare('SELECT target_kind,target_id FROM ik_provenance WHERE job_id=? AND reversed=1')
   .bind(row.job_id).all<{target_kind:string;target_id:string}>()).results
  const done=new Set(reversed.map(r=>canonicalJson([r.target_kind,r.target_id])))
  const owned=snapshot.records.flatMap(r=>r.targets).filter(t=>t.ownerPlanId===id&&!done.has(canonicalJson([t.kind,t.id])))
  const live=await importedTargets(request,owned)
  if(live.some(t=>!t.matches||t.provenance.jobId!==row.job_id))return held()
  const current=new Map(live.map(({provenance:p})=>[canonicalJson([p.targetKind,p.targetId]),p.valueHash]))
  for(const effect of targets.filter(t=>!done.has(canonicalJson([t.targetKind,t.targetId])))){
   const survivingDigest=sha256(canonicalJson(effect.value))
   const removingDigest=current.get(canonicalJson([effect.targetKind,effect.targetId]))
   if(removingDigest!==survivingDigest)return held()
   effects.push({kind:'remove',retention:'replicated',removingResource:effect.targetKind+'/'+effect.targetId,
    survivingResource:'review/'+id+'/'+effect.targetKind+'/'+effect.targetId,removingDigest,survivingDigest})
  }
  Object.assign(details,{job:row.job_id,actor:ctx.agent.id,business:admission.order.business,installation:row.installation_id,head:'current',dependencies:'clear',writes:'unchanged'})
 }
 for(const check of guard)if((await statement(request.options.database,sql('SELECT ('+check.sql+') ok',...check.params??[])).first())?.ok!==1)return held()
 return {guard,effects,details,evidence:{order:admission.order.digest,plan:id,snapshot:row.snapshot_hash,original:row.bundle_sha256}}
}

import type {ImportPlan,SourceBundle} from '../import-kit/src/types'
import type {NativeValue} from './readers/normalise'
import {recordKey,type PreparedMapping} from './types'

// The kit requires a disposition for an entry without its own native effect.
// This marker records its use as evidence inside the private plan.
export const STAFF_EVIDENCE_CARRIED='staff_evidence_carried'
const GROUP_ACCESS_REVIEW='group_memberships_and_default_require_native_review'

export function doorReviewDispositions(plan:ImportPlan){
 const unresolved=plan.entries.filter(entry=>entry.unmapped.length)
 const unmapped=unresolved.filter(entry=>!entry.unmapped.some(item=>item.reason===STAFF_EVIDENCE_CARRIED))
 const diagnostics=plan.diagnostics.filter(item=>item.code!=='UNMAPPED'||item.message!==STAFF_EVIDENCE_CARRIED)
 return {unmapped,diagnostics,counts:{...plan.counts,unmapped:plan.counts.unmapped-(unresolved.length-unmapped.length)}}
}

/** Resolve evidence after native collisions and authority checks have settled. */
export function settleStaffReview(source:SourceBundle,prepared:PreparedMapping){
 if(!prepared.staffEvidence?.size)return
 const carriedWith=new Map<string,{kind:'staff';id:string}>(),joinedGroups=new Set<string>()
 for(const [key,evidence] of prepared.staffEvidence){
  if(prepared.rejections.has(key)||prepared.known.has(key)||prepared.heldBack?.has(key)||prepared.retained?.has(key))continue
  const staff=prepared.effects.get(key)?.find(effect=>effect.targetKind==='staff')
  if(!staff)continue
  const target={kind:'staff' as const,id:staff.targetId}
  for(const evidenceKey of evidence){
   if(prepared.rejections.has(evidenceKey))continue
   carriedWith.set(evidenceKey,target)
   prepared.omissions.set(evidenceKey,[STAFF_EVIDENCE_CARRIED])
  }
  for(const membership of (staff.value as unknown as NativeValue).tables.ticket_group_members)joinedGroups.add(membership.group_id)
 }
 prepared.carriedWith=carriedWith
 if(!joinedGroups.size)return
 const defaults=new Set(source.records.filter(record=>record.kind==='group_membership'&&(record.payload as any).default===true)
  .map(record=>String((record.payload as any).group_id)))
 for(const record of source.records){
  if(record.kind!=='group')continue
  const key=recordKey(record)
  if(prepared.effects.get(key)?.some(effect=>effect.targetKind==='group'&&joinedGroups.has(effect.targetId))){
   const omissions=prepared.omissions.get(key)??[]
   prepared.omissions.set(key,[...omissions.filter(reason=>reason!==GROUP_ACCESS_REVIEW),
    ...((record.payload as any).default===true||defaults.has(record.sourceId)?['group_default_requires_native_review']:[])])
  }
 }
}

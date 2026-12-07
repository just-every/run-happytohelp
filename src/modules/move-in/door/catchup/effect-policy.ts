import type {Env} from '../../../../platform/env'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../../../vendor/agent-base/modules/agent-door/index'
import type {EffectPlan} from '../../../../vendor/agent-base/modules/agent-door/effect-types'
import type {D1Sql} from '../../../import-kit/src/d1/types'
import {bundleBytes,uploadRow} from '../../../import-kit/src/door/uploads'
import {sha256} from '../../../import-kit/src/provenance/identity'
import {assertCatchupTarget} from './run'
import {catchupAccess,catchupRequest,presentedOrder} from './access'
import {withHistoryGuard} from './effect-guard'
import {reviewedHistory} from './history'
import {packedHistory} from './packed-history'
import {sourceManifest} from './manifest'
import {reviewRetention,preserveReview,type Retention} from './review-retention'

interface Prepared {plan:EffectPlan;guard:D1Sql[];retention?:Retention}

async function prepare(env:Env,tool:ToolDefinition,args:Record<string,unknown>,ctx:ToolContext):Promise<Prepared>{
 const action=tool.name.slice('happytohelp.import.catchup.'.length),order=presentedOrder(ctx)
 const plan:EffectPlan={surfaceId:tool.name+'.history',surface:'business-tool',operation:'ordinary',complete:true,
  effects:[{kind:'internal',write:action}],evidence:{order}}
 if(action==='order'){
  plan.evidence.signedOrder=sha256(String(args.order))
  return {plan,guard:[]}
 }
 await catchupAccess(env,ctx)
 if(action==='apply'||action==='undo'){
  const history=await reviewedHistory(env,ctx,action,args)
  return {plan:{...plan,operation:action==='apply'?'import-apply':'import-undo',effects:history.effects,evidence:history.evidence,import:history.details},guard:history.guard}
 }
 if(action==='discard'||action==='plan'&&args.reviewLabel!==undefined){
  const review=await reviewRetention(env,ctx,String(args.reviewLabel??args.label),action==='plan')
  return {plan:{...plan,effects:review.effects,evidence:review.evidence},guard:review.guard??[],retention:review.retention}
 }
 if(action==='plan'){
  const id=String(args.uploadId),admission=await assertCatchupTarget(env,ctx,'plan',id)
  const {request}=await catchupRequest(env,ctx,'plan','',undefined)
  const upload=await uploadRow(request,id),bytes=await bundleBytes(request,upload)
  const manifest=sourceManifest(packedHistory(upload.name,bytes).map(source=>({source})))
  if(manifest.digest!==admission.order.source_manifest)throw new ToolRefusal('order_source_mismatch')
  plan.evidence={order,upload:id,bundle:upload.bundle_sha256,manifest:manifest.digest}
 }else if(action==='status'||action==='reconcile'){
  await assertCatchupTarget(env,ctx,action,String(args.planId))
  plan.evidence.plan=String(args.planId)
 }else if(action==='upload'){
  if(typeof args.digest!=='string'||!/^[a-f0-9]{64}$/.test(args.digest))throw new ToolRefusal('upload_transport_required')
  plan.evidence.digest=args.digest
 }else if(action!=='reviews')throw new ToolRefusal('effect_surface_unsupported')
 return {plan,guard:[]}
}

export function historyTool(env:Env,tool:ToolDefinition):ToolDefinition{
 const prepared=new WeakMap<Record<string,unknown>,Prepared>()
 return {...tool,effectPolicy:{surfaces:[tool.name+'.history'],
  async prepare(args,ctx){
   const review=await prepare(env,tool,args,ctx)
   prepared.set(args,review)
   return review.plan
  },
  async execute(args,ctx,fence){
   const review=prepared.get(args)
   if(!review)throw new ToolRefusal('effect_evidence_unavailable')
   let guarded=withHistoryGuard(ctx,fence,review.guard)
   if(review.plan.effects.some(effect=>effect.kind==='remove'&&effect.retention==='sole-copy'))throw new ToolRefusal('review_source_not_retained')
   if(review.retention){
    const {guard,archiveId,bytes,sha256}=await preserveReview(env,guarded,review.retention,tool.name)
    if(args.reviewLabel!==undefined)return {result:{label:args.reviewLabel,state:'source_retained',archiveId,bytes,sha256}}
    guarded=withHistoryGuard(ctx,fence,[...review.guard,guard])
   }
   const answer=await tool.run(args,guarded)
   // Only this private, digest-only receipt proceeds to native chunk custody.
   if(tool.name==='happytohelp.import.catchup.upload'&&answer.result&&typeof answer.result==='object')return {...answer,result:{...answer.result,admittedFingerprint:fence.fingerprint}}
   return answer
  }}}
}

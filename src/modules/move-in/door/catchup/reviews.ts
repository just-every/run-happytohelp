import type {Env} from '../../../../platform/env'
import {actorFor} from '../../../../edition/agent-door/read'
import {installationTrust} from '../../../../edition/agent-door/trust'
import {agentAuthority,nativeAgentAuthority} from '../../../../platform/agent-authority'
import {ToolRefusal,type ToolContext} from '../../../../vendor/agent-base/modules/agent-door/index'
import {sql,transact} from '../../../import-kit/src/door/store'
import {bindClaim,claimedDestination,authorizedDatabase} from '../authority'
import {discardableUpload,discardReview,type DiscardWriter} from '../../discard'
import type {Run} from '../../types'
import {historyAuthority} from './effect-guard'
import {verifyOrder} from './order'
import {catchupAccess,currentBinding,orderGate,presentedOrder} from './access'

/** The original native review, exactly as the owner's order named it: the
 * stored acting person, workspace, vendor and reviewed fingerprint. */
const reviewMatch=(run:string,project:string,reviewer:string,fingerprint:string)=>sql(`EXISTS(SELECT 1 FROM move_in_runs WHERE id=? AND project_id=? AND actor_id=? AND vendor='zendesk'
 AND review_fingerprint=? AND json_extract(plan_json,'$.fingerprint')=? AND state IN ('ready','discarding') AND ${discardableUpload})`,run,project,reviewer,fingerprint,fingerprint)

/** Accept the signed order the token's consent names. Every named review must
 * still be the reviewer's own never-approved Ready upload with its fingerprint,
 * unless this same order already discarded it. Nothing in the workspace changes. */
export async function acceptOrder(env:Env,ctx:ToolContext,jws:unknown){
 const consent=presentedOrder(ctx),trust=installationTrust(env,ctx.origin)
 if(!trust)throw new ToolRefusal('order_installation_changed')
 const verified=await verifyOrder(trust,jws,Math.floor(ctx.now()/1000)),{order}=verified
 if(verified.digest!==consent)throw new ToolRefusal('order_consent_mismatch')
 if(order.executor!==ctx.agent.id||order.sponsor!==ctx.person.id)throw new ToolRefusal('order_actor_mismatch')
 const {claim,envelope}=await currentBinding(env,ctx,order)
 const actor=await actorFor(env,ctx,'data.import')
 if(actor.role!=='owner'&&actor.role!=='admin'||actor.id!==order.reviewer||actor.projectId!==order.project)throw new ToolRefusal('order_actor_mismatch')
 if(!await env.DB.prepare('SELECT 1 FROM h2h_business_project WHERE singleton=1 AND project_id=?').bind(order.project).first())throw new ToolRefusal('order_pair_changed')
 const reviews=Object.entries(order.reviews)
 // Bind the signed review map once so even a full order fits the D1 parameter limit
 // together with the receiver, owner and installation checks at commit.
 const mismatch=sql(`SELECT named.key AS label FROM json_each(?) named WHERE
  NOT EXISTS(SELECT 1 FROM move_in_runs WHERE id=json_extract(named.value,'$.run') AND project_id=? AND actor_id=? AND vendor='zendesk'
   AND review_fingerprint=json_extract(named.value,'$.digest') AND json_extract(plan_json,'$.fingerprint')=review_fingerprint
   AND state IN ('ready','discarding') AND ${discardableUpload})
  AND NOT EXISTS(SELECT 1 FROM h2h_import_order_reviews r WHERE r.order_digest=? AND r.label=named.key
   AND r.run_id=json_extract(named.value,'$.run') AND r.fingerprint=json_extract(named.value,'$.digest')
   AND r.reviewer_id=? AND r.discarded_at IS NOT NULL)`,JSON.stringify(order.reviews),order.project,order.reviewer,verified.digest,order.reviewer)
 const missing=await env.DB.prepare(mismatch.sql+' LIMIT 1').bind(...mismatch.params!).first<{label:string}>()
 if(missing)throw new ToolRefusal('order_review_mismatch','order_review_mismatch',{label:missing.label})
 // Bind the installation's import destination as the general door would. This
 // opens nothing: the general switch and its per-install setting stay as they are.
 await bindClaim(env,claim,historyAuthority(ctx,sql('1')))
 const binding=await claimedDestination(env,claim)
 if(!binding||binding.project_id!==order.project)throw new ToolRefusal('order_pair_changed')
 const guard=sql(`NOT EXISTS(${mismatch.sql}) AND EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=0 AND owner_id=?) AND EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND local_paused=0 AND envelope=?)`,...mismatch.params!,order.owner,envelope)
 await transact(env.DB as any,historyAuthority(ctx,guard),[
  sql(`INSERT INTO h2h_import_orders(digest,jti,installation_id,origin,business,business_owner,executor,sponsor_id,project_id,worker,signed_source,generation,policy_revision,policy_seq,policy_digest,source_manifest,expires,order_jws,accepted_at)
   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(digest) DO NOTHING`,verified.digest,verified.jti,order.installation,order.origin,order.business,order.owner,order.executor,order.sponsor,order.project,order.worker,order.signedSource,order.generation,
   order.policy.revision,order.policy.seq,order.policy.digest,order.sourceDigest,verified.expires,verified.jws,ctx.now()),
  ...reviews.map(([label,{run,digest}])=>sql('INSERT INTO h2h_import_order_reviews(order_digest,label,run_id,fingerprint,reviewer_id) VALUES(?,?,?,?,?) ON CONFLICT(order_digest,label) DO NOTHING',verified.digest,label,run,digest,order.reviewer)),
 ])
 return {order:verified.digest,expires:order.expires,reviews:await orderReviews(env,verified.digest)}
}

async function orderReviews(env:Env,digest:string){
 return (await env.DB.prepare(`SELECT r.label,r.run_id run,r.fingerprint,r.reviewer_id reviewer,r.discarded_at,m.state FROM h2h_import_order_reviews r
  LEFT JOIN move_in_runs m ON m.id=r.run_id AND m.actor_id=r.reviewer_id AND m.review_fingerprint=r.fingerprint WHERE r.order_digest=? ORDER BY r.label`).bind(digest)
  .all<{label:string;run:string;fingerprint:string;reviewer:string;discarded_at:number|null;state:string|null}>()).results
  .map(row=>({label:row.label,run:row.run,fingerprint:row.fingerprint,reviewer:row.reviewer,state:row.discarded_at!==null?'discarded':row.state??'missing'}))
}

export async function listOrderReviews(env:Env,ctx:ToolContext){
 const admission=await catchupAccess(env,ctx),{order}=admission
 const reviews=await orderReviews(env,order.digest),guard=historyAuthority(ctx,orderGate(admission))
 if(!(await env.DB.prepare('SELECT 1 WHERE '+guard.sql).bind(...guard.params??[]).first()))throw new ToolRefusal('effect_authority_unavailable')
 return {order:order.digest,reviews}
}

/** Discard one of the order's original reviews under its original reviewer.
 * The run keeps its recorded actor; the ledger attributes the delegated act to
 * this manager in the same batch that removes the run. */
export async function discardOrderReview(env:Env,ctx:ToolContext,label:string,tool:string){
 const admission=await catchupAccess(env,ctx),{order,actor}=admission
 const review=await env.DB.prepare('SELECT * FROM h2h_import_order_reviews WHERE order_digest=? AND label=?').bind(order.digest,label).first<{run_id:string;fingerprint:string;reviewer_id:string;discarded_at:number|null}>()
 if(!review)throw new ToolRefusal('not_found')
 if(review.discarded_at!==null)return {label,run:review.run_id,state:'discarded'}
 if(review.reviewer_id!==actor.id)throw new ToolRefusal('order_actor_mismatch')
 const run=await env.DB.prepare(`SELECT * FROM move_in_runs WHERE id=? AND project_id=? AND actor_id=? AND vendor='zendesk' AND review_fingerprint=?`).bind(review.run_id,order.project_id,review.reviewer_id,review.fingerprint).first<Run>()
 if(!run)throw new ToolRefusal('order_review_mismatch','order_review_mismatch',{label})
 const capability=(await agentAuthority(env,actor,ctx,tool,'data.import','signed-business'))[nativeAgentAuthority]
 const live=reviewMatch(review.run_id,order.project_id,review.reviewer_id,review.fingerprint),gate=orderGate(admission)
 const recorded=sql('EXISTS(SELECT 1 FROM h2h_import_order_reviews WHERE order_digest=? AND label=? AND discarded_at IS NOT NULL)',order.digest,label)
 const authority=sql(`EXISTS(${capability.sql}) AND (${gate.sql}) AND ((${live.sql}) OR (${recorded.sql}))`,...capability.params,...gate.params!,...live.params!,...recorded.params!)
 const current=historyAuthority(ctx,authority),guarded=authorizedDatabase(env.DB,current)
 const ledger=()=>guarded.prepare(`UPDATE h2h_import_order_reviews SET discarded_at=?,discarded_by=?,discard_operation=? WHERE order_digest=? AND label=? AND discarded_at IS NULL
  AND NOT EXISTS(SELECT 1 FROM move_in_runs WHERE id=?)`).bind(ctx.now(),ctx.agent.id,ctx.operationId,order.digest,label,review.run_id)
 const writer:DiscardWriter={prepare:sql=>guarded.prepare(sql),batch:async statements=>(await guarded.batch([...statements,ledger()])) as any}
 await discardReview(env,run,writer,async()=>{
  if(!(await env.DB.prepare('SELECT 1 WHERE '+current.sql).bind(...current.params??[]).first()))throw new ToolRefusal('effect_authority_unavailable')
 }).catch(error=>{throw new ToolRefusal('discard_refused',error instanceof Error?error.message:'discard_refused')})
 if(!await env.DB.prepare('SELECT 1 FROM h2h_import_order_reviews WHERE order_digest=? AND label=? AND discarded_at IS NOT NULL').bind(order.digest,label).first())throw new ToolRefusal('discard_refused')
 return {label,run:review.run_id,reviewer:review.reviewer_id,state:'discarded'}
}

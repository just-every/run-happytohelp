import type {Env} from '../../../../platform/env'
import {actorFor} from '../../../../edition/agent-door/read'
import {installationTrust} from '../../../../edition/agent-door/trust'
import {canonical} from '../../../../vendor/agent-base/modules/agent-door/policy/document'
import {ToolRefusal,type ToolContext} from '../../../../vendor/agent-base/modules/agent-door/index'
import {sha256} from '../../../import-kit/src/provenance/identity'
import {sql} from '../../../import-kit/src/door/store'
import type {D1Sql} from '../../../import-kit/src/d1/types'
import type {DoorAction} from '../../../import-kit/src/door/index'
import {claimTrust,claimedDestination} from '../authority'
import {importRequest,type ImportAdmission} from '../agent-run'
import {historyAuthority} from './effect-guard'
import {catchupScope,type CatchupOrder} from './order'

export interface OrderRow {
 digest:string;installation_id:string;origin:string;business:string;business_owner:string;executor:string;sponsor_id:string;project_id:string
 worker:string;signed_source:string;generation:string;policy_revision:number;policy_seq:number;policy_digest:string;source_manifest:string;expires:number
}
export interface CatchupAdmission extends ImportAdmission {order:OrderRow;envelope:string}

/** Only the token's consent names the order. A scope without a stored, signed
 * order, or a token minted for another order, reaches nothing. */
export function presentedOrder(ctx:ToolContext){
 if(ctx.door!=='mcp'||ctx.grant?.catalogue!=='rer-agent-classes/2'||!ctx.scopes.includes(catchupScope))throw new ToolRefusal('insufficient_scope')
 if(typeof ctx.consent!=='string'||!/^[a-f0-9]{64}$/.test(ctx.consent))throw new ToolRefusal('order_required')
 return ctx.consent
}

/** The serving deployment, the paired Business and its current signed policy
 * head, read now. Each must equal what the owner's order was bound to. */
export async function currentBinding(env:Env,ctx:ToolContext,order:Pick<CatchupOrder,'business'|'owner'|'worker'|'signedSource'|'policy'|'installation'|'origin'|'generation'>){
 const trust=installationTrust(env,ctx.origin),claim=claimTrust(env,ctx.origin)
 if(!trust||!claim||claim.installationId!==order.installation||claim.appOrigin!==order.origin)throw new ToolRefusal('order_installation_changed')
 if(!env.RER_DEPLOY_FINGERPRINT||env.RER_DEPLOY_FINGERPRINT!==order.worker||!env.RER_DEPLOY_SOURCE||env.RER_DEPLOY_SOURCE!==order.signedSource)throw new ToolRefusal('order_receiver_changed')
 if(ctx.grant?.receiver?.pair_generation!==order.generation)throw new ToolRefusal('order_pair_changed')
 const pair=await env.DB.prepare('SELECT stopped FROM bs_settings WHERE singleton=1 AND owner_id=?').bind(order.owner).first<{stopped:number}>()
 if(!pair)throw new ToolRefusal('order_pair_changed')
 if(pair.stopped!==0)throw new ToolRefusal('business_stopped')
 const state=await env.DB.prepare('SELECT envelope,local_paused FROM agent_door_state WHERE id=1').first<{envelope:string|null;local_paused:number}>()
 const envelope=state?.envelope?JSON.parse(state.envelope):null
 if(!state||!envelope||state.local_paused||envelope.paused)throw new ToolRefusal('agents_paused')
 if(!Number.isFinite(envelope.exp)||envelope.exp*1000<=ctx.now())throw new ToolRefusal('policy_unavailable')
 if(envelope.business!==order.business)throw new ToolRefusal('order_pair_changed')
 if(envelope.revoked?.agents?.includes(ctx.agent.id)||ctx.consent&&envelope.revoked?.consents?.includes(ctx.consent)
  ||await env.DB.prepare('SELECT 1 FROM agent_door_agents WHERE id=? AND revoked=1').bind(ctx.agent.id).first())throw new ToolRefusal('consent_revoked')
 if(envelope.revision!==order.policy.revision||!(envelope.seq>=order.policy.seq)||!envelope.document||sha256(canonical(envelope.document))!==order.policy.digest)throw new ToolRefusal('order_policy_changed')
 return {trust,claim,envelope:state.envelope!}
}

const rowOrder=(row:OrderRow)=>({business:row.business,owner:row.business_owner,worker:row.worker,signedSource:row.signed_source,installation:row.installation_id,origin:row.origin,generation:row.generation,
 policy:{revision:row.policy_revision,seq:row.policy_seq,digest:row.policy_digest}})

/** The acting manager and native sponsor under a stored order, with the SQL
 * every batch asserts: the order unexpired and unchanged in custody, the pair
 * and Business unstopped, and the exact signed policy envelope still current. */
export async function catchupAccess(env:Env,ctx:ToolContext):Promise<CatchupAdmission>{
 const digest=presentedOrder(ctx)
 const order=await env.DB.prepare('SELECT * FROM h2h_import_orders WHERE digest=?').bind(digest).first<OrderRow>()
 if(!order)throw new ToolRefusal('order_required')
 if(order.executor!==ctx.agent.id||order.sponsor_id!==ctx.person.id)throw new ToolRefusal('order_actor_mismatch')
 if(order.expires*1000<=ctx.now())throw new ToolRefusal('order_expired')
 const {claim,envelope}=await currentBinding(env,ctx,rowOrder(order))
 const actor=await actorFor(env,ctx,'data.import')
 if(actor.role!=='owner'&&actor.role!=='admin'||actor.id!==order.sponsor_id||actor.projectId!==order.project_id)throw new ToolRefusal('order_actor_mismatch')
 const binding=await claimedDestination(env,claim)
 if(!binding||binding.project_id!==order.project_id)throw new ToolRefusal('order_pair_changed')
 return {actor,claim,binding,order,envelope}
}

export function orderGate({order,envelope}:CatchupAdmission):D1Sql{
 return sql(`EXISTS(SELECT 1 FROM h2h_import_orders o WHERE o.digest=? AND o.executor=? AND o.sponsor_id=? AND o.installation_id=? AND o.project_id=? AND o.generation=? AND o.expires>unixepoch()
  AND EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=0 AND owner_id=o.business_owner)
  AND EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND local_paused=0 AND envelope=?
   AND json_extract(envelope,'$.business')=o.business AND json_extract(envelope,'$.revision')=o.policy_revision
   AND json_extract(envelope,'$.exp')>unixepoch()))`,order.digest,order.executor,order.sponsor_id,order.installation_id,order.project_id,order.generation,envelope)
}

/** Fresh custody belongs to this order, installation, manager and sponsor. */
export const catchupUploadPrefix=(admission:CatchupAdmission,ctx:ToolContext)=>
 'catchup-'+sha256(JSON.stringify([admission.order.digest,admission.claim.installationId,'zendesk',ctx.person.id,ctx.agent.id]))+'-'

/** A kit request under the order. A tool run also requires that the policy
 * the door decided this call under is still the adopted one at execution. */
export async function catchupRequest(env:Env,ctx:ToolContext,action:DoorAction,tool:string,policy:'signed-business'|undefined,uploadId?:string){
 const admission=await catchupAccess(env,ctx)
 const admitted=await importRequest(env,ctx,'zendesk',action,admission,{gate:historyAuthority(ctx,orderGate(admission)),tool,policy},uploadId)
 return {...admitted,admission}
}

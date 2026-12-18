import type {Actor,Env} from '../../platform/env'
import {nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import type {EffectPolicy} from '../../vendor/agent-base/modules/agent-door/effect-types'
import {captureGrant,grantGuard,customerSurface} from './effect-authority'
import {effectOwner} from './effect-owner'

/** What a customer-facing action will deliver, bound into the reviewed plan before anyone approves it. */
export interface CustomerDelivery {audience:string;recipients:number;evidence:Record<string,unknown>}
type BindNative=(authority:NativeAgentAuthority)=>void
type NativeRun=(args:Record<string,unknown>,ctx:ToolContext,bind:BindNative)=>ReturnType<ToolDefinition['run']>

const refused=():never=>{throw new ToolRefusal('effect_evidence_unavailable')}

// What the owner's first yes to each kind means, shown on that first ask.
const standingWords:Record<string,string>={
 'happytohelp.conversations.reply.customer':'Your yes sends this reply and lets your manager send replies to customers from now on without asking you. You can take it back at any time.',
 'happytohelp.articles.publish.public':'Your yes publishes this article and lets your manager publish help articles from now on without asking you. You can take it back at any time.',
}

/**
 * The /2 adapter for a customer reply or a public article. Each call is one
 * business-tool plan whose delivery is classed customer-send. The commit that
 * makes the message or the page carries the receiver fence, the owner's live
 * grant and either that owner's approval of this exact plan or his standing
 * approval of the kind.
 */
export function customerEffects(env:Env,name:string,scope:string,access:(ctx:ToolContext)=>Promise<Actor>,
 delivery:(actor:Actor,args:Record<string,unknown>)=>CustomerDelivery|undefined,run:NativeRun):EffectPolicy{
 const surface=customerSurface(name)
 if(!surface)throw new Error('No customer surface for '+name)
 return {
  surfaces:[surface],
  // His first yes to the kind stands until he takes it back, unless his policy caps or reviews it.
  standing:{[surface]:standingWords[surface]!},
  async prepare(args,ctx){
   const actor=await access(ctx)
   if(!ctx.grant||!ctx.consent||!ctx.idempotencyKey||!ctx.clientId||!ctx.scopes.includes(scope)||ctx.door!=='mcp')return refused()
   const owner=await effectOwner(env,ctx.grant.business,ctx.grant.installation)
   if(!owner||owner.owner!==ctx.grant.subject||owner.nativeOwner!==actor.id||owner.project!==actor.projectId)return refused()
   // The native classifier prepared this exact snapshot for the same arguments.
   const planned=delivery(actor,args)
   if(!planned||!Number.isSafeInteger(planned.recipients)||planned.recipients<1)return refused()
   return {surfaceId:surface,surface:'business-tool',operation:'ordinary',complete:true,
    effects:[{kind:'delivery',audience:planned.audience,customerRecipients:planned.recipients}],
    evidence:planned.evidence}
  },
  async execute(args,ctx,fence){
   const grant=await captureGrant(env,ctx,name,String(args.id))
   const live=await grantGuard(env,grant,fence.fingerprint,fence.standing)
   try{
    return await run(args,ctx,authority=>{
     authority[nativeAgentAuthority].assertions=[{sql:fence.sql,params:fence.values},{sql:`EXISTS(${live.sql})`,params:live.params}]
    })
   }catch(error){
    if(String(error).includes('IMPORT_ATOMIC_GUARD'))throw new ToolRefusal('effect_evidence_unavailable')
    throw error
   }
  },
 }
}

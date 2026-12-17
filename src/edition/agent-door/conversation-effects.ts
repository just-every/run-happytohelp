import {reviewedDraftGuards,type DraftAuthority} from '../../modules/conversations/drafts'
import type {Env} from '../../platform/env'
import type {NativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {canonical} from '../../vendor/agent-base/modules/agent-door/policy/document'
import {delegatedUpdate,prepareDelegatedUpdate,type ReviewedUpdate,type UpdateInput} from '../../modules/tickets/delegated-update'
import {captureGrant,grantGuard} from './effect-authority'
import {bindNoticeExecution} from './notice-reservation'
import {actorFor} from './read'
import {effectOwner} from './effect-owner'

type NativeRun=(args:Record<string,unknown>,ctx:ToolContext,bind?:(authority:NativeAgentAuthority)=>void)=>ReturnType<ToolDefinition['run']>
const update='happytohelp.conversations.update'
const draft='happytohelp.conversations.draft'
const refused=():never=>{throw new ToolRefusal('effect_evidence_unavailable')}

export function withConversationEffects(env:Env,tool:ToolDefinition,run:NativeRun):ToolDefinition{
 if(tool.name!==update&&tool.name!==draft)return tool
 const isUpdate=tool.name===update
 const prepared=new WeakMap<Record<string,unknown>,Awaited<ReturnType<typeof prepareDelegatedUpdate>>>()
 const originalSummary=tool.summary!
 return {...tool,
  async summary(args,ctx){
   const summary=await originalSummary(args,ctx)
   const evidence=prepared.get(args)?.evidence
   const notices=evidence?.notices
   if(!notices?.length)return summary
   return {...summary,recipients:[...new Set(notices.flatMap(({notice})=>notice.recipients.map(r=>r.email)))],
    items:[...summary.items??[],
     ...(evidence?.visibility.kind==='requester'?[`The requester can see priority change from ${evidence.visibility.priority.from} to ${evidence.visibility.priority.to}.`]:[]),
     ...notices.flatMap(({ruleId,version,notice})=>[
     `Workflow ${ruleId}, version ${version}`,`From: ${notice.from}`,notice.subject,notice.text,
     ...notice.recipients.map(r=>`Deliver to ${r.email}${r.replyTo?' (replies to '+r.replyTo+')':''}`)
    ])]}
  },
  effectPolicy:{
   surfaces:isUpdate?[update+'.internal',update+'.workflow-customer']:[draft+'.create'],
   async prepare(args,ctx){
    const actor=await actorFor(env,ctx,isUpdate?'conversations.manage':'conversations.reply')
    if(!ctx.grant||!ctx.consent||!ctx.idempotencyKey||!ctx.clientId||!ctx.scopes.includes(tool.scope)||ctx.door!=='mcp')return refused()
    const owner=await effectOwner(env,ctx.grant.business,ctx.grant.installation)
    if(!owner||owner.owner!==ctx.grant.subject||owner.nativeOwner!==actor.id||owner.project!==actor.projectId)return refused()
    if(isUpdate){
     const plan=await prepareDelegatedUpdate(env,actor.projectId,args as UpdateInput)
     prepared.set(args,plan)
     return {surfaceId:update+(plan.evidence.notices.length?'.workflow-customer':'.internal'),
      surface:'business-tool',operation:'ordinary',complete:true,effects:plan.effects,evidence:plan.evidence}
    }
    // Replacing an authored draft can discard unique work. Only admit creation
    // into an empty composer slot. saveReplyDraft also checks this on INSERT.
    if(args.draft_id!==null)return refused()
    const row=await env.DB.prepare(`SELECT c.id FROM conversations c WHERE c.project_id=? AND c.id=? AND c.revision=?
     AND c.last_message_id IS ? AND c.status_category<>'closed'
     AND NOT EXISTS(SELECT 1 FROM macro_drafts d WHERE d.project_id=c.project_id AND d.conversation_id=c.id AND d.actor_id=?)`)
     .bind(actor.projectId,args.id,args.revision,args.last_message_id,actor.id).first()
    if(!row)return refused()
    return {surfaceId:draft+'.create',surface:'business-tool',operation:'ordinary',complete:true,
     effects:[{kind:'internal',write:'create-unsent-reply-draft'}],
     evidence:{project:actor.projectId,ticket:args.id,composer:actor.id,revision:args.revision,lastMessage:args.last_message_id}}
   },
   async execute(args,ctx,fence){
    const plan=prepared.get(args),customer=isUpdate&&!!plan?.evidence.notices.length
    if(isUpdate&&(!plan||canonical(plan.evidence)!==canonical(fence.plan.evidence)||canonical(plan.effects)!==canonical(fence.plan.effects)))return refused()
    const grant=await captureGrant(env,ctx,tool.name,String(args.id))
    const live=await grantGuard(env,grant,customer?fence.fingerprint:undefined)
    const notice=customer?await bindNoticeExecution(env,grant,fence.fingerprint,plan.evidence.notices,plan.digests):null
    return run(args,ctx,authority=>{
     // The shared receiver fence and the product's grant, ticket and decision
     // checks are consumed by the same D1 write as the operation.
     if(plan){
      (authority as NativeAgentAuthority&{[delegatedUpdate]:ReviewedUpdate})[delegatedUpdate]={...plan,grant:notice?notice.grant:grant,fingerprint:fence.fingerprint,
       authorityGuards:[{sql:fence.sql,params:fence.values},{sql:`EXISTS(${live.sql})`,params:live.params},...(notice?[notice.guard]:[])]}
      return
     }
     const draftAuthority:DraftAuthority=authority
     draftAuthority[reviewedDraftGuards]=[{sql:fence.sql,params:fence.values},{sql:`EXISTS(${live.sql})`,params:live.params}]
    })
   }
  }}
}

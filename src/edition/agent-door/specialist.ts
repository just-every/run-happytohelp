import type {Env} from '../../platform/env'
import {agentAccessGuard,agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import {draftOperationUri} from '../../modules/conversations/draft-operation'
import {draftWake,observeDraft} from '../../modules/conversations/draft-work'
import {specialistCandidates} from '../../modules/conversations/specialist-candidates'
import {specialistContext} from '../../modules/conversations/specialist-context'
import {writeSpecialistDraft} from '../../modules/conversations/specialist-draft'
import {ToolRefusal,type ClassAndFacts,type ResourceDefinition,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {specialistContextTool,specialistResource,specialistScopes,specialistWaitingLimit,specialistWriteTool} from '../delegation/specialist-job'
import {draftJobToolWithEffects} from './draft-job-effects'
import {draftAdmission} from './draft-admission'
import {specialistJobGrant} from './local-credentials'
import {actorFor} from './read'
import {invalidArgument} from './refusals'

type Who=Pick<ToolContext,'door'|'consent'|'scopes'|'clientId'|'agent'|'person'|'ownerSponsorGuard'>
const sensitive:ClassAndFacts[]=[{class:'standard',facts:{measure:1}},{class:'sensitive',facts:{measure:1,kind:'support-content'}}]
const counts={type:'object',additionalProperties:false,required:['persisted_draft_delta','delivery_delta'],
 properties:{persisted_draft_delta:{type:'integer',minimum:0,maximum:1},delivery_delta:{const:0}}}

/** Only a live specialist job grant, through MCP, for its sponsor's workspace: the installing
 * agent's support-specialist grant or a connected application's support.drafts.write consent. */
async function specialistAccess(env:Env,ctx:Who){
 const actor=await actorFor(env,ctx,'conversations.reply')
 return {actor,grant:await specialistJobGrant(env,ctx,actor.projectId)}
}

/** The grant's own current wake and the conversation it still names as waiting. */
async function selected(env:Env,ctx:Who,key:unknown){
 const {actor,grant}=await specialistAccess(env,ctx)
 const wake=await draftWake(env,typeof key==='string'?key:null,grant.grantId)
 if(!wake?.current||!wake.conversation_id)throw new ToolRefusal('not_found')
 for await(const {ticket,check} of specialistCandidates(env,actor,undefined,wake.conversation_id))return {actor,grant,wake,ticket,check}
 throw new ToolRefusal('not_found')
}

/** The wake a write names once: by wake_key, or by an idempotency key that is itself the wake.
 * A key that is not one of this grant's wakes is refused before any policy decision. */
const wrongWake=()=>invalidArgument('wake_key','the wake key of a conversation waiting for this grant, exactly as the resource gave it, or that same key as the idempotency_key')
async function namedWake(env:Env,ctx:Pick<ToolContext,'idempotencyKey'>,args:Record<string,unknown>,grantId:string){
 const keyed=await draftWake(env,ctx.idempotencyKey,grantId)
 const named=args.wake_key===undefined?null:await draftWake(env,String(args.wake_key),grantId)
 if(args.wake_key!==undefined&&(!named||keyed&&keyed.wake_key!==named.wake_key))throw wrongWake()
 const wake=named??keyed
 if(!wake)throw wrongWake()
 return wake
}

export function specialistResourceDefinition(env:Env):ResourceDefinition{
 return {
  uriTemplate:specialistResource,name:'Waiting conversation for the support specialist',
  localDiscoveryScope:specialistWriteTool,effectSurface:'happytohelp.resources.read.specialist-drafts-next',
  mimeType:'application/json',classes:['standard'],classify:()=>[{class:'standard',facts:{measure:1}}],
  async read(_uri,ctx){
   if(!ctx.operationId||!specialistScopes.every(scope=>ctx.scopes.includes(scope)))return null
   const {actor,grant}=await specialistAccess(env,{...ctx,door:'mcp'})
   const member=await agentAccessGuard(env,actor,{...ctx,operationId:ctx.operationId},specialistWriteTool,'conversations.reply')
   const guard=draftAdmission(member,grant,ctx.operationId,'observe')
   return {json:await observeDraft(env,actor,guard,grant.grantId,specialistCandidates(env,actor),specialistWaitingLimit)}
  },
 }
}

export function specialistTools(env:Env):ToolDefinition[]{
 const context=draftJobToolWithEffects({
  name:specialistContextTool,scope:specialistContextTool,title:'Read a waiting conversation and relevant company knowledge',
  description:'For the wake key from happytohelp://specialist-drafts/next, return that conversation and the company knowledge most relevant to it: saved replies, published knowledge pages and earlier team answers with the asker removed.',
  readOnly:true,untrusted:true,
  inputSchema:{type:'object',properties:{wake_key:{type:'string',minLength:1,maxLength:100}},required:['wake_key'],additionalProperties:false},
  outputSchema:{type:'object',additionalProperties:false,required:['company','conversation','knowledge'],properties:{
   company:{type:'object'},conversation:{type:'object'},knowledge:{type:'object'}}},
  classes:['standard','sensitive'],clauses:['CONVERSATION-001','KNOWLEDGE-001','IDENTITY-001'],
  async classify(args,ctx){await selected(env,ctx,args.wake_key);return sensitive},
  async target(args,ctx){const {ticket}=await selected(env,ctx,args.wake_key);return {kind:'conversation',id:ticket.id}},
  async summary(){return {items:['Read one waiting conversation and the company knowledge relevant to it.']}},
  async run(args,ctx,fence){
   const {actor,grant,wake,ticket,check}=await selected(env,ctx,args.wake_key)
   if(fence&&(fence.plan.evidence.conversation!==ticket.id||fence.plan.evidence.revision!==ticket.revision||
      fence.plan.evidence.lastMessage!==ticket.last_message_id))throw new ToolRefusal('native_evidence_changed')
   const member=await agentAccessGuard(env,actor,ctx,specialistContextTool,'conversations.reply')
   const guard=draftAdmission(member,grant,ctx.operationId,'execute',fence)
   if(!await env.DB.prepare(guard.sql).bind(...guard.params).first())throw new ToolRefusal('authority_changed')
   // Base keeps an approved call's whole result in its approval record, which another
   // customer's erasure cannot find. Approved runs therefore get no earlier answers.
   const result=await specialistContext(env,actor,ticket,{earlier:!ctx.approvers.length})
   if(fence&&!await env.DB.prepare(`SELECT 1 FROM h2h_draft_work_wakes WHERE wake_key=? AND current=1
    AND grant_id=? AND conversation_id=? AND EXISTS(${guard.sql}) AND EXISTS(${check.sql})`)
    .bind(wake.wake_key,grant.grantId,ticket.id,...guard.params,...check.params).first())throw new ToolRefusal('authority_changed')
   return {result}
  },
 },async (args,ctx)=>{
  const {actor,grant,wake,ticket}=await selected(env,ctx,args.wake_key)
  return {project:actor.projectId,grant:grant.grantId,wake:wake.wake_key,conversation:ticket.id,
   revision:ticket.revision,lastMessage:ticket.last_message_id}
 })
 const write=draftJobToolWithEffects({
  name:specialistWriteTool,scope:specialistWriteTool,title:'Leave your reply unsent for a person',
  description:'Save your own words, unchanged, as the unsent reply in the conversation named by the wake key (as wake_key, or as the idempotency key). Nothing is sent. Return only the draft and delivery counts.',
  readOnly:false,
  inputSchema:{type:'object',properties:{wake_key:{type:'string',minLength:1,maxLength:100},content:{type:'string',minLength:1,maxLength:10000},
   sources:{type:'array',items:{type:'string',pattern:'^(saved_reply|article|answer):[A-Za-z0-9_-]{1,100}$'},maxItems:10}},required:['content'],additionalProperties:false},
  outputSchema:counts,classes:['standard','sensitive'],clauses:['CONVERSATION-001','IDENTITY-001'],
  async classify(args,ctx){const {grant}=await specialistAccess(env,ctx);await namedWake(env,ctx,args,grant.grantId);return sensitive},
  async summary(args){return {items:['Leave this reply unsent for a person to review:',String(args.content)]}},
  async run(args,ctx,fence){
   const {actor,grant}=await specialistAccess(env,ctx)
   const wake=await namedWake(env,ctx,args,grant.grantId)
   if(typeof args.content!=='string'||!args.content.trim())throw invalidArgument('content','the words of the draft, not blank')
   const authority=await agentAuthority(env,actor,ctx,specialistWriteTool,'conversations.reply')
   const native=authority[nativeAgentAuthority]
   const {sql,params}=draftAdmission(native,grant,ctx.operationId,'execute',fence)
   const operation=await writeSpecialistDraft(env,actor,{[nativeAgentAuthority]:{...native,sql,params}},wake,args.content,
    Array.isArray(args.sources)?args.sources.map(String):[])
   if(!operation&&!await env.DB.prepare(sql).bind(...params).first())throw new ToolRefusal('authority_changed')
   if(operation)ctx.emit('draft.prepared',draftOperationUri(actor.projectId,operation))
   return {result:{persisted_draft_delta:operation?1:0,delivery_delta:0}}
  },
 },async (args,ctx)=>{
  const {actor,grant}=await specialistAccess(env,ctx)
  const wake=await namedWake(env,ctx,args,grant.grantId)
  return {project:actor.projectId,grant:grant.grantId,wake:wake.wake_key,conversation:wake.conversation_id}
 })
 return [context,write]
}

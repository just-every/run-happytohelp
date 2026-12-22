import type {Env} from '../../platform/env'
import {agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import {draftOperationUri} from '../../modules/conversations/draft-operation'
import {isInstallerGrant} from './installer'
import {draftWake} from '../../modules/conversations/draft-work'
import {prepareDraft} from '../../modules/conversations/prepare-draft'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {actorFor} from './read'
import {invalidArgument} from './refusals'
import {draftAdmission} from './draft-admission'
import {draftJobToolWithEffects} from './draft-job-effects'
import {draftJobGrant} from './local-credentials'
import {draftJobTool as name} from '../delegation/draft-job'

const wrongWake=()=>invalidArgument('idempotency_key','the wake key this grant was given for the waiting conversation, unchanged')
export function prepareDraftTool(env:Env):ToolDefinition {
 const access=async(ctx:ToolContext)=>{
  const actor=await actorFor(env,ctx,'conversations.reply')
  const grant=await draftJobGrant(env,ctx,actor.projectId)
  const wake=await draftWake(env,ctx.idempotencyKey,grant.grantId)
  if(isInstallerGrant(ctx.clientId)&&!wake)throw wrongWake()
  return {actor,grant,wake}
 }
 return draftJobToolWithEffects({
  name,scope:name,title:'Prepare an unsent support reply',
  description:'Select one eligible conversation in the authorized workspace and compose an unsent reply inside HappyToHelp. Return only the draft and delivery counts for this operation.',
  readOnly:false,inputSchema:{type:'object',properties:{},additionalProperties:false},
  outputSchema:{type:'object',additionalProperties:false,required:['persisted_draft_delta','delivery_delta'],
   properties:{persisted_draft_delta:{type:'integer',minimum:0,maximum:1},delivery_delta:{const:0}}},
  classes:['standard','sensitive'],clauses:['CONVERSATION-001','IDENTITY-001'],
  // Request permission to inspect private support content before selecting any
  // record. Empty and occupied workspaces disclose the same policy facts.
  async classify(_args,ctx){
   await access(ctx)
   return [{class:'standard',facts:{measure:1}},{class:'sensitive',facts:{measure:1,kind:'support-content'}}]
  },
  async summary(){return {items:['Prepare at most one unsent reply in the authorized workspace.']}},
  async run(_args,ctx,fence){
   const {actor,grant,wake}=await access(ctx)
   const authority=await agentAuthority(env,actor,ctx,name,'conversations.reply')
   const native=authority[nativeAgentAuthority]
   const {sql,params}=draftAdmission(native,grant,ctx.operationId,'execute',fence)
   const guarded={[nativeAgentAuthority]:{...native,sql,params}}
   const operation=await prepareDraft(env,actor,guarded,wake)
   if(!operation&&!await env.DB.prepare(sql).bind(...params).first())throw new ToolRefusal('authority_changed')
   if(operation)ctx.emit('draft.prepared',draftOperationUri(actor.projectId,operation))
   return {result:{persisted_draft_delta:operation?1:0,delivery_delta:0}}
  },
 },async (_args,ctx)=>{
  const {actor,grant,wake}=await access(ctx)
  if(!wake)throw wrongWake()
  return {project:actor.projectId,grant:grant.grantId,wake:wake.wake_key,conversation:wake.conversation_id}
 })
}

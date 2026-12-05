import type {Env} from '../../platform/env'
import {agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import {prepareDraft} from '../../modules/conversations/prepare-draft'
import type {ToolContext,ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {actorFor} from './read'
import {draftJobGrant} from './local-credentials'

export function prepareDraftTool(env:Env):ToolDefinition {
 const name='happytohelp.drafts.prepare'
 const access=async(ctx:ToolContext)=>{
  const actor=await actorFor(env,ctx,'conversations.reply')
  const grant=await draftJobGrant(env,ctx,actor.projectId)
  return {actor,grant}
 }
 return {
  name,scope:name,title:'Prepare an unsent support reply',
  description:'Select one eligible conversation in the authorized workspace and prepare an internal reply from a matching saved reply. Return only the draft and delivery counts for this operation.',
  readOnly:false,inputSchema:{type:'object',properties:{},additionalProperties:false},
  outputSchema:{type:'object',additionalProperties:false,required:['persisted_draft_delta','delivery_delta'],
   properties:{persisted_draft_delta:{type:'integer',minimum:0,maximum:1},delivery_delta:{const:0}}},
  classes:['standard'],clauses:['CONVERSATION-001','IDENTITY-001'],
  async classify(_args,ctx){await access(ctx);return [{class:'standard',facts:{measure:1}}]},
  async summary(){return {items:['Prepare at most one unsent reply in the authorized workspace.']}},
  async run(_args,ctx){
   const {actor,grant}=await access(ctx)
   const authority=await agentAuthority(env,actor,ctx,name,'conversations.reply')
   const native=authority[nativeAgentAuthority]
   const guarded={[nativeAgentAuthority]:{...native,sql:`SELECT 1 WHERE EXISTS(${native.sql}) AND EXISTS(${grant.sql})`,params:[...native.params,...grant.params]}}
   return {result:{persisted_draft_delta:await prepareDraft(env,actor,guarded),delivery_delta:0}}
  },
 }
}

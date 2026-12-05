import type {Env} from '../../platform/env'
import {agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import {draftOperationUri} from '../../modules/conversations/draft-operation'
import {draftWake} from '../../modules/conversations/draft-work'
import {prepareDraft} from '../../modules/conversations/prepare-draft'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {actorFor} from './read'
import {draftJobGrant} from './local-credentials'
import {draftJobTool as name} from '../delegation/draft-job'

export function prepareDraftTool(env:Env):ToolDefinition {
 const access=async(ctx:ToolContext)=>{
  const actor=await actorFor(env,ctx,'conversations.reply')
  const grant=await draftJobGrant(env,ctx,actor.projectId)
  const wake=await draftWake(env,ctx.idempotencyKey,ctx.clientId!.slice(8))
  return {actor,grant,wake}
 }
 return {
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
  async run(_args,ctx){
   const {actor,grant,wake}=await access(ctx)
   const authority=await agentAuthority(env,actor,ctx,name,'conversations.reply')
   const native=authority[nativeAgentAuthority]
   // Admission releases its policy lock before native execution. Bind this write
   // to the admitted document as well as the native role and live grant.
   const policy=`SELECT 1 FROM agent_door_audit a JOIN agent_door_state s ON s.id=1
    WHERE a.id=? AND json_extract(a.row,'$.revision')=coalesce(json_extract(s.envelope,'$.revision'),s.local_revision)
    AND json_extract(a.evidence,'$.document')=coalesce(json_extract(s.envelope,'$.document'),json(s.local_document))`
   const sql=`WITH member_access AS MATERIALIZED (${native.sql}),
    job_access AS MATERIALIZED (${grant.sql}), admitted_policy AS MATERIALIZED (${policy})
    SELECT 1 FROM member_access,job_access,admitted_policy`
   const params=[...native.params,...grant.params,ctx.operationId]
   const guarded={[nativeAgentAuthority]:{...native,sql,params}}
   const operation=await prepareDraft(env,actor,guarded,wake)
   if(!operation&&!await env.DB.prepare(sql).bind(...params).first())throw new ToolRefusal('authority_changed')
   if(operation)ctx.emit('draft.prepared',draftOperationUri(actor.projectId,operation))
   return {result:{persisted_draft_delta:operation?1:0,delivery_delta:0}}
  },
 }
}

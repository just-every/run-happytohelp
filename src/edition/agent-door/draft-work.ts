import type {Env} from '../../platform/env'
import type {ResourceDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {agentAccessGuard} from '../../platform/agent-authority'
import {draftAdmission} from './draft-admission'
import {observeDraft} from '../../modules/conversations/draft-work'
import {draftJobTool} from '../delegation/draft-job'
import {draftJobGrant} from './local-credentials'
import {actorFor} from './read'

export function draftWorkResource(env:Env):ResourceDefinition{
 return {
  uriTemplate:'happytohelp://draft-jobs/next',name:'Pending unsent reply work',
  localDiscoveryScope:draftJobTool,
  mimeType:'application/json',classes:['standard'],classify:()=>[{class:'standard',facts:{measure:1}}],
  async read(_uri,ctx){
   if(!ctx.operationId||!ctx.scopes.includes(draftJobTool))return null
   const actor=await actorFor(env,ctx,'conversations.reply')
   const grant=await draftJobGrant(env,{...ctx,door:'mcp'},actor.projectId)
   const member=await agentAccessGuard(env,actor,{...ctx,operationId:ctx.operationId},draftJobTool,'conversations.reply')
   const guard=draftAdmission(member,grant,ctx.operationId,'observe')
   return {json:await observeDraft(env,actor,guard,grant.grantId)}
  },
 }
}

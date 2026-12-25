import type {Actor,Env} from '../../platform/env'
import type {Permission} from '../../modules/access/catalogue'
import {agentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'

/** What a message to a customer is sent under. An agent of the Business sends under the policy it signed. An agent the owner let in
 * with a key of his own never sends by itself: only his yes to these very words does. */
export function sendAuthority(env:Env,actor:Actor,ctx:ToolContext,tool:string,permission:Permission){
 if(ctx.consent)return agentAuthority(env,actor,ctx,tool,permission,'signed-business')
 if(!ctx.approvers.length)throw new ToolRefusal('approval_required',undefined,{reason:'This waits for the owner\'s own yes and nobody has said yes to it. Nothing was sent.'})
 return agentAuthority(env,actor,ctx,tool,permission)
}

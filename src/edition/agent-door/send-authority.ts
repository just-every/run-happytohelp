import type {Actor,Env} from '../../platform/env'
import type {Permission} from '../../modules/access/catalogue'
import {agentAuthority} from '../../platform/agent-authority'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'

/** What a message to a customer is sent under. An agent of the Business sends under the policy it signed. An agent the owner let in
 * with a key of their own sends with the owner's yes to these very words, or under the rules the owner saved here, which the write
 * compares once more. */
export function sendAuthority(env:Env,actor:Actor,ctx:ToolContext,tool:string,permission:Permission){
 if(ctx.consent)return agentAuthority(env,actor,ctx,tool,permission,'signed-business')
 return agentAuthority(env,actor,ctx,tool,permission,ctx.approvers.length?undefined:'owner-rules')
}

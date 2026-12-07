import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import type {EffectFence} from '../../vendor/agent-base/modules/agent-door/effect-types'
import {isInstallerGrant} from './installer'

type JobRun=(args:Record<string,unknown>,ctx:ToolContext,fence?:EffectFence)=>ReturnType<ToolDefinition['run']>
type JobEvidence=(args:Record<string,unknown>,ctx:ToolContext)=>Promise<Record<string,unknown>>

/** Base binds the predecessor grant, arguments and native classes to this job and
 * reruns preparation at execution. The native reader or writer consumes its fence. */
export function draftJobToolWithEffects(tool:Omit<ToolDefinition,'run'>&{run:JobRun},evidence:JobEvidence):ToolDefinition{
 return {...tool,effectPolicy:{
  surfaces:[tool.name],
  async prepare(args,ctx){
   if(!isInstallerGrant(ctx.clientId)||ctx.door!=='mcp'||ctx.consent||ctx.grant?.catalogue!=='rer-agent-classes/1')
    throw new ToolRefusal('insufficient_scope')
   return {surfaceId:tool.name,surface:'business-tool',operation:'ordinary',complete:true,
    effects:[{kind:'internal',operation:tool.readOnly?'read-waiting-conversation':'create-unsent-reply'}],
    evidence:await evidence(args,ctx)}
  },
  execute:(args,ctx,fence)=>tool.run(args,ctx,fence),
 }}
}

import {hashToken} from '../../platform/auth'
import type {Env} from '../../platform/env'
import {ToolRefusal,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {canonical} from '../../vendor/agent-base/modules/agent-door/policy/document'

/** Bind an authorized native read without persisting its contents in the effect plan. */
export function withSupportReadEffects(env:Env,tool:ToolDefinition,prepared:WeakMap<Record<string,unknown>,{person:string;record:unknown}>):ToolDefinition{
 const surfaceId=tool.name
 return {...tool,effectPolicy:{
  surfaces:[surfaceId],
  async prepare(args,ctx){
   const saved=prepared.get(args)
   if(!saved||saved.person!==ctx.person.id)throw new ToolRefusal('native_evidence_changed')
   return {surfaceId,surface:'business-tool',operation:'ordinary',complete:true,
    effects:[{kind:'internal',read:tool.name}],evidence:{projection:await hashToken(canonical(saved.record))}}
  },
  async execute(args,ctx,fence){
   const result=await tool.run(args,ctx)
   if(await hashToken(canonical(result.result))!==fence.plan.evidence.projection||
      !await env.DB.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.values).first())throw new ToolRefusal('native_evidence_changed')
   return result
  }
 }}
}

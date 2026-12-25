import type {Env} from '../../platform/env'
import type {JsonSchema,ToolContext,ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {targetId} from './input'
import {asking,clauses,object,openTicket,type Opened} from './outside-desk-shared'

type Fence={sql:string;values:(string|number|null)[]}
/** Work inside the company: it reaches no customer, so the policy decides it as any private note. */
export function internal(env:Env,name:string,title:string,description:string,input:Record<string,JsonSchema>,output:Record<string,JsonSchema>,line:(args:any)=>string[],
 native:(args:any,ctx:ToolContext,fence?:Fence)=>Promise<unknown>,committedResult:ToolDefinition['committedResult'],optional:Record<string,JsonSchema>={},before?:(args:Record<string,unknown>,opened:Opened)=>void):ToolDefinition{
 const execute=async(args:Record<string,unknown>,ctx:ToolContext,fence?:Fence)=>{
  const result=await asking(()=>native(args,ctx,fence))
  return {result:{...result as object,operation:ctx.operationId}}
 }
 return {name,scope:name,title,description,readOnly:false,classes:['standard'],clauses,inputSchema:{...object(input),properties:{...input,...optional}} as any,outputSchema:object({...output,operation:targetId}) as any,
  async target(args,ctx){return {kind:'outside_ticket',id:(await openTicket(env,ctx,args.id)).ticket.id}},
  // What was written is written: a call that is only asked again gets its first answer, whatever changed since.
  async classify(args,ctx,completed){const opened=await openTicket(env,ctx,args.id);if(!completed)before?.(args,opened);return [{class:'standard',facts:{measure:1}}]},
  async summary(args,ctx){const {ticket}=await openTicket(env,ctx,args.id);return {target:{id:ticket.id,name:`#${ticket.number} ${ticket.subject}`},items:line(args)}},
  run:execute,committedResult,
  effectPolicy:{surfaces:[name],async prepare(args,ctx){
   const {actor,ticket}=await openTicket(env,ctx,args.id)
   return {surfaceId:name,surface:'business-tool',operation:'ordinary',complete:true,effects:[{kind:'internal',write:name}],evidence:{project:actor.projectId,ticket:ticket.id}}
  },execute},
 }
}

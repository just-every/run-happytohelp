import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {turnedOff,type AutomaticMessage} from '../../modules/management/automatic-messages/state'
import {saveSettings} from '../../modules/management/settings-save'
import {actorFor} from './read'
import {targetId} from './input'
import {automaticMessages,automaticMessagesSchema,turnOffInput,turnOffName as name} from './automatic-messages'
import {committedReceipt,writeAuthority} from './write-guard'

const named=(args:Record<string,unknown>)=>args.messages as AutomaticMessage[]
async function manager(env:Env,ctx:ToolContext,project:unknown){
 if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
 const actor=await actorFor(env,ctx,'settings.manage')
 if(!['owner','admin'].includes(actor.role))throw new ToolRefusal('permission_denied',undefined,{reason:'Only the owner or an admin of the workspace turns automatic messages off.'})
 if(project!==actor.projectId)throw new ToolRefusal('not_found')
 return actor
}

/** Off only makes the business quieter, so it is internal work. Turning one on lets text reach customers and stays with
 * people, but for the away message, which has a tool that asks. */
export function automaticMessagesOff(env:Env):ToolDefinition{
 const answer=async(projectId:string,operation:string)=>({project_id:projectId,automatic_messages:await automaticMessages(env,projectId),operation})
 const execute=async(args:Record<string,unknown>,ctx:ToolContext,fence?:{sql:string;values:(string|number|null)[]})=>{
  const actor=await manager(env,ctx,args.project_id),authority=await writeAuthority(env,actor,ctx,name,'settings.manage',fence),{sql,params,operationId}=authority[nativeAgentAuthority]
  const off=turnedOff(env,{projectId:actor.projectId,actorId:actor.id,source:'rer'},named(args))
  try{
   await saveSettings(env,actor.projectId,off.patch,(_old,_value,guard)=>[agentOperation(env,authority,'settings',actor.projectId,guard,{turned_off:named(args).join(',')}),...off.statements(guard)],{sql:`EXISTS(${sql})`,params})
  }catch(error){
   if(error instanceof HTTPException)throw new ToolRefusal('revision_conflict',undefined,{reason:'The workspace settings or your access changed meanwhile. Read happytohelp.notices.read again.'})
   throw error
  }
  const uri=`happytohelp://projects/${actor.projectId}/operations/${operationId}`
  ctx.emit('settings.changed',uri,{operation:operationId,id:actor.projectId})
  return {result:await answer(actor.projectId,operationId),resources:[{uri,name:'Native operation'}]}
 }
 return {name,scope:name,title:'Turn automatic customer messages off',
  description:'Turns off for good the messages you name: the away message, the received and solved emails, the rating request in chat or the satisfaction survey, as their switches in Settings do. The AI mode stays as it is. automatic_messages in happytohelp.notices.read or happytohelp.ai_replies.read says which are on. A person turns one on again in Settings.',
  readOnly:false,classes:['standard'],clauses:['NOTIFY-001','ACCESS-001'],
  inputSchema:{type:'object',properties:{project_id:targetId,messages:{...turnOffInput,minItems:1}},required:['project_id','messages'],additionalProperties:false},
  outputSchema:{type:'object',properties:{project_id:targetId,automatic_messages:automaticMessagesSchema,operation:targetId},required:['project_id','automatic_messages','operation'],additionalProperties:false},
  async classify(args,ctx){await manager(env,ctx,args.project_id);return [{class:'standard',facts:{measure:1}}]},
  async summary(args,ctx){const actor=await manager(env,ctx,args.project_id);return {target:{id:actor.projectId,name:'Automatic messages to customers'},items:['Turn off for good: '+named(args).join(', ')]}},
  run:execute,
  async committedResult(args,ctx){
   const actor=await manager(env,ctx,args.project_id)
   return await committedReceipt(env,actor,ctx,name)?answer(actor.projectId,ctx.operationId):null
  },
  effectPolicy:{surfaces:[name],async prepare(args,ctx){
   await manager(env,ctx,args.project_id)
   return {surfaceId:name,surface:'business-tool',operation:'ordinary',complete:true,effects:[{kind:'internal',write:name}],evidence:{project:args.project_id,messages:named(args)}}
  },execute},
 }
}

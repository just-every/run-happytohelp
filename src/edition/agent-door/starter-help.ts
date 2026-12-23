import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {agentAuthority,agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type ToolContext,type ToolDefinition,type JsonSchema} from '../../vendor/agent-base/modules/agent-door/index'
import type {Permission} from '../../modules/access/catalogue'
import {writeArticle} from '../../modules/knowledge/article-write'
import {saveMacro} from '../../modules/macros/store'
import {actorFor} from './read'
import {targetId} from './input'
import {starterEdits} from './starter-edit'

/** Internal starter content a manager prepares for people to review. No tool
 * here publishes, sends or applies anything: publication stays with
 * articles.publish and a saved reply is only used from the native composer.
 * settings-update.ts builds its tool from the same shape. */
export interface StarterWrite {
 name:string
 title:string
 description:string
 kind:'article'|'saved_reply'|'settings'
 clauses:string[]
 input:Record<string,JsonSchema>
 required:string[]
 output:Record<string,JsonSchema>
 /** The native permission, the record's name and the lines a reviewer sees, under the sponsor's current access. */
 plan(env:Env,ctx:ToolContext,args:Record<string,unknown>):Promise<{permission:Permission;name:string;items:string[]}>
 /** What a tool whose words reach customers adds to a call as it first arrives, or why it refuses it. */
 amend?(env:Env,ctx:ToolContext,actor:Actor,args:Record<string,unknown>):Promise<Record<string,unknown>>
 write(env:Env,actor:Actor,args:Record<string,unknown>,authority:NativeAgentAuthority):Promise<{id:string;result:Record<string,unknown>}>
}

const codes:Record<number,string>={400:'invalid_arguments',403:'permission_denied',404:'not_found',409:'revision_conflict'}

export function starterTool(env:Env,spec:StarterWrite):ToolDefinition{
 const name='happytohelp.'+spec.name
 const access=async(args:Record<string,unknown>,ctx:ToolContext)=>{
  if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
  const plan=await spec.plan(env,ctx,args)
  return {...plan,actor:await actorFor(env,ctx,plan.permission)}
 }
 return {
  name,scope:name,title:spec.title,description:spec.description,readOnly:false,
  inputSchema:{type:'object',properties:spec.input,required:spec.required,additionalProperties:false},
  outputSchema:{type:'object',properties:{...spec.output,operation:targetId},required:[...Object.keys(spec.output),'operation'],additionalProperties:false},
  classes:['standard'],clauses:spec.clauses,
  ...(spec.amend?{amend:async(args:Record<string,unknown>,ctx:ToolContext)=>spec.amend!(env,ctx,(await access(args,ctx)).actor,args)}:{}),
  async classify(args,ctx){await access(args,ctx);return [{class:'standard',facts:{measure:1}}]},
  async summary(args,ctx){const plan=await access(args,ctx);return {target:{name:plan.name},items:[spec.title,...plan.items]}},
  async run(args,ctx){
   const {actor,permission}=await access(args,ctx),authority=await agentAuthority(env,actor,ctx,name,permission)
   let written:Awaited<ReturnType<StarterWrite['write']>>
   try{written=await spec.write(env,actor,args,authority)}catch(error){
    if(error instanceof HTTPException&&codes[error.status])throw new ToolRefusal(codes[error.status],undefined,error.status===400&&error.message?{reason:error.message}:undefined)
    throw error
   }
   const operation=authority[nativeAgentAuthority].operationId,project=`happytohelp://projects/${actor.projectId}`
   // Articles have a readable resource; a saved reply is read with saved_replies.read.
   const item=spec.kind==='article'?[{uri:`${project}/articles/${written.id}`,name:'Help article'}]:[]
   const operationUri=`${project}/operations/${operation}`
   ctx.emit(spec.kind+'.changed',item[0]?.uri??operationUri,{operation,id:written.id})
   return {result:{...written.result,operation},resources:[...item,{uri:operationUri,name:'Native operation'}]}
  },
 }
}

const articleDraft:StarterWrite={
 name:'articles.draft',title:'Draft a help article',
 description:'Create a new unpublished help-center article for people to review. It is always saved as a draft; publishing is separate.',
 kind:'article',clauses:['KNOWLEDGE-001','ACCESS-001'],
 input:{title:{type:'string',minLength:1,maxLength:500},content:{type:'string',minLength:1,maxLength:100000},summary:{type:'string',maxLength:1000},
  category_ids:{type:'array',items:targetId,maxItems:100}},
 required:['title','content'],
 output:{article:{type:'object',properties:{id:targetId,status:{const:'draft'}},required:['id','status'],additionalProperties:false}},
 // Native article writes, drafts included, need knowledge.publish (POST /api/knowledge/:projectId/articles).
 async plan(_env,_ctx,args){return {permission:'knowledge.publish',name:String(args.title),items:[String(args.summary??''),String(args.content)].filter(item=>item.trim())}},
 async write(env,actor,args,authority){
  const {sql,params}=authority[nativeAgentAuthority]
  const {id}=await writeArticle(env,actor.projectId,{title:args.title,content:args.content,summary:args.summary??'',
   ...(args.category_ids===undefined?{}:{categoryIds:args.category_ids}),status:'draft'},{sql,params},false,actor.id,
   id=>agentOperation(env,authority,'article',id,{sql:'changes()=1',params:[]}))
  return {id,result:{article:{id,status:'draft'}}}
 },
}

const savedReplyCreate:StarterWrite={
 name:'saved_replies.create',title:'Create a saved reply',
 description:'Create a native saved reply for people to review and use from the composer. It sends nothing and runs no ticket actions. Shared replies need owner or admin Settings authority; personal ones belong to the sponsor.',
 kind:'saved_reply',clauses:['MACRO-001','IDENTITY-001'],
 input:{title:{type:'string',minLength:1,maxLength:200},content:{type:'string',minLength:1,maxLength:50000},visibility:{enum:['shared','personal']}},
 required:['title','content'],
 output:{reply:{type:'object',properties:{id:targetId,version:{type:'integer'},visibility:{enum:['shared','personal']}},required:['id','version','visibility'],additionalProperties:false}},
 // The same permission the native saved-reply editor requires for each visibility.
 async plan(_env,_ctx,args){return {permission:args.visibility==='personal'?'conversations.reply':'settings.manage',name:String(args.title),
  items:[`Visible to: ${args.visibility==='personal'?'the sponsor only':'the workspace'}`,String(args.content)]}},
 async write(env,actor,args,authority){
  const reply=await saveMacro(env,actor,{title:args.title,content:args.content,scope:{visibility:args.visibility??'shared'}},authority)
  return {id:reply.id,result:{reply:{id:reply.id,version:reply.version,visibility:reply.scope.visibility}}}
 },
}

export const starterHelpTools=(env:Env):ToolDefinition[]=>[articleDraft,savedReplyCreate,...starterEdits].map(spec=>starterTool(env,spec))

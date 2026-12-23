import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type JsonSchema,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {replyMode,replyModeBecause,type AiReplyMode} from '../../modules/ai-support/reply-mode'
import {saveAiSettings} from '../../modules/management/reply-mode-change'
import {visitorAssistant} from '../../modules/management/live-availability'
import {modelReady} from '../../modules/management/provisioning/index'
import {actorFor} from './read'
import {targetId} from './input'
import {withSupportReadEffects} from './read-effects'
import {committedReceipt,writeAuthority} from './write-guard'
import type {AutomaticMessage} from '../../modules/management/automatic-messages/state'
import {automaticMessages,automaticMessagesSchema,turnOffInput} from './automatic-messages'

const clauses=['AI-001','ACCESS-001'],readName='happytohelp.ai_replies.read'
const means:Record<AiReplyMode,string>={
 auto:'AI may write to customers by itself, and nobody approves an answer first. It answers new chats, and any ticket an assistant is put on, by a teammate or a workflow.',
 draft:'AI writes drafts for the team only. No customer gets a message written by AI until a person sends it.',
 off:'AI writes nothing, no drafts either. Every customer waits for a person or an agent.',
}
const waits='A message a customer wrote before the latest change of mode is never answered by AI later. Someone must answer it.'
const notReady='No default assistant is ready now, so new chats wait for a person. That changes by itself once one is.'
export const aiRepliesSchema={type:'object',additionalProperties:false,required:['project_id','mode','since','revision','assistant_ready','meaning'],
 description:'Whether AI writes to customers by itself. The notice holds do not cover it.',
 properties:{project_id:targetId,mode:{enum:['auto','draft','off']},
  since:{type:['integer','null'],description:'When this mode was set, in Unix milliseconds. Null when nobody ever changed it: a workspace starts in auto.'},
  revision:{...targetId,description:'Pass it to happytohelp.ai_replies.auto, .draft or .off.'},
  because:{type:'string',description:'The mode in force and why, as the AI page says it. The Business can make it draft. Reads only.'},
  assistant_ready:{type:'boolean',description:'Whether the default assistant for new chats can work now. The mode still decides whether it may.'},
  meaning:{type:'array',items:{type:'string'}}}} satisfies JsonSchema

/** Settings → AI is the owner's and admins' page. Their agents get the same, never more. */
async function manager(env:Env,ctx:ToolContext,project?:unknown){
 if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
 const actor=await actorFor(env,ctx,'settings.manage')
 if(!['owner','admin'].includes(actor.role))throw new ToolRefusal('permission_denied',undefined,{reason:'Only the owner or an admin of the workspace changes AI replies.'})
 if(project!==undefined&&project!==actor.projectId)throw new ToolRefusal('not_found')
 return actor
}
const view=(projectId:string,settings:any,ready:boolean)=>{
 const mode=replyMode(settings),since:number|null=settings.ai_reply_mode_since??null
 return {project_id:projectId,mode,since,revision:`${mode}:${since??0}`,because:replyModeBecause(settings),assistant_ready:ready,meaning:[means[mode],...(mode==='auto'&&!ready?[notReady]:[]),waits]}
}
export async function readAiReplies(env:Env,projectId:string){
 const [row,assistant]=await Promise.all([env.DB.prepare('SELECT settings_json FROM project_settings WHERE project_id=?').bind(projectId).first<{settings_json:string}>(),visitorAssistant(env,projectId)])
 return view(projectId,JSON.parse(row?.settings_json||'{}'),!!assistant&&modelReady(env,assistant.model))
}

function readTool(env:Env):ToolDefinition{
 const prepared=new WeakMap<Record<string,unknown>,{person:string;record:unknown}>()
 const read=async(ctx:ToolContext)=>{
  if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
  const {projectId}=await actorFor(env,ctx),[ai_replies,automatic_messages]=await Promise.all([readAiReplies(env,projectId),automaticMessages(env,projectId)])
  return {ai_replies,automatic_messages}
 }
 return withSupportReadEffects(env,{name:readName,scope:readName,title:'Read whether AI answers customers by itself',
  description:'Says the mode in force (auto, draft or off), since when, why, and what it means for customers, and lists every message HappyToHelp can send a customer by itself, on or off. Read it before customer mail is pointed at HappyToHelp: a new workspace starts in auto, and the notice holds do not stop AI.',
  readOnly:true,classes:['standard'],clauses,inputSchema:{type:'object',properties:{},required:[],additionalProperties:false},
  outputSchema:{type:'object',properties:{ai_replies:aiRepliesSchema,automatic_messages:automaticMessagesSchema},required:['ai_replies','automatic_messages'],additionalProperties:false},
  async classify(args,ctx){prepared.set(args,{person:ctx.person.id,record:await read(ctx)});return [{class:'standard',facts:{measure:1}}]},
  async run(args,ctx){
   const saved=prepared.get(args),current=await read(ctx)
   if(!saved||saved.person!==ctx.person.id||JSON.stringify(saved.record)!==JSON.stringify(current))throw new ToolRefusal('native_evidence_changed')
   return {result:current}
  }},prepared)
}

const titles:Record<AiReplyMode,string>={auto:'Let AI answer customers by itself',draft:'Keep AI to drafts for the team',off:'Turn AI off'}
/** One tool and one grant per mode. Policy decides by class: draft and off make the business quieter and are internal
 * work. Auto lets text reach customers, so it asks what publishing asks. */
function modeTool(env:Env,mode:AiReplyMode):ToolDefinition{
 const name='happytohelp.ai_replies.'+mode,louder=mode==='auto'
 const effects=[means[mode],mode==='auto'?'Only messages written after this change are answered.':'AI work that this mode refuses stops now. Messages AI already sent stay sent.',waits]
 const chosen=(args:Record<string,unknown>)=>(args.turn_off??[]) as AutomaticMessage[]
 const current=async(args:Record<string,unknown>,ctx:ToolContext)=>{
  const actor=await manager(env,ctx,args.project_id),now=await readAiReplies(env,actor.projectId)
  if(now.revision!==args.revision)throw new ToolRefusal('revision_conflict',undefined,{reason:`AI replies changed since you read them. Read ${readName} again.`})
  if(now.mode===mode&&!chosen(args).length)throw new ToolRefusal('already_set',undefined,{reason:`AI replies are ${mode} already. Nothing was changed.`})
  return actor
 }
 const answer=async(projectId:string,receipt:{since:string},operation:string)=>{
  const [now,automatic_messages]=await Promise.all([readAiReplies(env,projectId),automaticMessages(env,projectId)]),since=receipt.since?Number(receipt.since):null
  return {project_id:projectId,mode,since,revision:`${mode}:${since??0}`,assistant_ready:now.assistant_ready,meaning:effects,automatic_messages,operation}
 }
 const execute=async(args:Record<string,unknown>,ctx:ToolContext,fence?:{sql:string;values:(string|number|null)[]})=>{
  const actor=await current(args,ctx),authority=await writeAuthority(env,actor,ctx,name,'settings.manage',fence),{sql,params,operationId}=authority[nativeAgentAuthority]
  let saved:any
  try{
   saved=await saveAiSettings(env,{projectId:actor.projectId,actorId:actor.id,source:'rer',speaksForBusiness:ctx.approvers.length>0,turnOff:chosen(args)},{ai_reply_mode:mode},{sql:`EXISTS(${sql})`,params,
    receipt:(value,guard)=>agentOperation(env,authority,'settings',actor.projectId,guard,{since:String(value.ai_reply_mode_since??''),mode})})
  }catch(error){
   if(error instanceof HTTPException&&error.status===403)throw new ToolRefusal('permission_denied',undefined,{reason:error.message+'.'})
   if(error instanceof HTTPException)throw new ToolRefusal('revision_conflict',undefined,{reason:`The workspace settings or your access changed meanwhile. Read ${readName} again.`})
   throw error
  }
  const uri=`happytohelp://projects/${actor.projectId}/operations/${operationId}`
  ctx.emit('settings.changed',uri,{operation:operationId,id:actor.projectId})
  return {result:await answer(actor.projectId,{since:String(saved.ai_reply_mode_since??'')},operationId),resources:[{uri,name:'Native operation'}]}
 }
 return {name,scope:name,title:titles[mode],
  description:`${effects.join(' ')} Use project_id and revision from ${readName}. The same change as Settings → AI, by the owner or an admin.${louder?'':' It stops AI only. The away message, the received and solved emails, the rating request and the survey go on unless turn_off names them; automatic_messages says what is on.'}`,
  readOnly:false,classes:[louder?'external':'standard'],clauses,
  inputSchema:{type:'object',properties:{project_id:targetId,revision:targetId,...(louder?{}:{turn_off:turnOffInput})},required:['project_id','revision'],additionalProperties:false},
  outputSchema:{...aiRepliesSchema,properties:{...aiRepliesSchema.properties,mode:{const:mode},automatic_messages:automaticMessagesSchema,operation:targetId},required:[...aiRepliesSchema.required,'operation']},
  async classify(args,ctx){await manager(env,ctx,args.project_id);return [louder?{class:'external',facts:{measure:1,counterparty:'public'}}:{class:'standard',facts:{measure:1}}]},
  async summary(args,ctx){const actor=await current(args,ctx);return {target:{id:actor.projectId,name:'AI replies to customers'},items:[titles[mode],...effects,...(chosen(args).length?['Turn off for good: '+chosen(args).join(', ')]:[])]}},
  run:execute,
  async committedResult(args,ctx){
   const actor=await manager(env,ctx,args.project_id),done=await committedReceipt<{since:string}>(env,actor,ctx,name)
   return done?answer(actor.projectId,done.receipt,ctx.operationId):null
  },
  effectPolicy:{surfaces:[name],async prepare(args,ctx){
   await manager(env,ctx,args.project_id)
   return {surfaceId:name,surface:'business-tool',operation:'ordinary',complete:true,effects:[louder?{kind:'delivery',customerRecipients:1,write:name}:{kind:'internal',write:name}],evidence:{project:args.project_id,revision:args.revision,mode,...(chosen(args).length?{turn_off:chosen(args)}:{})}}
  },execute},
 }
}

export const aiReplyTools=(env:Env)=>[readTool(env),modeTool(env,'auto'),modeTool(env,'draft'),modeTool(env,'off')]

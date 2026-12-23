import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {auditStatement} from '../../modules/audit/record'
import {moneyIn} from '../../modules/conversations/money/ticket'
import {saveSettings} from '../../modules/management/settings-save'
import {actorFor} from './read'
import {targetId} from './input'
import {committedReceipt,writeAuthority} from './write-guard'

const name='happytohelp.away_message.set'
const words={outside_hours:'Outside opening hours',nobody_online:'When nobody is online',closed:'While new conversations are off'}
type Words=keyof typeof words
const keys=Object.keys(words) as Words[]
const wording=(when:string)=>({type:'string' as const,maxLength:2000,description:when+'. An empty string gives the standard words back.'})
const view=(projectId:string,settings:any)=>({project_id:projectId,on:settings.away_reply_enabled!==false,
 outside_hours:String(settings.availability_schedule?.message??''),nobody_online:String(settings.presence_away_message??''),closed:String(settings.unavailable_message??'')})
const said=(args:Record<string,unknown>)=>keys.filter(key=>typeof args[key]==='string')
/** Off with no new words only makes the business quieter. Anything else reaches customers without a further look. */
const louder=(args:Record<string,unknown>)=>args.on!==false||said(args).length>0

async function manager(env:Env,ctx:ToolContext,project:unknown){
 if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
 const actor=await actorFor(env,ctx,'settings.manage')
 if(!['owner','admin'].includes(actor.role))throw new ToolRefusal('permission_denied',undefined,{reason:'Only the owner or an admin of the workspace changes the away message.'})
 if(project!==actor.projectId)throw new ToolRefusal('not_found')
 return actor
}
async function allowed(env:Env,ctx:ToolContext,args:Record<string,unknown>){
 const actor=await manager(env,ctx,args.project_id)
 for(const key of said(args)){
  const {reading}=await moneyIn(env,actor.projectId,null,String(args[key]))
  if(reading?.gives)throw new ToolRefusal('invalid_arguments',undefined,{reason:`${key}: words that give, refuse or change no money, and name no price that is not published. Nothing was saved, because ${reading.why}. A person can write this in Settings.`})
 }
 return actor
}

function awaySet(env:Env):ToolDefinition{
 const execute=async(args:Record<string,unknown>,ctx:ToolContext,fence?:{sql:string;values:(string|number|null)[]})=>{
  const actor=await allowed(env,ctx,args),authority=await writeAuthority(env,actor,ctx,name,'settings.manage',fence),{sql,params,operationId}=authority[nativeAgentAuthority]
  let saved:any
  try{
   saved=await saveSettings(env,actor.projectId,old=>({away_reply_enabled:args.on,
    ...(typeof args.outside_hours==='string'?{availability_schedule:{...old.availability_schedule,message:args.outside_hours.trim()}}:{}),
    ...(typeof args.nobody_online==='string'?{presence_away_message:args.nobody_online.trim()}:{}),
    ...(typeof args.closed==='string'?{unavailable_message:args.closed.trim()}:{})}),
   (_old,value,guard)=>[agentOperation(env,authority,'settings',actor.projectId,guard,{away:JSON.stringify(view(actor.projectId,value))}),
    auditStatement(env.DB,{projectId:actor.projectId,category:'data',action:'automatic_messages.changed',actor:{type:'user',id:actor.id},source:'rer',target:{type:'project',id:actor.projectId},detail:{message:'away_reply',on:args.on,words:said(args)}},Date.now(),guard)],
   {sql:`EXISTS(${sql})`,params})
  }catch(error){
   if(error instanceof HTTPException)throw new ToolRefusal('revision_conflict',undefined,{reason:'The workspace settings or your access changed meanwhile. Read happytohelp.settings.read again.'})
   throw error
  }
  const uri=`happytohelp://projects/${actor.projectId}/operations/${operationId}`
  ctx.emit('settings.changed',uri,{operation:operationId,id:actor.projectId})
  return {result:{...view(actor.projectId,saved),operation:operationId},resources:[{uri,name:'Native operation'}]}
 }
 return {name,scope:name,title:'Set the away message in chat',
  description:'Turns the message posted once in a chat that starts while the team is away on or off, and sets its words for each reason. It lasts until changed. happytohelp.settings.read shows what stands: away_reply_enabled false is off. Send only the words to change. Opening hours stay with people.',
  readOnly:false,classes:['standard','external'],clauses:['WIDGET-001','ACCESS-001'],
  inputSchema:{type:'object',properties:{project_id:targetId,on:{type:'boolean'},outside_hours:wording(words.outside_hours),nobody_online:wording(words.nobody_online),closed:wording(words.closed)},required:['project_id','on'],additionalProperties:false},
  outputSchema:{type:'object',properties:{project_id:targetId,on:{type:'boolean'},outside_hours:{type:'string'},nobody_online:{type:'string'},closed:{type:'string'},operation:targetId},required:['project_id','on',...keys,'operation'],additionalProperties:false},
  async classify(args,ctx){await manager(env,ctx,args.project_id);return [louder(args)?{class:'external',facts:{measure:1,counterparty:'public'}}:{class:'standard',facts:{measure:1}}]},
  async summary(args,ctx){
   const actor=await allowed(env,ctx,args)
   return {target:{id:actor.projectId,name:'Away message in chat'},items:[args.on?'Post an away message once in each chat that starts while the team is away, from now on':'Post no away message',...said(args).map(key=>`${words[key]}: ${String(args[key]).trim()||'(the standard words)'}`)]}
  },
  run:execute,
  async committedResult(args,ctx){
   const actor=await manager(env,ctx,args.project_id),done=await committedReceipt<{away:string}>(env,actor,ctx,name)
   return done?{...JSON.parse(done.receipt.away),operation:ctx.operationId}:null
  },
  effectPolicy:{surfaces:[name],async prepare(args,ctx){
   await manager(env,ctx,args.project_id)
   return {surfaceId:name,surface:'business-tool',operation:'ordinary',complete:true,effects:[louder(args)?{kind:'delivery',customerRecipients:1,write:name}:{kind:'internal',write:name}],
    evidence:{project:args.project_id,on:args.on,...Object.fromEntries(said(args).map(key=>[key,args[key]]))}}
  },execute},
 }
}
export const awayMessageTools=(env:Env)=>[awaySet(env)]

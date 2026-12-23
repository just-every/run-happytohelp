import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type ToolDefinition,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {inspectNotices,noticeLimits} from '../../modules/integrations/triggers/inspection'
import {changeNoticeControl,type NoticeFamily} from '../../modules/integrations/triggers/control'
import {actorFor} from './read'
import {aiRepliesSchema,readAiReplies} from './ai-replies'
import {automaticMessages,automaticMessagesSchema} from './automatic-messages'
import {targetId} from './input'

export const noticeClauses=['NOTIFY-001','ACCESS-001']
const flag={type:'boolean'}
export const noticeReport={
 type:'object',additionalProperties:false,
 required:['project_id','revision','held','through','owned','can_restore','mail','events','activity','workflow','survey','limits','ai_replies','automatic_messages','chat'],
 properties:{
  chat:{type:'object',additionalProperties:false,required:['covered','away_reply','chat_rating'],description:'The away message and the rating request in chat, under the same hold as events.',
   properties:{covered:{...flag,description:'False when the hold in force was placed before it could cover these two.'},...Object.fromEntries(['away_reply','chat_rating'].map(id=>[id,{type:'object',additionalProperties:false,required:['configured','effective'],properties:{configured:flag,effective:flag}}]))}},
  automatic_messages:automaticMessagesSchema,ai_replies:aiRepliesSchema,project_id:targetId,revision:targetId,held:flag,through:{type:['integer','null'],description:'Inclusive event cutoff in Unix milliseconds.'},
  owned:flag,can_restore:{...flag,description:'This caller holds the matching restore scope and hold. Policy must still allow execution.'},
  workflow:{type:'object'},survey:{type:'object'},mail:{type:'object'},activity:{type:'object'},limits:{type:'array',items:{type:'string'}},
  events:{type:'array',items:{type:'object',additionalProperties:false,required:['event','stored','effective','claims','summary'],
   properties:{event:{enum:['request_received','ticket_solved']},summary:{enum:['all_on','all_off','mixed']},
    stored:{type:'array',items:{type:'object'}},effective:{type:'array',items:{type:'object'}},claims:{type:'array',items:{type:'object'}}}}},
 },
}

async function manager(env:Env,ctx:ToolContext,project?:unknown){
 if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
 const actor=await actorFor(env,ctx,'settings.manage')
 if(project!==undefined&&project!==actor.projectId)throw new ToolRefusal('not_found')
 return actor
}

export async function readNotices(env:Env,ctx:ToolContext){
 const actor=await manager(env,ctx)
 const notices=await inspectNotices(env,actor,ctx.agent.id,ctx.consent)
 for(const family of ['automatic','workflow','survey'] as const){
  const state=family==='automatic'?notices:notices[family]
  state.can_restore=state.owned&&ctx.scopes.includes(toolName(family,'restore'))
 }
 const [ai_replies,automatic_messages]=await Promise.all([readAiReplies(env,actor.projectId),automaticMessages(env,actor.projectId)])
 return {notices:{...notices,ai_replies,automatic_messages}}
}

const toolName=(family:NoticeFamily,action:string)=>'happytohelp.notices.'+(family==='automatic'?'':family+'.')+action
const labels={automatic:'request_received, ticket_solved, the away message and the rating request in chat',workflow:'explicit workflow customer notices',survey:'email survey invitations'}
export function noticeWrite(env:Env,action:'hold'|'restore',family:NoticeFamily='automatic'):ToolDefinition{
 const name=toolName(family,action),held=action==='hold',label=labels[family]
 const title=(held?'Hold ':'Restore future ')+label
 const description=(held?`Hold ${label} across current and new settings.`:
  `Release only this sponsor and agent’s exact hold on ${label}. Future eligible events may reach customers again.`)+
  ` Use project_id and ${family==='automatic'?'revision':family+'.revision'} from notices.read. No template edits, immediate mail, replay or routing changes. Already claimed work can finish.`
 const execute=async(args:Record<string,unknown>,ctx:ToolContext,fence?:{sql:string;values:(string|number|null)[]})=>{
  const actor=await manager(env,ctx,args.project_id)
  const authority=await agentAuthority(env,actor,ctx,name,'settings.manage')
  const guard=authority[nativeAgentAuthority]
  // The admission's stable identity lets the door recover a lost response
  // from the native receipt even after another transition.
  guard.operationId=ctx.operationId
  guard.sql+=' AND EXISTS(SELECT 1 FROM h2h_business_project WHERE singleton=1 AND project_id=?)'
  guard.params.push(actor.projectId)
  if(ctx.decidedPolicy){
   const revision=ctx.decidedPolicy.source==='business'?"json_extract(envelope,'$.revision')":'local_revision'
   guard.sql+=` AND EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND ${revision}=?)`
   guard.params.push(ctx.decidedPolicy.revision)
  }
  if(fence){guard.sql+=' AND ('+fence.sql+')';guard.params.push(...fence.values)}
  try{
   const state=await changeNoticeControl(env,actor,action,String(args.revision),guard,authority,family)
   const operation=guard.operationId,uri=`happytohelp://projects/${actor.projectId}/operations/${operation}`
   ctx.emit('settings.changed',uri,{operation,id:actor.projectId})
   return {result:{...state,operation},resources:[{uri,name:'Native operation'}]}
  }catch(error){
   if(error instanceof HTTPException)throw new ToolRefusal(error.status===403?'permission_denied':'revision_conflict')
   throw error
  }
 }
 return {name,scope:name,title,description,readOnly:false,classes:['standard'],clauses:noticeClauses,
  inputSchema:{type:'object',properties:{project_id:targetId,revision:targetId},required:['project_id','revision'],additionalProperties:false},
  outputSchema:{type:'object',properties:{project_id:targetId,revision:targetId,held:{const:held},operation:targetId},required:['project_id','revision','held','operation'],additionalProperties:false},
  async classify(args,ctx){await manager(env,ctx,args.project_id);return [{class:'standard',facts:{measure:1}}]},
  async summary(args,ctx){
   const actor=await manager(env,ctx,args.project_id)
   return {target:{id:actor.projectId,name:label},items:[description,...noticeLimits.slice(3)]}
  },
  run:execute,
  async committedResult(args,ctx){
   const actor=await manager(env,ctx,args.project_id)
   const row=await env.DB.prepare(`SELECT json_extract(result_json,'$.revision') revision FROM h2h_agent_operations
    WHERE id=? AND project_id=? AND tool=? AND agent_id=? AND sponsor_id=?`)
    .bind(ctx.operationId,actor.projectId,name,ctx.agent.id,actor.id).first<{revision:string}>()
   return row?{project_id:actor.projectId,revision:row.revision,held,operation:ctx.operationId}:null
  },
  effectPolicy:{surfaces:[name],async prepare(args,ctx){
   await manager(env,ctx,args.project_id)
   return {surfaceId:name,surface:'business-tool',operation:'ordinary',complete:true,effects:[{kind:'internal',write:name}],
    evidence:{project:args.project_id,revision:args.revision,held}}
  },execute},
 }
}

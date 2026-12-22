import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {agentAuthority,agentOperation,nativeAgentAuthority} from '../../platform/agent-authority'
import {contactWritable} from '../../platform/contact-state'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {changeDoNotWrite,doNotWriteView,readDoNotWrite} from '../../modules/customers/do-not-write'
import {heldBack,stillSent} from '../../modules/customers/do-not-write-words'
import {otherTools} from '../../modules/customers/opt-outs/other-tools'
import {actorFor} from './read'
import {targetId} from './input'
import {invalidArgument} from './refusals'

const name='happytohelp.people.do_not_write'
/** Shown to the owner and returned to the agent when a direct reply goes to a marked person. */
export const markedNote='This person asked not to be written to. A direct reply still reaches them. Send one only to answer something they wrote.'
const effect=(marked:boolean)=>marked?`${heldBack} ${stillSent}`:'No mark is set. Automatic mail and first messages can reach this person.'
export const doNotWriteSchema={type:['object','null'],description:`Set when this person asked not to be written to: when it was marked, and the message that says so or, when they told another tool, source. ${heldBack} ${stillSent} Null otherwise: nobody set the mark, also when a message reads like such a wish.`,
 properties:{message_id:targetId,conversation_id:targetId,at:{type:'integer',description:'Unix milliseconds.'},
  source:{type:'object',description:'The tool they told, its own reference and the day they asked.',properties:{tool:{type:'string'},reference:{type:'string'},asked_at:{type:'string',format:'date-time'}},required:['tool','reference','asked_at'],additionalProperties:false}},required:['at'],additionalProperties:false}
/** After a take-back: who still knows the wish. */
const elsewhere=async(env:Env,projectId:string,contactId:string,marked:boolean)=>{
 const tools=marked?[]:await otherTools(env,projectId,contactId)
 return tools.length?{still_known_to:tools}:{}
}

async function subject(env:Env,ctx:ToolContext,args:Record<string,unknown>){
 if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
 if((args.do_not_write===true)!==(args.message_id!==undefined))throw new ToolRefusal('invalid_arguments',undefined,{reason:'Give message_id to set the mark, and leave it out to take the mark back'})
 const actor=await actorFor(env,ctx,'contacts.manage')
 const contact=await env.DB.prepare(`SELECT id,name FROM contacts WHERE project_id=? AND id=? AND ${contactWritable}`).bind(actor.projectId,args.id).first<{id:string;name:string|null}>()
 if(!contact)throw new ToolRefusal('not_found')
 return {actor,contact}
}

export function doNotWriteTool(env:Env):ToolDefinition{
 const execute=async(args:Record<string,unknown>,ctx:ToolContext,fence?:{sql:string;values:(string|number|null)[]})=>{
  const {actor,contact}=await subject(env,ctx,args)
  const authority=await agentAuthority(env,actor,ctx,name,'contacts.manage'),guard=authority[nativeAgentAuthority]
  // The admission's stable identity lets the door recover a lost response from the native receipt.
  guard.operationId=ctx.operationId
  if(fence){guard.sql+=' AND ('+fence.sql+')';guard.params.push(...fence.values)}
  try{
   const mark=await changeDoNotWrite(env,actor,{contactId:contact.id,messageId:args.do_not_write?String(args.message_id):null,
    by:{type:'agent',id:actor.id},source:'api',guard,after:changed=>[agentOperation(env,authority,'contact',contact.id,changed)]})
   const operation=guard.operationId,uri=`happytohelp://projects/${actor.projectId}/operations/${operation}`
   ctx.emit('contact.changed',uri,{operation,id:contact.id})
   return {result:{id:contact.id,do_not_write:doNotWriteView(mark),effect:effect(!!mark),...await elsewhere(env,actor.projectId,contact.id,!!mark),operation},resources:[{uri,name:'Native operation'}]}
  }catch(error){
   if(!(error instanceof HTTPException))throw error
   if(error.status===400)throw invalidArgument('message_id',error.message)
   throw new ToolRefusal(error.status===404?'not_found':'revision_conflict')
  }
 }
 return {name,scope:name,title:'Mark a person who asked not to be written to, or take the mark back',
  description:`Set do_not_write true with message_id, the message in which this person asks not to be written to. Read that message and decide. Never set it from a word match or a guess. It covers every ticket and every contact with their address. ${heldBack} ${stillSent} Reply only to answer something they wrote. Set do_not_write false to take the mark back here; other tools keep what they know. A wish told to another tool comes in with happytohelp.opt_outs.bring instead. id is the contact id from happytohelp.people.read or a ticket's requester_id.`,
  readOnly:false,classes:['standard'],clauses:['IDENTITY-001','NOTIFY-001'],
  inputSchema:{type:'object',properties:{id:targetId,do_not_write:{type:'boolean'},message_id:{...targetId,description:'A message this person wrote. Required to set the mark.'}},required:['id','do_not_write'],additionalProperties:false},
  outputSchema:{type:'object',properties:{id:targetId,do_not_write:doNotWriteSchema as any,effect:{type:'string',description:'What is held back and what is still sent.'},still_known_to:{type:'array',items:{type:'string'},description:'Other tools this person told the same. Taking the mark back here changed nothing there.'},operation:targetId},required:['id','do_not_write','effect','operation'],additionalProperties:false},
  async classify(args,ctx){await subject(env,ctx,args);return [{class:'standard',facts:{measure:1}}]},
  async summary(args,ctx){
   const {actor,contact}=await subject(env,ctx,args),tools=args.do_not_write?[]:await otherTools(env,actor.projectId,contact.id)
   return {target:{id:contact.id,name:contact.name?.trim()||'Customer'},items:args.do_not_write
    ?['Mark this person as not to be written to',heldBack,stillSent,`The message it rests on: ${args.message_id}`]
    :['Take back the mark. Automatic mail and first messages can reach this person again',...(tools.length?[`They also asked this in: ${tools.join(', ')}. Nothing changes there`]:[])]}
  },
  run:execute,
  async committedResult(args,ctx){
   const {actor,contact}=await subject(env,ctx,args)
   const done=await env.DB.prepare('SELECT 1 FROM h2h_agent_operations WHERE id=? AND project_id=? AND tool=? AND agent_id=? AND sponsor_id=? AND target_id=?')
    .bind(ctx.operationId,actor.projectId,name,ctx.agent.id,actor.id,contact.id).first()
   if(!done)return null
   const mark=await readDoNotWrite(env,actor.projectId,contact.id)
   return {id:contact.id,do_not_write:doNotWriteView(mark),effect:effect(!!mark),...await elsewhere(env,actor.projectId,contact.id,!!mark),operation:ctx.operationId}
  },
  effectPolicy:{surfaces:[name],async prepare(args,ctx){
   const {actor,contact}=await subject(env,ctx,args)
   return {surfaceId:name,surface:'business-tool',operation:'ordinary',complete:true,effects:[{kind:'internal',write:name}],
    evidence:{project:actor.projectId,contact:contact.id,message:args.message_id??null,doNotWrite:args.do_not_write}}
  },execute},
 }
}

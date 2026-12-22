import {HTTPException} from 'hono/http-exception'
import {hashToken} from '../../platform/auth'
import type {Env} from '../../platform/env'
import {agentAuthority,agentOperation,nativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type JsonSchema,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {canonical} from '../../vendor/agent-base/modules/agent-door/policy/document'
import {stillSent} from '../../modules/customers/do-not-write-words'
import {bringOptOuts,erasedWishes,outcomes,type Brought,type Wish} from '../../modules/customers/opt-outs/bring'
import {changesHead,changesPage,optOutChanges,type Head} from '../../modules/customers/opt-outs/changes'
import {scopes,scopeWords,type Scope} from '../../modules/customers/opt-outs/model'
import {actorFor} from './read'
import {withSupportReadEffects} from './read-effects'
import {targetId} from './input'
import {invalidArgument} from './refusals'

/** One wish not to be written to, told between this desk and any other tool (docs/AGENT-DOOR.md). */
const scope:JsonSchema={enum:[...scopes],description:'everything: never write to me again. newsletter: no newsletters or promotion, which is narrower.'}
const instant={type:'string',format:'date-time'}
const words:JsonSchema={type:'object',description:'What each kind of wish in this answer holds back here.',properties:Object.fromEntries(scopes.map(name=>[name,{type:'string'}])),additionalProperties:false}
const wordsFor=(list:readonly {scope:Scope}[])=>Object.fromEntries(scopes.filter(name=>list.some(item=>item.scope===name)).map(name=>[name,scopeWords[name]]))
const clauses=['IDENTITY-001','NOTIFY-001']
const staff=(env:Env,ctx:ToolContext,permission?:'contacts.manage')=>{
 if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
 return actorFor(env,ctx,permission)
}

function changesTool(env:Env):ToolDefinition{
 const heads=new WeakMap<object,Head>(),prepared=new WeakMap<Record<string,unknown>,{person:string;record:unknown}>()
 const read=async(args:Record<string,unknown>,ctx:ToolContext)=>{
  const {projectId}=await staff(env,ctx),head=heads.get(args)??await changesHead(env,projectId)
  heads.set(args,head)
  const page=await optOutChanges(env,projectId,args.cursor as string|undefined,head)
  if(!page)throw new ToolRefusal('queue_restart_required','Start again without a cursor. Every change keeps its id, so one you already carried is recognised.')
  return {...page,holds_back:wordsFor(page.changes)}
 }
 return withSupportReadEffects(env,{
  name:'happytohelp.opt_outs.changes',scope:'happytohelp.people.read',title:'Read who asked not to be written to since last time',readOnly:true,untrusted:true,classes:['standard'],clauses,
  description:'Every mark set or taken back since your cursor, oldest first, so that you can make the same true in the company’s other tools. Leave cursor out the first time and keep the one in the answer for the next time, also when changes is empty. While more is true, read on. Each change has one id for good. Carry source and asked_at on unchanged, skip a change whose source.tool is the tool you carry it to, and give newsletter wishes only to tools that send newsletters or promotion. It lists marks only. A wish a customer wrote on a ticket that nobody marked is not here.',
  inputSchema:{type:'object',properties:{cursor:{type:'string',minLength:1,maxLength:250,description:'The cursor of your last answer. On queue_restart_required leave it out and start again.'}},required:[],additionalProperties:false},
  outputSchema:{type:'object',properties:{
   changes:{type:'array',maxItems:changesPage,items:{type:'object',properties:{
    id:{...targetId,description:'Stays the same on every read.'},change:{enum:['set','taken_back']},scope,
    address:{type:['string','null'],description:'Null when the person was erased here or never gave one.'},
    address_proven:{type:'boolean',description:'false: nothing here proves that this person owns the address. Somebody else may have typed or forged it. Say so when you carry it on.'},
    other_address:{type:'string',description:'A second address chosen for this person’s mail. The mark covers it too.'},
    asked_at:{anyOf:[instant,{type:'null'}],description:'When the person said it.'},changed_at:{...instant,description:'When it was set or taken back here.'},
    source:{type:'object',properties:{tool:{type:'string'},reference:{type:['string','null']}},required:['tool','reference'],additionalProperties:false,description:'Where the wish was first told and that tool’s own reference. A take-back names the mark it took away. Null when that is no longer kept.'},
    in_force:{type:'boolean',description:'Whether this wish stands here now. A later change can have ended or renewed it.'},
    contact_id:{type:['string','null']},conversation_id:targetId,message_id:targetId,
   },required:['id','change','scope','address','address_proven','asked_at','changed_at','source','in_force','contact_id'],additionalProperties:false}},
   more:{type:'boolean'},cursor:{type:'string'},holds_back:words,
  },required:['changes','more','cursor','holds_back'],additionalProperties:false},
  async classify(args,ctx){prepared.set(args,{person:ctx.person.id,record:await read(args,ctx)});return [{class:'standard',facts:{measure:1}}]},
  async run(args,ctx){return {result:await read(args,ctx)}},
 },prepared)
}

export const bringName='happytohelp.opt_outs.bring'
/** The most wishes in one call: one approval a person can still read. */
const maxWishes=100
type Fence={sql:string;values:(string|number|null)[]}

function bringTool(env:Env):ToolDefinition{
 const list=(args:Record<string,unknown>)=>args.wishes as Wish[]
 const answer=(wishes:readonly Wish[],results:Brought[],operation:string)=>{
  const kept=results.flatMap(({index,outcome})=>['held','already_held','noted'].includes(outcome)?wishes[index]:[])
  return {wishes:results,meaning:Object.fromEntries(results.map(({outcome})=>[outcome,outcomes[outcome]])),holds_back:wordsFor(kept),
   ...(kept.some(wish=>wish.scope==='everything')?{still_sent:stillSent}:{}),operation}
 }
 const execute=async(args:Record<string,unknown>,ctx:ToolContext,fence?:Fence)=>{
  const actor=await staff(env,ctx,'contacts.manage'),wishes=list(args)
  const authority=await agentAuthority(env,actor,ctx,bringName,'contacts.manage'),guard=authority[nativeAgentAuthority]
  // The admission's stable identity lets the door recover a lost response from the native receipt.
  guard.operationId=ctx.operationId
  if(fence){guard.sql+=' AND ('+fence.sql+')';guard.params.push(...fence.values)}
  let results:Brought[]
  try{
   // The receipt keeps the answer and no address, so erasing one person leaves it as it is.
   results=await bringOptOuts(env,actor,wishes,{type:'agent',id:actor.id},guard,answers=>agentOperation(env,authority,'opt_outs',actor.projectId,{sql:'1',params:[]},{answers:JSON.stringify(answers)}))
  }catch(error){if(error instanceof HTTPException)throw new ToolRefusal('revision_conflict');throw error}
  const uri=`happytohelp://projects/${actor.projectId}/operations/${ctx.operationId}`
  ctx.emit('contact.changed',uri,{operation:ctx.operationId})
  return {result:answer(wishes,results,ctx.operationId),resources:[{uri,name:'Native operation'}]}
 }
 return {
  name:bringName,scope:bringName,title:'Bring in wishes not to be written to from another tool',readOnly:false,classes:['standard'],clauses,
  description:`Tell this desk what people told another tool of the company, up to ${maxWishes} at a time: each with its address, how wide it is, the day they asked, that tool and its own reference. Use everything only for a person who asked never to be written to. An unsubscribe from a newsletter is newsletter, and so is one whose width you do not know. Bringing the same list again changes nothing. A person nobody here knows yet is kept as a contact with only the address, so that a first message to them is held; for a newsletter wish that is not done. ${scopeWords.everything} ${stillSent} A mark taken back here stays taken back when the same wish is brought again, and the other tool still knows its own.`,
  inputSchema:{type:'object',properties:{wishes:{type:'array',minItems:1,maxItems:maxWishes,items:{type:'object',properties:{
   address:{type:'string',minLength:3,maxLength:320},scope,asked_at:{type:'string',minLength:1,maxLength:40,description:'When the person asked, as that tool recorded it: an ISO 8601 day, or a time with its zone.'},
   source:{type:'object',properties:{tool:{type:'string',pattern:'^[a-z0-9][a-z0-9._-]{0,39}$',description:'The tool they told, in lower case, such as mango. Always write it the same way.'},
    reference:{type:'string',minLength:1,maxLength:200,pattern:'^[^@\\s]+$',description:'That tool’s own id for this wish. Never an address.'}},required:['tool','reference'],additionalProperties:false},
   change:{enum:['set','taken_back'],description:'Leave it out, or pass it on from the other tool. taken_back changes nothing here.'},
  },required:['address','scope','asked_at','source'],additionalProperties:false}}},required:['wishes'],additionalProperties:false},
  outputSchema:{type:'object',properties:{
   wishes:{type:'array',description:'One answer for each wish, in your order.',items:{type:'object',properties:{index:{type:'integer'},outcome:{enum:Object.keys(outcomes)},id:{...targetId,description:'The contact here.'}},required:['index','outcome'],additionalProperties:false}},
   meaning:{type:'object',description:'Each outcome in this answer, in words.',additionalProperties:{type:'string'}},holds_back:words,still_sent:{type:'string'},operation:targetId,
  },required:['wishes','meaning','holds_back','operation'],additionalProperties:false},
  async classify(args,ctx){
   const {projectId}=await staff(env,ctx,'contacts.manage'),erased=await erasedWishes(env,projectId,list(args))
   // Refused before anything is stored: a call that waits for approval would keep the address.
   if(erased.length)throw invalidArgument('wishes',`Nothing was changed. These places in wishes, counted from 0, name people who were erased here, so their address is not stored again: ${erased.join(', ')}. Bring the others without them`)
   return [{class:'standard',facts:{measure:list(args).length}}]
  },
  async summary(args,ctx){
   await staff(env,ctx,'contacts.manage')
   const wishes=list(args),count=(name:Scope)=>wishes.filter(wish=>wish.scope===name).length
   return {items:[...(count('everything')?[`${count('everything')} asked never to be written to. ${scopeWords.everything} ${stillSent}`]:[]),
    ...(count('newsletter')?[`${count('newsletter')} asked for no newsletter. ${scopeWords.newsletter}`]:[]),
    ...wishes.map(({address,scope,asked_at,source})=>`${address.trim().toLowerCase()}: ${scope==='everything'?'never write':'no newsletter'}, asked ${asked_at.slice(0,10)} in ${source.tool}`)]}
  },
  run:execute,
  async committedResult(args,ctx){
   const actor=await staff(env,ctx,'contacts.manage')
   const done=await env.DB.prepare(`SELECT json_extract(result_json,'$.answers') answers FROM h2h_agent_operations WHERE id=? AND project_id=? AND tool=? AND agent_id=? AND sponsor_id=?`)
    .bind(ctx.operationId,actor.projectId,bringName,ctx.agent.id,actor.id).first<{answers:string}>()
   return done?answer(list(args),JSON.parse(done.answers),ctx.operationId!):null
  },
  effectPolicy:{surfaces:[bringName],async prepare(args,ctx){
   const actor=await staff(env,ctx,'contacts.manage')
   return {surfaceId:bringName,surface:'business-tool',operation:'ordinary',complete:true,effects:[{kind:'internal',write:bringName}],
    evidence:{project:actor.projectId,wishes:await hashToken(canonical(list(args)))}}
  },execute},
 }
}

export const optOutTools=(env:Env)=>[changesTool(env),bringTool(env)]

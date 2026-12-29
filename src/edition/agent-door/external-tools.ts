import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type ToolContext,type ToolDefinition,type JsonSchema} from '../../vendor/agent-base/modules/agent-door/index'
import {actorFor,protectedText} from './read'
import {sendAuthority} from './send-authority'
import {isOwnKeyAgent} from '../../vendor/agent-base/modules/agent-door/own-keys'
import {replyAction} from './reply'
import type {TicketState} from './owner-answers'
import {startAction} from './start'
import {publicationAction} from './publication'
import {publicationPolicy} from './publication-policy'
import type {Permission} from '../../modules/access/catalogue'
import {targetId} from './input'
import type {RunRecord} from './run-record'
import {customerEffects,type CustomerDelivery} from './external-effects'
import {customerSurface} from './effect-authority'
import {answerKind,externalKind} from './customer-kinds'
import {nameKind} from './answer-kind-names'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {decideMoney} from './money-hold'
import {fileRule} from './file-policy'
import {fileIdsOf,restoreFileHold} from './files-with-mail'
import {noteOnly} from './address-yes'
import {toolWithTimes} from './times'
export interface ExternalAction<State> {
 name:string
 title:string
 description:string
 kind:'conversation'|'article'
 permission:Permission
 clauses:string[]
 input:Record<string,JsonSchema>
 required:string[]
 output:Record<string,JsonSchema>
 /** Results of which a call returns one. The others are always there. */
 oneOf?:string[]
 /** The existing record a call names, null when it names none. `args.id` unless given. */
 subject?(args:Record<string,unknown>):string|null
 /** The records a call changed. Its subject unless given. */
 changed?(result:Record<string,unknown>):string[]
 /** A first-ask kind the owner's yes never stands for, when every call needs its own yes. */
 once?:string
 target(actor:Actor,id:string):Promise<unknown>
 /** Every word a message would bring to a customer, for the tool's own decision about money. Null when the call can send nothing. */
 words?(actor:Actor,args:Record<string,unknown>):Promise<string|null>
 /** What an action that is no message adds to a call as it first arrives, its own decision about money among it. It is saved with the
  * call; a caller can send none of it. */
 amend?(actor:Actor,args:Record<string,unknown>,ctx:ToolContext):Promise<Record<string,unknown>>
 prepare(actor:Actor,args:Record<string,unknown>,ctx:ToolContext,waits?:boolean):Promise<{
  state:State
  counterparty:'known'|'new'|'public'
  measure:number
  summary:{target?:{id:string;name:string};items:string[];recipients?:string[]}
  content:readonly string[]
  hasAttachments?:boolean
  /** The one address a mail goes to, or null when anybody else reads it too (address-yes.ts). */
  only?:string|null
 }>
 /** The /2 plan evidence of who receives what, from the same prepared snapshot the owner reviews. */
 delivery(actor:Actor,state:State):CustomerDelivery
 execute(actor:Actor,args:Record<string,unknown>,authority:NativeAgentAuthority,state:State):Promise<Record<string,unknown>>
 /** What the native records say of a run that never reported back. */
 recorded:RunRecord
}

/** What an agent does with a call that waits for the owner, also once he allows the kind. */
const waiting=' A call that waits for the owner keeps waiting for its own answer, also after the owner says yes to another. Repeat it with the same idempotency key to see the answer, and do not send it again under a new key. If the waiting answer names a standing_approval, the owner now allows this kind: leave the request for the owner, or, when it cannot wait, read the record again and call once with a new key. The waiting one can then no longer be carried out.'

function tool<State>(env:Env,action:ExternalAction<State>):ToolDefinition{
 const name='happytohelp.'+action.name
 const access=(ctx:ToolContext)=>{
  if(!ctx.consent&&!isOwnKeyAgent(ctx.agent.id)||ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
  return actorFor(env,ctx,action.permission)
 }
 const subject=action.subject??(args=>String(args.id))
 const prepared=new WeakMap<Record<string,unknown>,Awaited<ReturnType<typeof action.prepare>>>()
 const definition:ToolDefinition={
  name,scope:name,title:action.title,description:action.description+(action.once||action.kind==='article'?'':waiting),readOnly:false,
  inputSchema:{type:'object',properties:action.input,required:action.required,additionalProperties:false},
  outputSchema:{type:'object',properties:{...action.output,operation:targetId},required:[...Object.keys(action.output).filter(name=>!action.oneOf?.includes(name)),'operation'],additionalProperties:false},
  classes:['external','sensitive'],clauses:action.clauses,
  async target(args,ctx){
   const actor=await access(ctx),id=subject(args)
   if(id===null)return null
   await action.target(actor,id)
   return {kind:action.kind,id}
  },
  async amend(args,ctx){
   const actor=await access(ctx)
   if(action.amend)return action.amend(actor,args,ctx)
   return nameKind(name,await decideMoney(env,name,args,ctx,actor.projectId,await action.words?.(actor,args)??null),actor.projectId)
  },
  async classify(args,ctx,completed){
   const actor=await access(ctx),id=subject(args)
   if(completed){
    if(id!==null)await action.target(actor,id)
    await restoreFileHold(env,name,args,ctx)
    return [...completed]
   }
   const snapshot=await action.prepare(actor,args,ctx)
   prepared.set(args,snapshot)
   noteOnly(args,snapshot.only??null)
   const sensitive=snapshot.hasAttachments||snapshot.content.some(protectedText)
    ? [{class:'sensitive' as const,facts:{measure:1,kind:'protected-content'}}]
    : []
   return [{class:'external',facts:{counterparty:snapshot.counterparty,measure:snapshot.measure}},
    ...sensitive]
  },
  summary(args){
   const snapshot=prepared.get(args)
   if(!snapshot)throw new ToolRefusal('native_evidence_changed')
   return snapshot.summary
  },
  run:(args,ctx)=>run(args,ctx),
  async reconcile(args,ctx,since){
   const project=await env.DB.prepare('SELECT project_id FROM h2h_business_project WHERE singleton=1').first<string>('project_id')
   const found=project?await action.recorded(env,project,ctx.operationId,args,since):null
   return found&&found!=='nothing'?done(args,ctx,project!,found.result,found.operation):found
  },
  // The publication policy narrows this first ask for new, ordinary articles.
  standing:name===REPLY_TOOL?answerKind(name,customerSurface(name)!):externalKind(action.once??customerSurface(name)!),
  effectPolicy:customerEffects(env,name,name,access,(actor,args)=>{
   const snapshot=prepared.get(args)
   return snapshot&&action.delivery(actor,snapshot.state)
  },run,subject),
 }
 return definition
 function done(args:Record<string,unknown>,ctx:ToolContext,projectId:string,result:Record<string,unknown>,operation:string){
  const resources=(action.changed?.(result)??[subject(args)]).map(id=>({uri:`happytohelp://projects/${projectId}/${action.kind}s/${id}`,name:action.kind==='conversation'?'Support ticket':'Help article'}))
  for(const {uri} of resources)ctx.emit(action.kind+'.changed',uri,{operation})
  return {result:{...result,operation},resources:[...resources,{uri:`happytohelp://projects/${projectId}/operations/${operation}`,name:'Native operation'}]}
 }
 async function run(args:Record<string,unknown>,ctx:ToolContext,bind?:(authority:NativeAgentAuthority)=>void){
  const actor=await access(ctx),snapshot=prepared.get(args)
  if(!snapshot)throw new ToolRefusal('native_evidence_changed')
  const authority=await sendAuthority(env,actor,ctx,name,action.permission)
  // A take-back between classification and admission still counts. From here the native write pins the settings snapshot.
  if(fileIdsOf(args).length){
   const rule=await fileRule(env)
   if(rule?.choice!=='policy'&&!ctx.approvers.some(person=>person.id===rule?.owner_user_id))throw new ToolRefusal('approval_required')
  }
  bind?.(authority)
  let result:Record<string,unknown>
  try{result=await action.execute(actor,args,authority,snapshot.state)}catch(error){
   const codes:Record<number,string>={400:'invalid_arguments',403:'permission_denied',404:'not_found',409:'revision_conflict'}
   if(error instanceof HTTPException&&codes[error.status])throw new ToolRefusal(codes[error.status],undefined,error.status===400&&error.message?{reason:error.message}:undefined)
   // A reviewed predicate (his standing row, the effect fence, the live grant) failed in the commit, so nothing was written.
   if(String(error).includes('IMPORT_ATOMIC_GUARD'))throw new ToolRefusal('effect_evidence_unavailable')
   throw error
  }
  return done(args,ctx,actor.projectId,result,authority[nativeAgentAuthority].operationId)
 }
}

export function externalTools(env:Env){return [tool(env,replyAction(env)),tool(env,startAction(env)),publicationPolicy(env,tool(env,publicationAction(env)))]}
/** The reply tool while the owner's yes to a marked reply is carried out, on the ticket as he was shown it. */
export const replyToShown=(env:Env,shown:TicketState)=>toolWithTimes(tool(env,replyAction(env,shown)))
/** The others a held call can be for: a message to somebody new and an article. */
export const heldTool=(env:Env,name:string)=>externalTools(env).map(toolWithTimes).find(item=>item.name===name)??null

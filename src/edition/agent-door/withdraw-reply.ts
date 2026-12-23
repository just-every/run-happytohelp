import type {Env} from '../../platform/env'
import {agentAuthority,agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import type {ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {REPLAY_WINDOW_MS} from '../../vendor/agent-base/modules/agent-door/erasure'
import {retire} from '../../vendor/agent-base/modules/agent-door/retired-refs'
import type {CallResult} from '../../vendor/agent-base/modules/agent-door/types'
import {actorFor} from './read'
import {conversationId,targetId} from './input'
import {unknownConversation} from './conversation-id'

export const WITHDRAW_TOOL='happytohelp.conversations.withdraw'
/** The recorded end of a request that the agent took back. */
export const WITHDRAWN='withdrawn_by_agent'
export const withdrawnNext='You withdrew it before he answered. Nothing was sent. If it still matters, read the ticket as it is now and ask again with a reply that fits it and a new idempotency_key.'

/** Closes a request that waits for the owner. The shared agent door has no such step, so it is closed here as one that ended without
 * an answer, which every reader of it knows, with this result. False when it no longer waits. */
export async function takeBack(env:Env,authority:NativeAgentAuthority,approvalId:string,saved:SavedApproval,target:{type:string;id:string}){
 const guard=authority[nativeAgentAuthority],{ctx}=guard
 const result:CallResult={...saved.result,outcome:'refused',code:WITHDRAWN,fields:{operation:guard.operationId,next:withdrawnNext}},stored=await retire(env.DB,result)
 const done={sql:"EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=? AND state='expired' AND json_extract(result,'$.fields.operation')=?)",params:[approvalId,guard.operationId]}
 // His answer and this one both start from the waiting row, so only one of them counts.
 const [changed]=await env.DB.batch([
  env.DB.prepare(`UPDATE agent_door_approvals SET state='expired',result=${stored.sql},version=version+1 WHERE id=? AND state='pending' AND json_array_length(approvals)=0 AND json_extract(saved,'$.tombstone') IS NULL AND EXISTS(${guard.sql})`).bind(stored.value,approvalId,...guard.params),
  env.DB.prepare(`UPDATE agent_door_calls SET state='refused',outcome=${stored.sql},expires_at=coalesce(expires_at,?) WHERE agent=? AND key=? AND decision_id=? AND ${done.sql}`)
   .bind(stored.value,ctx.now()+REPLAY_WINDOW_MS,ctx.agent.id,saved.claimKey??saved.key,saved.decision_id,...done.params),
  agentOperation(env,authority,target.type,target.id,done,{approval_id:approvalId}),
 ])
 return changed!.meta.changes>0
}

/** An agent takes back its own reply while it waits for the owner. */
export function withdrawTool(env:Env):ToolDefinition{
 const own=async(args:Record<string,unknown>,ctx:ToolContext)=>{
  if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
  const actor=await actorFor(env,ctx,'conversations.reply')
  const ticket=await env.DB.prepare(`SELECT c.id,c.subject FROM conversations c WHERE c.id=? AND c.project_id=? AND ${ticketScopeSql('?')} AND ${contactAvailableSql()}`).bind(args.id,actor.projectId,actor.id).first<{id:string;subject:string}>()
  if(!ticket)throw await unknownConversation(env,ctx,actor,String(args.id))
  const row=await env.DB.prepare(`SELECT * FROM agent_door_approvals WHERE id=? AND json_extract(saved,'$.tombstone') IS NULL`).bind(args.approval_id).first<ApprovalRecord>()
  const saved=row&&JSON.parse(row.saved) as SavedApproval
  if(!saved||saved.tool!==REPLY_TOOL||saved.args.id!==ticket.id||saved.principal.agent.id!==ctx.agent.id||saved.principal.person.id!==ctx.person.id)
   throw new ToolRefusal('not_found',undefined,{reason:'approval_id: no reply of yours on this ticket waits under this id. Take it from ticket.asked_owner in happytohelp.conversations.read or from the answer to the held call'})
  return {actor,ticket,saved}
 }
 const answer=(args:Record<string,unknown>,operation:string)=>({withdrawn:{id:String(args.id),approval_id:String(args.approval_id),next:'The owner can no longer answer it and it cannot be sent. It leaves his Agents page and his Today by itself.'},operation})
 const execute=async(args:Record<string,unknown>,ctx:ToolContext,fence?:{sql:string;values:(string|number|null)[]})=>{
  const {actor,ticket,saved}=await own(args,ctx),authority=await agentAuthority(env,actor,ctx,WITHDRAW_TOOL,'conversations.reply'),guard=authority[nativeAgentAuthority]
  // The admission's stable identity lets the door recover a lost response from the native receipt.
  guard.operationId=ctx.operationId
  if(fence){guard.sql+=' AND ('+fence.sql+')';guard.params.push(...fence.values)}
  if(!await takeBack(env,authority,String(args.approval_id),saved,{type:'conversation',id:ticket.id}))throw new ToolRefusal('already_answered',undefined,{reason:'This reply has been answered or no longer waits, so there is nothing to withdraw.',next:'Read the ticket with happytohelp.conversations.read: ticket.asked_owner says what became of a reply you marked with ask_owner.'})
  const uri=`happytohelp://projects/${actor.projectId}/conversations/${ticket.id}`,operation=guard.operationId
  ctx.emit('conversation.changed',uri,{operation})
  return {result:answer(args,operation),resources:[{uri,name:'Support ticket'},{uri:`happytohelp://projects/${actor.projectId}/operations/${operation}`,name:'Native operation'}]}
 }
 return {name:WITHDRAW_TOOL,scope:REPLY_TOOL,title:'Withdraw your own reply that waits for the owner',
  description:'Take back a reply of yours that still waits for the owner\'s yes, for example because the customer has settled it or asked not to be written to. Only your own, and only while he has not answered. Nothing is sent and the customer is not told. approval_id stands under ticket.asked_owner in happytohelp.conversations.read, and as approval.id in the answer to the held call. Uses the grant for happytohelp.conversations.reply.',
  readOnly:false,classes:['standard'],clauses:['CONVERSATION-001'],
  inputSchema:{type:'object',properties:{id:conversationId,approval_id:{...targetId,description:'The waiting request.'}},required:['id','approval_id'],additionalProperties:false},
  outputSchema:{type:'object',properties:{withdrawn:{type:'object',properties:{id:targetId,approval_id:targetId,next:{type:'string'}},required:['id','approval_id','next'],additionalProperties:false},operation:targetId},required:['withdrawn','operation'],additionalProperties:false},
  async classify(args,ctx){await own(args,ctx);return [{class:'standard',facts:{measure:1}}]},
  async target(args,ctx){return {kind:'conversation',id:(await own(args,ctx)).ticket.id}},
  async summary(args,ctx){
   const {ticket,saved}=await own(args,ctx)
   return {target:{id:ticket.id,name:ticket.subject||'Support ticket'},items:['Withdraw a reply that waits for the owner. Nothing is sent',String(saved.args.content)]}
  },
  run:execute,
  async committedResult(args,ctx){
   const {actor,ticket}=await own(args,ctx)
   return await env.DB.prepare('SELECT 1 FROM h2h_agent_operations WHERE id=? AND project_id=? AND tool=? AND agent_id=? AND sponsor_id=? AND target_id=?')
    .bind(ctx.operationId,actor.projectId,WITHDRAW_TOOL,ctx.agent.id,actor.id,ticket.id).first()?answer(args,ctx.operationId):null
  },
  effectPolicy:{surfaces:[WITHDRAW_TOOL],async prepare(args,ctx){
   const {actor,ticket}=await own(args,ctx)
   return {surfaceId:WITHDRAW_TOOL,surface:'business-tool',operation:'ordinary',complete:true,effects:[{kind:'internal',write:WITHDRAW_TOOL}],
    evidence:{project:actor.projectId,ticket:ticket.id,approval:String(args.approval_id)}}
  },execute},
 }
}

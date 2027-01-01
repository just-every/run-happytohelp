import type {Env} from '../../platform/env'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import type {ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {targetId} from './input'
import {ANSWER_TOOL,LIST,WITHDRAW} from './outside-desk-names'
import {clauses,object,openTicket,outsideId} from './outside-desk-shared'
import {ownRequest} from './waiting-answers'
import {takeBack} from './withdraw-reply'
import {committedReceipt,writeAuthority} from './write-guard'

/** An agent takes back its own answer while it waits for the owner, such as one the customer has overtaken. */
export function withdrawAnswerTool(env:Env):ToolDefinition{
 const own=async(args:Record<string,unknown>,ctx:ToolContext)=>{
  const {actor,ticket}=await openTicket(env,ctx,args.id)
  const row=await env.DB.prepare("SELECT * FROM agent_door_approvals WHERE id=? AND json_extract(saved,'$.tombstone') IS NULL").bind(args.approval_id).first<ApprovalRecord>(),saved=row&&JSON.parse(row.saved) as SavedApproval
  if(!saved||saved.tool!==ANSWER_TOOL||saved.args.id!==ticket.id||saved.args.owner_revision||!ownRequest(ctx,saved))
   throw new ToolRefusal('not_found',undefined,{reason:`approval_id: no answer of yours on this ticket waits under this id. Take it from owner_answers in ${LIST} or from the answer to the held call`})
  return {actor,ticket,saved}
 }
 const answer=(args:Record<string,unknown>,operation:string)=>({withdrawn:{id:String(args.id),approval_id:String(args.approval_id)},operation})
 const execute=async(args:Record<string,unknown>,ctx:ToolContext,fence?:{sql:string;values:(string|number|null)[]})=>{
  const {actor,ticket,saved}=await own(args,ctx)
  if(!await takeBack(env,await writeAuthority(env,actor,ctx,WITHDRAW,'conversations.reply',fence),String(args.approval_id),saved,{type:'outside_ticket',id:ticket.id}))
   throw new ToolRefusal('already_answered',undefined,{reason:`This answer no longer waits, so there is nothing to take back. ${LIST} says under owner_answers what became of it.`})
  return {result:answer(args,ctx.operationId)}
 }
 return {name:WITHDRAW,scope:ANSWER_TOOL,title:'Take back your own answer that waits for the owner',
  description:`Closes an answer of yours to a customer in the other desk that still waits for the owner’s yes, because it no longer fits. Take id and approval_id from owner_answers or waiting_answers. Confirm withdrawal before replacing it. Use ask_owner again for the replacement. Leave owner revisions to the owner. Nothing is sent. Uses the grant for ${ANSWER_TOOL}.`,
  readOnly:false,classes:['standard'],clauses,inputSchema:object({id:outsideId,approval_id:{...targetId,description:'The waiting request.'}}) as any,outputSchema:object({withdrawn:object({id:targetId,approval_id:targetId}),operation:targetId}) as any,
  async target(args,ctx){return {kind:'outside_ticket',id:(await own(args,ctx)).ticket.id}},
  async classify(args,ctx){await own(args,ctx);return [{class:'standard',facts:{measure:1}}]},
  async summary(args,ctx){const {ticket,saved}=await own(args,ctx);return {target:{id:ticket.id,name:`#${ticket.number} ${ticket.subject}`},items:['Take back an answer that waits for the owner. Nothing is sent',String(saved.args.content)]}},
  run:execute,
  async committedResult(args,ctx){const {actor}=await own(args,ctx);return await committedReceipt(env,actor,ctx,WITHDRAW)?answer(args,ctx.operationId):null},
  effectPolicy:{surfaces:[WITHDRAW],async prepare(args,ctx){
   const {actor,ticket}=await own(args,ctx)
   return {surfaceId:WITHDRAW,surface:'business-tool',operation:'ordinary',complete:true,effects:[{kind:'internal',write:WITHDRAW}],evidence:{project:actor.projectId,ticket:ticket.id,approval:String(args.approval_id)}}
  },execute},
 }
}

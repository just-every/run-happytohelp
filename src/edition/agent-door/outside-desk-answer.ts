import {earlierPromises} from './desk-promises'
import type {Env} from '../../platform/env'
import {nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {spokenOnTicket} from '../../modules/conversations/money/ticket'
import {planInput,planLines,requirePlan} from './reply-plan'
import type {OutsideDesk} from '../../modules/outside-desk/contract'
import {runningSql,vendorName} from '../../modules/outside-desk/store'
import {plainText} from '../../modules/outside-desk/words'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {isOwnKeyAgent} from '../../vendor/agent-base/modules/agent-door/own-keys'
import {askOwnerInput,askOwnerItems,markToAsk,requireOwnerYes} from './ask-owner'
import {askForKindInput,kindInput,kindItems,nameKind} from './answer-kind-names'
import {markKind} from './answer-kinds'
import {answerKind} from './customer-kinds'
import {customerEffects} from './external-effects'
import {targetId} from './input'
import {decideMoney,moneyInput,requireMoneySaid} from './money-hold'
import {requireReplyRule} from './reply-money'
import {moneySaid,twiceItems} from './money-look'
import {recovered} from './outside-desk-draft'
import {writeOnce} from './outside-desk-write'
import {ANSWER_TOOL,DRAFT,LIST,OUTSIDE_ANSWER,WITHDRAW} from './outside-desk-names'
import {asking,baseInput,clauses,connectedDesk,deskActor,groundsLine,namedGrounds,object,openTicket,outsideId,requireRules,restsOnInput,revisionInput,threadNow,wordsInput,written,writtenOutput,type Current,type Named,type Opened} from './outside-desk-shared'
import {protectedText} from './read'
import {requireRunsOut,runsOutInput,runsOutItems} from './runs-out'
import {sendAuthority} from './send-authority'

interface Prepared extends Opened,Current {desk:OutsideDesk;grounds:Named;content:string;until:string[];earlier:string[]}
/** The public answer in the other desk. The ticket is read there before the owner is asked and again after his yes, so words to
 * which something was added since are not sent. */
export function answerTool(env:Env):ToolDefinition{
 const prepared=new WeakMap<Record<string,unknown>,Prepared>()
 const snapshot=(args:Record<string,unknown>)=>prepared.get(args)??(()=>{throw new ToolRefusal('native_evidence_changed')})()
 // One stage asks for the money words and for the classes: the desk is asked once for both.
 const stages=new WeakMap<ToolContext,Promise<Prepared>>()
 const load=(args:Record<string,unknown>,ctx:ToolContext)=>{if(!stages.has(ctx))stages.set(ctx,read(args,ctx));return stages.get(ctx)!}
 const read=(args:Record<string,unknown>,ctx:ToolContext)=>asking(async()=>{
  requireRunsOut(args)
  const opened=await openTicket(env,ctx,args.id);requireRules(opened.rules,args.revision)
  const grounds=namedGrounds(opened,args.rests_on),desk=await connectedDesk(env,opened.row)
  const earlier=args.then?await earlierPromises(env,ctx,opened.row,opened.ticket.id):[]
  return {...opened,desk,grounds,earlier,content:plainText(String(args.content)),until:await runsOutItems(env,opened.actor.projectId,args),...await threadNow(env,desk,opened.ticket,args,true)}
 })
 const run=(args:Record<string,unknown>,ctx:ToolContext,bind?:(authority:NativeAgentAuthority)=>void)=>asking(async()=>{
  requireOwnerYes(ANSWER_TOOL,args,ctx)
  if(snapshot(args).thread.ticket.status==='finished'&&(!args.finished||!args.ask_owner||!ctx.approvers.length))
   throw new ToolRefusal('approval_required')
  requireMoneySaid(args,ctx)
  // Who asked was looked up for the classes a moment ago. The commit itself asserts it once more.
  const now=snapshot(args),{actor,row,ticket,desk,grounds,content}=now,authority=await sendAuthority(env,actor,ctx,ANSWER_TOOL,'conversations.reply')
  // A personal key has no Business consent. Check Stop in the write itself, even
  // when the owner opened the approval before the stop arrived.
  if(isOwnKeyAgent(ctx.agent.id))authority[nativeAgentAuthority].sql+=' AND '+runningSql
  // The admission's stable identity lets the door recover a lost response from the native receipt.
  authority[nativeAgentAuthority].operationId=ctx.operationId
  bind?.(authority)
  await requireReplyRule(env,args,authority)
  const done=await writeOnce(env,ctx,authority,desk,now,row.author_id,{ticket,kind:'answer',base:String(args.last_message_id),content,body:content,restsOn:JSON.stringify({...grounds,then:args.then??'unchanged',owed:args.owed??null,...args.owed&&ctx.consent?{owed_access:[ctx.clientId,ctx.consent]}:{},author:row.author_id,before:now.thread.ticket.status_code}),known:[]},
   [...moneySaid(env,ctx,args,{projectId:actor.projectId,tool:ANSWER_TOOL,target:{type:'outside_ticket',id:ticket.id}},{sql:'EXISTS(SELECT 1 FROM outside_writes WHERE id=?)',params:[ctx.operationId]}),...markKind(env,actor.projectId,args,ctx,{write:ctx.operationId})])
  const answer=written(done,ticket,row.vendor)
  return {result:{answer,operation:ctx.operationId},resources:[{uri:`happytohelp://projects/${actor.projectId}/operations/${ctx.operationId}`,name:'Native operation'}]}
 })
 return {name:ANSWER_TOOL,scope:ANSWER_TOOL,title:'Answer a customer in the other desk',
  description:`Sends the public answer on the ticket in the company’s Zendesk or Freshdesk, in the name the owner chose. Check the policy. Only with a Business can a yes stand for later answers or for one kind named with kind and ask_for_kind. Without one, the owner can allow ordinary external answers under Agents. ${markToAsk} Without a yes at hand, ${DRAFT} leaves the words as a private note instead. If the customer writes again, a teammate answers there first or leaves a private note, or the owner’s rules change, a waiting answer is not sent: ${LIST} says so under owner_answers, and ${WITHDRAW} takes it back. Choose then and record any new promise in owed. Read the result before reporting the status. Never repeat a reply to fix a status. A finished Freshdesk ticket allows one follow-up for news owed or requested by the owner. Use unchanged. It always waits for a separate yes and takes no draft. Stop on finished Zendesk tickets.`,
  readOnly:false,classes:['external','sensitive'],clauses,
  inputSchema:{type:'object',properties:{id:outsideId,last_message_id:baseInput,revision:revisionInput,content:wordsInput('The words the customer receives.'),...planInput,rests_on:restsOnInput,ask_owner:askOwnerInput.ask_owner,...runsOutInput,...moneyInput,...kindInput,...askForKindInput},required:['id','last_message_id','revision','content','then','owed','rests_on'],additionalProperties:false},
  outputSchema:object({answer:writtenOutput,operation:targetId}) as any,
  async target(args,ctx){return {kind:'outside_ticket',id:(await openTicket(env,ctx,args.id)).ticket.id}},
  async amend(args,ctx){
   const {actor,thread,content,grounds,rules}=await load(args,ctx),said=thread.messages.filter(message=>message.public).reverse().map(({from,text})=>({customer:from==='customer',text}))
   const finished=thread.ticket.status==='finished'
   requirePlan(args,finished)
   const proposal=finished?{...args,finished:true,ask_owner:args.ask_owner??'This ticket is finished. Please check this one follow-up.'}:args
   return nameKind(ANSWER_TOOL,await decideMoney(env,ANSWER_TOOL,proposal,ctx,actor.projectId,content,{id:String(args.id),said:spokenOnTicket(said),thread,rules,cited:grounds.rules}),actor.projectId)
  },
  async classify(args,ctx,completed){
   if(completed){await openTicket(env,ctx,args.id);return [...completed]}
   const state=await load(args,ctx)
   prepared.set(args,state)
   return [{class:'external',facts:{counterparty:'known',measure:1}},...(protectedText(state.content)||args.owed&&protectedText(JSON.stringify(args.owed))?[{class:'sensitive' as const,facts:{measure:1,kind:'protected-content'}}]:[])]
  },
  summary(args){
   const {row,ticket,thread,grounds,content,until,earlier}=snapshot(args),{name,email}=thread.customer
   return {target:{id:ticket.id,name:`#${ticket.number} ${ticket.subject}`},recipients:[email??name??'The customer on this ticket'],
    items:[...askOwnerItems(ANSWER_TOOL,args),...until,...twiceItems(args),...kindItems(args),`Public answer in ${vendorName[row.vendor]} on ticket #${ticket.number}${row.author_name?`, in the name of ${row.author_name}`:''}`,groundsLine(grounds,ticket)+' The customer does not see this line.',...planLines(args,row.vendor),...earlier,content]}
  },
  run:(args,ctx)=>run(args,ctx),
  committedResult:(args,ctx)=>recovered(env,args,ctx,ANSWER_TOOL,'answer'),
  async reconcile(args,ctx,since){
   const {row,ticket}=await openTicket(env,ctx,args.id)
   try{
    const found=await recovered(env,args,ctx,ANSWER_TOOL,'answer')
    // Without an answer of the desk nobody knows yet. HappyToHelp asks it within minutes, and the next look here reads that.
    if(found)return (found.answer as {state:string}).state==='written'?{result:found}:null
   }catch(cause){
    if(cause instanceof ToolRefusal)return {refusal:cause}
    throw cause
   }
   // The words are stored before the desk is asked, and those of a desk that was disconnected are deleted.
   return row.connected_at<since&&ticket.state!=='erased'?'nothing':null
  },
  standing:answerKind(ANSWER_TOOL,OUTSIDE_ANSWER),
  effectPolicy:customerEffects(env,ANSWER_TOOL,ANSWER_TOOL,ctx=>deskActor(env,ctx),(actor,args)=>{
   const {row,ticket,thread}=snapshot(args)
   return {audience:'ticket-customers',recipients:1,evidence:{project:actor.projectId,desk:`${row.vendor}:${row.account}`,ticket:ticket.id,number:ticket.number,lastMessage:String(args.last_message_id),author:row.author_id,customer:thread.customer.email}}
  },run,args=>String(args.id)),
 }
}

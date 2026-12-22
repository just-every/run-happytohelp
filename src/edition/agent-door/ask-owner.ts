import type {AgentDoorOptions,ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'
import {parseRequest} from '../../vendor/agent-base/modules/agent-door/wire'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {invalidArgument} from './refusals'

/** The manager's own mark on a reply that needs the owner's own yes. Its value is the reason the owner reads. */
export const askOwnerInput={ask_owner:{type:'string',minLength:1,maxLength:300,
 description:'Only for a reply that needs the owner\'s own yes: it gives or promises a refund, credit, discount or price, or goes outside what the company has already promised. Say why in one short sentence. The owner reads it, the customer does not. The call then always waits, also when replies are allowed. Leave it out for every other reply, and where the company\'s own rules already let you give this. This is also how you ask the owner: write the reply that would give it, set this, and he says yes or no. A private note does not ask him. The answer to the held call carries business_request: pass its arguments, unchanged, to native_approval.reference at the Business, then the need it returns to session.report, and the request shows on the owner\'s Today. Without a business_request, or if the Business refuses it, give him the approval link. The request keeps waiting when the customer writes again, and his answer stands under ticket.asked_owner in happytohelp.conversations.read. A no, or a yes whose words were not sent, is also named under owner_answers when you list happytohelp.conversations.list with needs_reply.'}} as const
/** Said wherever an agent hears that replies are allowed, or will be. */
export const markToAsk='A yes to ordinary replies does not cover giving something away. Set ask_owner on each reply that gives or promises a refund, credit, discount or price, or goes outside what the company has already promised, unless the company\'s own rules already let you give it. That reply then waits for a yes of its own.'

export const asksOwner=(tool:unknown,args:unknown)=>tool===REPLY_TOOL&&!!args&&typeof args==='object'&&Object.hasOwn(args,'ask_owner')

/** What the owner reads first on a marked reply. */
export function askOwnerItems(args:Record<string,unknown>){
 if(!asksOwner(REPLY_TOOL,args))return []
 const reason=String(args.ask_owner).trim()
 if(!reason)throw invalidArgument('ask_owner','why this reply needs the owner\'s own yes, in one short sentence. Leave it out for an ordinary reply')
 return [`Your manager asks for your own yes to this reply. Its reason: ${reason}`,'Your yes sends this reply only. It does not let your manager send any other reply.']
}
/** A marked reply never leaves without a person's yes to it, whatever let the call run. */
export function requireOwnerYes(args:Record<string,unknown>,ctx:Pick<ToolContext,'approvers'>){
 if(asksOwner(REPLY_TOOL,args)&&!ctx.approvers.length)throw new ToolRefusal('approval_required',undefined,{reason:'This reply is marked with ask_owner and nobody has said yes to it. Nothing was sent.'})
}

/** Holds a marked reply for the owner under any policy that would let it run, and beside a policy that asks somebody else.
 * The shared door records no standing approval for such a hold, and none answers it. */
export function holdForOwner(people:AgentDoorOptions['people']):NonNullable<AgentDoorOptions['companyPolicy']>{
 return {async decide({tool,args},{person}){
  if(!asksOwner(tool,args))throw new Error('Only a marked reply is held here')
  const member=await people.businessMember?.(person)
  return {decision:'hold',rule:'reply-asks-owner',revision:'1',approvers:[member?.role==='owner'?`person:${member.id}`:'role:owner'],wait:'P30D'}
 }}
}
/** The hold is set only for the request that makes or answers a marked call: an answer of any kind from it would change
 * what every other call records, and end the requests that already wait. */
export async function askOwnerPolicy(options:AgentDoorOptions,request:Request,approvalId?:string):Promise<AgentDoorOptions['companyPolicy']>{
 if(approvalId){
  const row=await options.db.prepare('SELECT saved FROM agent_door_approvals WHERE id=?').bind(approvalId).first<{saved:string}>()
  const saved=row&&JSON.parse(row.saved) as SavedApproval
  return saved&&asksOwner(saved.tool,saved.args)?holdForOwner(options.people):undefined
 }
 const rpc=await parseRequest({options:{...options,limits:{maxBodyBytes:1048576}}} as unknown as Runtime,request.clone() as Request)
 return !(rpc instanceof Response)&&rpc.method==='tools/call'&&asksOwner(rpc.params?.name,rpc.params?.arguments)?holdForOwner(options.people):undefined
}

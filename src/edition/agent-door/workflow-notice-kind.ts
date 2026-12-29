import type {Env} from '../../platform/env'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {evaluateConditions} from '../../modules/workflows/conditions'
import {checkedRule,publishedRules,ruleTicket} from '../../modules/workflows/rule-model'
import {customerNoticeKind} from '../../modules/workflows/notify-template'
import {changeNoticeDigest,noticeAudience} from '../../modules/workflows/change-notice'
import {renderWorkflowNotice} from '../../modules/workflows/notify-plan'
import {findTag} from '../../modules/tickets/tags'
import {actorFor} from './read'
import {CUSTOMER_KINDS,WORKFLOW_NOTICE} from './customer-kinds'

type Change={subject?:unknown;priority?:unknown;add_tags?:unknown;remove_tags?:unknown;status_id?:unknown;user_id?:unknown}
type Notice={words:string[];delivery?:{proof:string;addresses:string[]}}
type Plan={
 preview(args:Record<string,unknown>,ctx:ToolContext):Promise<{items:string[];recipients?:string[]}>
 proofs(args:Record<string,unknown>):string[]
}

/**
 * A manager's ticket change can make a published workflow mail the customer. The tool holds such a change for
 * the owner's first yes to workflow notices, quoting each notice it will send; the notice engine refuses a
 * manager-caused customer notice while no standing approval of the kind is active, unless the owner approved that
 * very change. Each dispatch must also match its own planned recipients (change-notice.ts).
 */
export function workflowNoticeKind(env:Env,permission:'conversations.manage'):NonNullable<ToolDefinition['standing']>&Plan{
 const planned=new WeakMap<Record<string,unknown>,Notice[]>()
 return {
  words:{[WORKFLOW_NOTICE]:CUSTOMER_KINDS[WORKFLOW_NOTICE]},
  // Business's Today shows the request, and does not list this lasting yes: the owner takes it back on HappyToHelp's own page.
  relay:false,
  // His first yes to the kind is about later notices too, so it does not outlive a policy that asks for each change.
  standsOnly:true,
  async kind(args,ctx){
   const notices=await plan(env,ctx,permission,args)
   planned.set(args,notices)
   return notices.length?WORKFLOW_NOTICE:null
  },
  async preview(args,ctx){
   // Local policy has no standing-kind pass. Catalogue 2 has its own reviewed plan.
   if(!planned.has(args)&&ctx.grant?.catalogue!=='rer-agent-classes/2')planned.set(args,await plan(env,ctx,permission,args))
   const notices=planned.get(args)??[],items=notices.flatMap(n=>n.words)
   const recipients=notices.find(n=>n.delivery)?.delivery?.addresses
   if(recipients)items.push('If the recipients change, the notice stops. Check Rule execution history before following up.')
   return recipients?{items,recipients}:{items}
  },
  proofs(args){return (planned.get(args)??[]).flatMap(n=>n.delivery?[n.delivery.proof]:[])},
 }
}

async function plan(env:Env,ctx:ToolContext,permission:'conversations.manage',args:Record<string,unknown>&Change):Promise<Notice[]>{
 const actor=await actorFor(env,ctx,permission)
 const ticket=await ruleTicket(env,actor.projectId,String(args.id))
 if(!ticket)return []
 const after={...ticket}
 if(typeof args.subject==='string')after.subject=args.subject
 if(typeof args.priority==='string')after.priority=args.priority
 // A new name has no id yet, but it already makes a rule for any tag match.
 const tags=async(names:unknown):Promise<string[]>=>Array.isArray(names)?Promise.all(names.map(async name=>(await findTag(env,actor.projectId,String(name)))?.id??'new:'+name)):[]
 const [added,removed]=await Promise.all([tags(args.add_tags),tags(args.remove_tags)])
 after.tags=[...new Set([...ticket.tags,...added])].filter(id=>!removed.includes(id))
 if(args.user_id!==undefined)after.assigned_to=args.user_id
 if(typeof args.status_id==='string'){
  const status=await env.DB.prepare('SELECT id,category FROM ticket_statuses WHERE project_id=? AND id=? AND active=1').bind(actor.projectId,args.status_id).first<{id:string;category:string}>()
  if(!status)return []
  after.status_id=status.id;after.status_category=status.category
 }
 const notices:Notice[]=[]
 let audience:Awaited<ReturnType<typeof noticeAudience>>|undefined
 for(const row of await publishedRules(env,'event',actor.projectId)){
  let rule
  try{rule=checkedRule(JSON.parse(row.definition_json))}catch{continue}
  if(rule.event_kind&&rule.event_kind!=='changed'||!evaluateConditions(after,rule.conditions).matched)continue
  for(const [index,action] of rule.actions.entries()){
   if(action.type!=='notify'||!customerNoticeKind(action.kind)||action.recipient_id)continue
   if(audience===undefined)audience=await noticeAudience(env,actor.projectId,ticket.id)
   const words=[`Workflow ${row.id}, version ${row.published_version}, action ${index+1} · ${action.kind}`]
   if(!audience?.recipients.length||audience.ticket.settings?.is_enabled===0){
    notices.push({words:[...words,'No eligible delivery. This change cannot send this notice.']})
    continue
   }
   try{
    const notice=await renderWorkflowNotice(env,{projectId:actor.projectId,conversationId:ticket.id,kind:action.kind,message:action.message,ticket:after},audience)
    words.push('From: '+notice.from,notice.subject,notice.text)
   }catch(error){
    if(!(error instanceof ToolRefusal))throw error
    words.push('The final email preview is unavailable.')
   }
   const proof=await changeNoticeDigest(audience,row.id,row.published_version,index,action.kind)
   notices.push({words,delivery:{proof,addresses:audience.recipients.map(r=>r.email)}})
  }
 }
 return notices
}

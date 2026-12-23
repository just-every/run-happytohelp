import type {Env} from '../../platform/env'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {evaluateConditions} from '../../modules/workflows/conditions'
import {checkedRule,publishedRules,ruleTicket} from '../../modules/workflows/rule-model'
import {customerNoticeKind} from '../../modules/workflows/notify-template'
import {approvedNoticeItem} from '../../modules/workflows/run-origin'
import {renderWorkflowNotice} from '../../modules/workflows/notify-plan'
import {findTag} from '../../modules/tickets/tags'
import {actorFor} from './read'
import {CUSTOMER_KINDS,WORKFLOW_NOTICE} from './customer-kinds'

type Change={subject?:unknown;priority?:unknown;add_tags?:unknown;remove_tags?:unknown;status_id?:unknown;user_id?:unknown}
type Notice={rule:string;kind:string;words:string[]}

/**
 * A manager's ticket change can make a published workflow mail the customer. The tool holds such a change for
 * the owner's first yes to workflow notices, quoting each notice it will send; the notice engine refuses a
 * manager-caused customer notice while no standing approval of the kind is active, unless the owner approved that
 * very change on a request naming the notice (run-origin.ts). A notice this plan cannot foresee still waits for him.
 */
export function workflowNoticeKind(env:Env,permission:'conversations.manage'):NonNullable<ToolDefinition['standing']>&{items(args:Record<string,unknown>):string[]}{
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
  items(args){return (planned.get(args)??[]).flatMap(({rule,kind,words})=>[approvedNoticeItem(rule,kind),...words])},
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
 for(const row of await publishedRules(env,'event',actor.projectId)){
  let rule
  try{rule=checkedRule(JSON.parse(row.definition_json))}catch{continue}
  if(rule.event_kind&&rule.event_kind!=='changed'||!evaluateConditions(after,rule.conditions).matched)continue
  for(const action of rule.actions){
   if(action.type!=='notify'||!customerNoticeKind(action.kind)||action.recipient_id)continue
   notices.push({rule:String(row.id),kind:action.kind,words:await noticeWords(env,actor.projectId,String(args.id),action.kind,action.message,after)})
  }
 }
 return notices
}

/** The exact words and recipients when the notice can be rendered now; otherwise the ask says only that one goes. */
async function noticeWords(env:Env,projectId:string,conversationId:string,kind:string,message:string|undefined,after:Record<string,any>){
 try{
  const notice=await renderWorkflowNotice(env,{projectId,conversationId,kind,message,ticket:{subject:after.subject,priority:after.priority}})
  return [`From: ${notice.from}`,notice.subject,notice.text,...notice.recipients.map(r=>`Deliver to ${r.email}`)]
 }catch(error){
  if(error instanceof ToolRefusal)return []
  throw error
 }
}

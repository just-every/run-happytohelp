import type {Env} from '../../platform/env'
import type {ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {hasRunOut,outOfDate,passed,runsOutAt} from './runs-out'

/** A request that still waits although the time its agent gave has passed: its row, and that time. */
async function lateOne(env:Env,id:string){
 const row=await env.DB.prepare("SELECT * FROM agent_door_approvals WHERE id=? AND state='pending' AND json_extract(saved,'$.tombstone') IS NULL").bind(id).first<ApprovalRecord>()
 if(!row)return null
 const {args,expires_at}=JSON.parse(row.saved) as SavedApproval,now=Date.now()
 return hasRunOut(args,now)&&now<Date.parse(expires_at)?{row,at:new Date(runsOutAt(args)!).toISOString()}:null
}
/** The request, when his yes comes from a page that did not say yet that the time has passed. The page and its JSON name the time, and it
 * goes back with his yes. */
export async function passedUnread(env:Env,request:Request,id:string):Promise<ApprovalRecord|null>{
 const late=await lateOne(env,id)
 if(!late)return null
 const body=await (request.clone() as Request).json().catch(()=>null) as {passed?:unknown}|null
 return (new URL(request.url).searchParams.get('passed')??body?.passed)===late.at?null:late.row
}
const actions='<div class="actions">',summary='<div data-approval-summary',approve=/action="([^"?]*\/approve)(?:\?([^"]*))?"/
/** Says on the page and in its JSON, before he answers, that the time has passed. */
export async function withTimePassed(env:Env,id:string,response:Response){
 const late=response.ok?await lateOne(env,id):null
 if(!late)return response
 if(!response.headers.get('content-type')?.startsWith('text/html')){
  const body=await response.json() as {approval?:object}
  if(body.approval)Object.assign(body.approval,{time_passed:{passed:late.at,note:passed}})
  return Response.json(body,response)
 }
 const said=`<p class="notice" data-time-passed><strong>The time your manager gave for this ended <time datetime="${late.at}">${late.at}</time>.</strong> ${outOfDate}</p>`
 return new Response((await response.text()).replace(summary,()=>said+summary)
  .replace(actions,()=>`<p data-time-note><strong>The time for this has passed. Approve sends the words above as they are. Decline them if they no longer fit.</strong></p>${actions}`)
  .replace(approve,(_,path,query)=>`action="${path}?${query?query+'&amp;':''}passed=${encodeURIComponent(late.at)}"`)
  .replace(/The (?:ticket or the )?company policy changed while this page was open(?:, and your yes would now do something else)?\./,'The time for this passed, or something else about it changed, while this page was open.'),response)
}

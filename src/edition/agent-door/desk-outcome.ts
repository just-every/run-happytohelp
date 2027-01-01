import type {Env} from '../../platform/env'
import {vendorName} from '../../modules/outside-desk/store'
import type {Vendor} from '../../modules/outside-desk/contract'
import {statusReport,type StatusCheck} from '../../modules/outside-desk/answer-status'
import {escape,time} from '../../vendor/agent-base/modules/agent-door/page-frame'
import {UNKNOWN} from '../../vendor/agent-base/modules/agent-door/interrupted'
import {isPage} from './kind-pages'
import {ANSWER_TOOL} from './outside-desk-names'
import {recheck} from './reply-plan'
import {mailText} from './freshdesk-card'

interface Outcome {state:string;code:string|null;vendor:Vendor;write_state:string|null;status:string|null;content:string;plan:string|null;asked_at:string|null;by:string|null}

function outcome({state,code,vendor,write_state,status}:Outcome){
 if(state==='executed'&&write_state==='done'){
  const check:StatusCheck|undefined=status?JSON.parse(status):undefined
  return {state:'written',status:check,next:`${vendorName[vendor]} recorded the public reply. ${check?statusReport(vendor,check):'Check the status in the desk.'}`}
 }
 if(state==='executed'||code===UNKNOWN||code==='execution_failed')
  return {state:'unconfirmed',next:'Public reply unconfirmed. Check the ticket in the desk. Do not repeat the reply.'}
 if(state==='refused'&&code==='desk_refused')
  return {state:'refused',next:'The desk refused the reply. Nothing sent. Check required fields, the status and permissions there before deciding again.'}
 return null
}

/** Enrich only an authenticated view of this specific request. The approval
 * records permission. A later read of the write may have cleared up a lost reply. */
export async function withDeskOutcome(env:Env,id:string,response:Response){
 if(!response.ok)return response
 const page=isPage(response)
 if(!page&&!response.headers.get('content-type')?.startsWith('application/json'))return response
 const row=await env.DB.prepare(`SELECT a.state,json_extract(a.result,'$.code') code,d.vendor,
   w.state write_state,json_extract(w.rests_on,'$.status') status,json_extract(a.saved,'$.args.then') plan,
   (SELECT at FROM agent_door_audit WHERE id=json_extract(a.saved,'$.decision_id')) asked_at,
   json_extract(a.saved,'$.args.owed.by') "by",json_extract(a.saved,'$.summary.items[#-1]') content
  FROM agent_door_approvals a JOIN outside_tickets t ON t.id=json_extract(a.saved,'$.args.id')
  JOIN outside_desks d ON d.project_id=t.project_id
  LEFT JOIN outside_writes w ON w.id=json_extract(a.result,'$.result.operation') AND w.ticket_id=t.id AND w.kind='answer'
  WHERE a.id=? AND json_extract(a.saved,'$.tool')=? AND json_extract(a.saved,'$.tombstone') IS NULL AND t.state<>'erased'`)
  .bind(id,ANSWER_TOOL).first<Outcome>()
 if(!row)return response
 const result=outcome(row)
 if(!page){
  if(!result)return response
  const body=await response.json() as {approval?:{id:string;desk_result?:typeof result}}
  if(body.approval?.id===id)body.approval.desk_result=result
  return Response.json(body,response)
 }
 let html=await response.text()
 if(html.includes('<div data-approval-summary>')&&row.content){
  const notice=row.state==='pending'?recheck(row.asked_at,row.by,Date.now()):null
  // Replace only the public words at the end of the existing summary.
  html=html.replace('<li>'+escape(row.content)+'</li></ul>',()=>`</ul>
   ${row.plan?'':'<p>Earlier request · no status change requested. Check the reply for promises.</p>'}
   ${row.asked_at?`<p class="meta">Proposed ${time(row.asked_at)}</p>`:''}
   ${notice?`<p class="notice">${escape(notice)}</p>`:''}
   <h3 class="field">Public reply</h3><div class="words" data-reply>${mailText(row.content)}</div>`)
  if(result)html=html.replace('<strong>Approved and done</strong>','<strong>Approved</strong>')
   .replace('<div data-approval-summary>',found=>`<p class="notice" data-desk-result><strong>${escape(result.next)}</strong></p>${found}`)
 }
 return new Response(html,response)
}

import type {Env} from '../../platform/env'
import {runningSql} from '../../modules/outside-desk/store'
import {plainText} from '../../modules/outside-desk/words'
import {approvalNow,type ApprovalRecord,type SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {admit} from '../../vendor/agent-base/modules/agent-door/admission'
import {boundedText} from '../../vendor/agent-base/modules/agent-door/body'
import {error,json,ToolRefusal} from '../../vendor/agent-base/modules/agent-door/errors'
import {appendEvents,decidedEvent} from '../../vendor/agent-base/modules/agent-door/events'
import {context,livePrincipal} from '../../vendor/agent-base/modules/agent-door/execution'
import {isOwnKeyAgent,withOwnKeys} from '../../vendor/agent-base/modules/agent-door/own-keys'
import {matchingRefs} from '../../vendor/agent-base/modules/agent-door/people'
import {personProven} from '../../vendor/agent-base/modules/agent-door/person-proof'
import {callTool} from '../../vendor/agent-base/modules/agent-door/pipeline'
import {policyRefusal,policyState} from '../../vendor/agent-base/modules/agent-door/policy-store'
import {registry} from '../../vendor/agent-base/modules/agent-door/registry'
import type {AgentDoorOptions,Person,Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {askReason} from './ask-owner'
import {freshCard} from './freshdesk-card'
import {ANSWER_TOOL} from './outside-desk-names'
import {connectedDesk,openTicket,threadNow,wordsInput} from './outside-desk-shared'
import {wordsOf} from './owner-today'
import {hasRunOut} from './runs-out'

/** Only one-off requests from the owner's own key. The agent, its scopes and the ticket
 * must still be there. Ask for the actual question, never a shortened queue excerpt. */
export const ownAnswer=(saved:SavedApproval)=>saved.tool===ANSWER_TOOL&&saved.door==='mcp'&&saved.principal.source==='local'
 &&isOwnKeyAgent(saved.principal.agent.id)&&!saved.standing&&!saved.returned&&!saved.evidence.effect
 &&(saved.approvers.length===1||!!saved.args.owner_revision&&saved.approvers.length===2
  &&saved.approvers.includes('role:owner')&&saved.approvers.some(ref=>ref.startsWith('person:')))

// A linked Business can require the owner both by role and by name on an edit.
// Keep both requirements. Only show the choice if this owner satisfies every one.
export async function ownerCanAnswer(rt:Runtime,person:Person,saved:SavedApproval){
 return ownAnswer(saved)&&person.role==='owner'&&person.id===saved.principal.person.id
  &&(await matchingRefs(rt,person,person.id,saved.approvers)).length===saved.approvers.length
}

export async function freshReview(env:Env,rt:Runtime,saved:SavedApproval){
 if(!await env.DB.prepare('SELECT 1 WHERE '+runningSql).first())return null
 if(policyRefusal(rt,await policyState(rt),['standard','sensitive','external']))return null
 const principal=await livePrincipal({...rt,options:withOwnKeys(rt.options)},saved.principal)
 if(!principal||!principal.scopes.includes(ANSWER_TOOL))return null
 try{
  const {row,ticket}=await openTicket(env,context(rt,principal,saved.door,[]),saved.args.id)
  if(row.vendor!=='freshdesk')return null
  const {thread}=await threadNow(env,await connectedDesk(env,row),ticket,saved.args)
  const words=wordsOf(saved),messages=thread.messages.filter(m=>m.public)
  const waiting=messages.slice(messages.findLastIndex(m=>m.from==='company')+1),question=waiting.map(m=>m.text).join('\n\n')
  if(!question.trim()||waiting.some(m=>m.uncertain)||!thread.customer.email||
   thread.customer.email!==words.to?.[0]||words.subject!=='#'+ticket.number+' '+thread.ticket.subject)return null
  return {principal,name:thread.customer.name,question,number:ticket.number}
 }catch(cause){if(cause instanceof ToolRefusal)return null;throw cause}
}

/** Saving an edit ends the old request first. Its old URL, summary and idempotency key
 * stay with the rejection. A new call goes through the usual policy with an explicit
 * hold, no standing request, no previous money judgment and no approval marks. */
export async function reviseAnswer(env:Env,options:AgentDoorOptions,request:Request){
 if(request.headers.has('authorization')||request.headers.get('origin')!==options.origin)return error('forbidden',403)
 const person=await options.people.session(request)
 const rt={options,tools:registry(options),now:Date.now}
 if(!person?.active||person.role!=='owner'||!await personProven(rt,request))return error('forbidden',403)
 let body:{id?:unknown;summary_sha256?:unknown;revision?:unknown;content?:unknown}
 try{body=JSON.parse(await boundedText(request,128000))}catch{return error('invalid_arguments')}
 if(typeof body?.id!=='string'||typeof body.content!=='string')return error('invalid_arguments')
 const content=plainText(body.content)
 if(!content||content.length>wordsInput('').maxLength||content.includes('\0'))return error('invalid_arguments')
 const row=await env.DB.prepare("SELECT * FROM agent_door_approvals WHERE id=? AND state='pending' AND json_extract(saved,'$.tombstone') IS NULL").bind(body.id).first<ApprovalRecord>()
 if(!row)return error('approval_conflict',409)
 const saved:SavedApproval=JSON.parse(row.saved),{args}=saved
 if(!await ownerCanAnswer(rt,person,saved))return error('forbidden',403)
 const current=await approvalNow(rt,row,await policyState(rt),person)
 if(current.state!=='pending'||!('yes' in current)||current.yes!=='once'||current.approvals.length||body.revision!==saved.revision||
  body.summary_sha256!==saved.summary_sha256||hasRunOut(args,rt.now()))return error('approval_conflict',409)
 if(content===wordsOf(saved).text)return error('unchanged',400)
 const fresh=await freshReview(env,rt,saved)
 if(!fresh)return error('approval_evidence_changed',409)
 const capacity=await admit(rt,fresh.principal)
 if(capacity!==null)return capacity==='revoked'?error('forbidden',403):error('rate_limited',429)
 // Only the winner against another save, a decline, withdrawal or a yes can ask again.
 const changed=await env.DB.prepare(`UPDATE agent_door_approvals SET state='rejected',version=version+1
  WHERE id=? AND state='pending' AND version=? AND json_array_length(approvals)=0 AND json_extract(saved,'$.tombstone') IS NULL
  AND json_extract(saved,'$.expires_at')>? AND ${runningSql}`).bind(row.id,row.version,new Date().toISOString()).run()
 if(!changed.meta.changes)return error('approval_conflict',409)
 await appendEvents(rt,[decidedEvent(rt,row.id,saved,person,'rejected')],saved.decision_id)
 const {id,last_message_id,revision,rests_on,runs_out_at}=args
 // This admission has no execution path. Only a later yes, on the real tool, can write.
 const tool=rt.tools.find(t=>t.name===ANSWER_TOOL)!
 const held={...tool,standing:undefined,effectPolicy:undefined,run:async()=>{throw new ToolRefusal('approval_required')},
  async amend(input:Record<string,unknown>,ctx:Parameters<NonNullable<typeof tool.amend>>[1]){
   const amended=await tool.amend!(input,ctx)
   // Retain the original warning in full as private context, including through a second edit.
   return {...amended,owner_revision:row.id,original_note:args.owner_revision?args.original_note:askReason(args)}
  }}
 const {result}=await callTool({...rt,options:withOwnKeys(options),tools:[held]},ANSWER_TOOL,
  {id,last_message_id,revision,rests_on,...(runs_out_at?{runs_out_at}:{}),content,ask_owner:'The owner revised this reply.',idempotency_key:crypto.randomUUID()},
  {...fresh.principal,operationId:undefined,idempotencyKey:undefined},'mcp','owner revision of '+row.id)
 if(result.outcome!=='pending'||!result.approval)return error('revision_not_saved',409)
 const next=await env.DB.prepare("SELECT * FROM agent_door_approvals WHERE id=? AND state='pending' AND json_extract(saved,'$.tombstone') IS NULL").bind(result.approval.id).first<ApprovalRecord>()
 if(!next)return error('approval_conflict',409)
 const view=await approvalNow(rt,next,await policyState(rt),person),revised:SavedApproval=JSON.parse(next.saved)
 if(!await ownerCanAnswer(rt,person,revised)||!('yes' in view)||view.yes!=='once'||
  wordsOf(revised).to?.[0]!==wordsOf(saved).to?.[0])return error('approval_conflict',409)
 return json({id:next.id,card:freshCard(next.id,revised,fresh,true)})
}

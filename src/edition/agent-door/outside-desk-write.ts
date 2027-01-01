import type {Env} from '../../platform/env'
import {agentOperation,authorityAssertions,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import type {OutsideDesk} from '../../modules/outside-desk/contract'
import type {TicketRow,WriteRow} from '../../modules/outside-desk/store'
import {insertWrite,landedElsewhere,perform,resolve,reviewerAttempt,unsettledSql,type NewWrite} from '../../modules/outside-desk/write'
import {evidence,rulesGuard} from '../../modules/outside-desk/revision'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {asking,moved,type Current} from './outside-desk-shared'

const busy=()=>new ToolRefusal('write_in_progress',undefined,{reason:'An earlier note or answer may still be on its way to this ticket. Try again in a minute.'})
/** Whether an earlier write to this ticket landed is settled with the desk before anything new is written there. */
async function settleEarlier(env:Env,desk:OutsideDesk,open:WriteRow){
 if(open.state==='sending'&&open.created_at>Date.now()-60000)throw busy()
 const now=await asking(()=>resolve(env,desk,open))
 if(now.state==='unconfirmed'&&now.kind==='answer')
  throw new ToolRefusal('write_in_progress',undefined,{reason:'The desk may have taken a public reply. Do not repeat it. Ask a person to check the ticket there.'})
 if(now.state==='unconfirmed'&&reviewerAttempt(now))
  throw new ToolRefusal('write_in_progress',undefined,{reason:'Freshdesk may have received the private note and notification request. Do not repeat it. Have a person check the ticket and handle it in Freshdesk.'})
 if(now.state==='sending'||now.state==='unconfirmed')throw busy()
}
/** Stores the words with their receipt in one commit, and only then asks the desk to take them. The store itself refuses them
 * while another write of the ticket is without an answer, when one landed on the same message meanwhile or when the rules are no longer
 * those of `now`, which is what the words rest on. `record`: what else is
 * kept of the call in that commit. */
export async function writeOnce(env:Env,ctx:ToolContext,authority:NativeAgentAuthority,desk:OutsideDesk,now:Current,author:string|null,given:Omit<NewWrite,'id'>,record:readonly D1PreparedStatement[]=[]){
 const allowed=authority[nativeAgentAuthority],rules=rulesGuard(given.ticket.project_id,now.rules),write={...given,id:ctx.operationId},{ticket}=write
 // Counted, not asked with EXISTS: SQLite folds one EXISTS into the next, and with an answer the owner gives in his Business the whole
 // condition became deeper than D1 allows for one statement.
 const guard={sql:`(SELECT count(*) FROM (${allowed.sql}))>0 AND ${rules.sql}`,params:[...allowed.params,...rules.params],
  assertions:()=>authorityAssertions(env,authority)}
 if(write.notice){guard.sql+=' AND '+write.notice.sql;guard.params.push(...write.notice.params)}
 const store=async()=>{
  try{
   return (await env.DB.batch([...authorityAssertions(env,authority),insertWrite(env.DB,write,guard),
    agentOperation(env,authority,'outside_ticket',ticket.id,{sql:'EXISTS(SELECT 1 FROM outside_writes WHERE id=?)',params:[write.id]},{write:write.id}),...record,
    env.DB.prepare('SELECT * FROM outside_writes WHERE id=?').bind(write.id)])).at(-1)!.results[0] as WriteRow|undefined
  }catch(error){if(String(error).includes('IMPORT_ATOMIC_GUARD'))throw new ToolRefusal('effect_evidence_unavailable');throw error}
 }
 let row=await store()
 if(!row){
  const open=await env.DB.prepare(unsettledSql).bind(ticket.project_id,ticket.id).first<WriteRow>()
  if(open){await settleEarlier(env,desk,open);row=await store()}
 }
 if(!row){
  const other=landedElsewhere(write)
  if(await env.DB.prepare(other.sql).bind(...other.params).first())throw write.kind==='answer'?moved('public'):busy()
  if(!await env.DB.prepare('SELECT 1 WHERE '+rules.sql).bind(...rules.params).first())throw moved('rules')
  if(write.notice&&!await env.DB.prepare('SELECT 1 WHERE '+write.notice.sql).bind(...write.notice.params).first())
   throw new ToolRefusal('revision_conflict',undefined,{reason:'The desk, ticket or notification setting changed. Nothing was written. Check the desk before drafting again.'})
  throw new ToolRefusal('agents_paused')
 }
 return perform(env,desk,row,now.thread,author,guard,async thread=>(await evidence(env,ticket,thread,!desk.conditional)).revision===now.revision,write.notice?.email)
}
/** Before the notes on a ticket are compared with a new one, nothing there may be without an answer any more. */
export async function settleOpen(env:Env,desk:OutsideDesk,ticket:TicketRow){
 const open=await env.DB.prepare(unsettledSql).bind(ticket.project_id,ticket.id).first<WriteRow>()
 if(open)await settleEarlier(env,desk,open)
}

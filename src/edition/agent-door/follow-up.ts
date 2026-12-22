import type {Actor,Env} from '../../platform/env'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {staffFollowup} from '../../modules/conversations/admission'

/** Asks for a reply to a closed ticket to open its one linked follow-up. The closed ticket stays closed. */
export const followUpInput={follow_up:{type:'boolean' as const,description:'Set true only for a closed ticket. The reply opens its linked follow-up ticket and is sent there.'}}

/** Whether this reply opens a follow-up. A ticket that already has one names it, so the next reply goes there
 * instead of starting another. One outside the sponsor’s ticket access is refused without its ID. */
export async function opensFollowUp(env:Env,actor:Actor,ticket:{id:string;status_category:string},asked:unknown){
 const closed=ticket.status_category==='closed'
 if(!asked){
  if(closed)throw new ToolRefusal('ticket_closed_followup_required')
  return false
 }
 if(!closed)throw new ToolRefusal('ticket_not_closed')
 const opened=await env.DB.prepare(`SELECT CASE WHEN ${ticketScopeSql('?')} THEN c.id END id FROM ticket_followups f
  JOIN conversations c ON c.id=f.conversation_id AND c.project_id=f.project_id
  WHERE f.project_id=? AND f.original_id=? ORDER BY f.created_at DESC,f.id DESC LIMIT 1`).bind(actor.id,actor.projectId,ticket.id).first<{id:string|null}>()
 if(opened)throw new ToolRefusal('followup_exists',undefined,opened.id?{conversation_id:opened.id}:{})
 return true
}
/** Admission rechecks in its own transaction that no follow-up exists. */
export const followUpAdmission=(opens:boolean)=>opens?{[staffFollowup]:true as const}:{}

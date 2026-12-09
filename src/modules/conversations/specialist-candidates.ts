import type {Actor,Env} from '../../platform/env'
import type {SqlGuard} from '../../platform/integration-authority'
import {actionableRequest} from './draft-reply-match'
import {candidatePageSize,eligibleTicket,type WaitingTicket} from './draft-candidates'

/** The same waiting-on-the-team conditions as the fixed composer, without its
 * saved-reply or clarification match: the specialist writes the words itself.
 * `check` re-evaluates the exact snapshot inside the write transaction. */
export async function* specialistCandidates(env:Env,actor:Actor,guard?:SqlGuard,conversationId?:string){
 const target=conversationId===undefined?'':'AND c.id=?'
 const targetParams=conversationId===undefined?[]:[conversationId]
 const pageSize=candidatePageSize
 for(let offset=0;;offset+=pageSize){
  const tickets=await env.DB.prepare(`SELECT c.id,c.contact_id,c.brand_id,c.revision,c.ticket_version,c.last_message_id,m.id AS request_message_id,m.content,m.created_at
   ${eligibleTicket} ${target} ${guard?`AND EXISTS(${guard.sql})`:''}
   ORDER BY CASE c.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
   m.created_at,c.id LIMIT ? OFFSET ?`).bind(actor.projectId,actor.id,...targetParams,...(guard?.params??[]),pageSize,offset).all<WaitingTicket>()
  for(const ticket of tickets.results){
   if(!actionableRequest(ticket.content))continue
   const check={
    sql:`SELECT 1 ${eligibleTicket}
     AND (c.id,c.revision,c.ticket_version,c.last_message_id,m.id,m.created_at,m.content,c.contact_id,c.brand_id) IS (?,?,?,?,?,?,?,?,?)`,
    params:[actor.projectId,actor.id,ticket.id,ticket.revision,ticket.ticket_version,ticket.last_message_id,ticket.request_message_id,ticket.created_at,ticket.content,ticket.contact_id,ticket.brand_id],
   }
   yield {ticket,check}
  }
  if(tickets.results.length<pageSize)return
 }
}

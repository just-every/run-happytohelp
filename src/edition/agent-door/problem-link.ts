import type {Actor,Env} from '../../platform/env'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {linkIncidents,markProblem} from '../../modules/tickets/problem-links'
import {frontier,problemTicket} from '../../modules/tickets/problem-model'
import type {TicketAuthority} from '../../modules/tickets/model'
import {conversationRead} from './read'

/** The problem a ticket belongs to: its own ID on the tracking ticket, the tracking ticket's ID on the others. */
export const problemIdSql=`coalesce((SELECT p.conversation_id FROM ticket_problems p WHERE p.project_id=c.project_id AND p.conversation_id=c.id),
 (SELECT i.problem_id FROM ticket_problem_incidents i WHERE i.project_id=c.project_id AND i.incident_id=c.id))`
export const problemTicketsSql=` AND c.id IN (SELECT ? UNION ALL SELECT i.incident_id FROM ticket_problem_incidents i WHERE i.project_id=? AND i.problem_id=?)`

export async function requireProblem(env:Env,projectId:string,id:string){
 if(!await env.DB.prepare('SELECT 1 FROM ticket_problems WHERE project_id=? AND conversation_id=?').bind(projectId,id).first())throw new ToolRefusal('not_a_problem')
}

/** One reversible internal link through the native Problem records. Nothing here writes to a customer. */
export async function setTicketProblem(env:Env,ctx:ToolContext,actor:Actor,args:{id:string;version:number;problem_id:string|null},authority:TicketAuthority){
 const {id,version,problem_id}=args
 const {ticket}=await conversationRead(env,ctx,id)
 if(ticket.ticket_version!==version)throw new ToolRefusal('revision_conflict')
 const {current}=(await env.DB.prepare(`SELECT ${problemIdSql} current FROM conversations c WHERE c.project_id=? AND c.id=?`).bind(actor.projectId,id).first<{current:string|null}>())!
 if(current===problem_id)throw new ToolRefusal('problem_unchanged')
 if(current!==null&&problem_id!==null)throw new ToolRefusal('already_linked')
 // Native linking leaves out blocked and merged tickets. Say so before a retry could look worthwhile.
 await problemTicket(env,actor,id,authority)
 if(problem_id===id||current===id){
  if(ticket.status.category==='closed')throw new ToolRefusal('ticket_closed')
  if(current===id&&await env.DB.prepare('SELECT 1 FROM ticket_problem_incidents WHERE project_id=? AND problem_id=?').bind(actor.projectId,id).first())throw new ToolRefusal('problem_has_linked_tickets')
  await markProblem(env,actor,id,{...frontier(ticket),is_problem:problem_id===id},authority)
 }else{
  const problem=problem_id??current!
  // The tracking ticket needs the same current access as the ticket being linked.
  const {ticket:tracking}=await conversationRead(env,ctx,problem)
  await requireProblem(env,actor.projectId,problem)
  if(tracking.status.category==='closed')throw new ToolRefusal('problem_closed')
  await problemTicket(env,actor,problem,authority)
  const {results:[result]}=await linkIncidents(env,actor,problem,{action:problem_id===null?'unlink':'link',tickets:[frontier(ticket)]},authority,true)
  // An unconfirmed commit is not a refusal: let the door keep it uncertain.
  if(result.status==='uncertain')throw new Error('Problem link outcome could not be confirmed')
  if(result.status!=='applied')throw new ToolRefusal('revision_conflict')
 }
 return {ticket:{id,ticket_version:version+1,problem_id}}
}

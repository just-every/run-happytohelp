import type {Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {actorFor,redacted} from './read'

const shown=10,kept=30*24*3600000
interface Row {id:string;state:string;reason:string|null;due_at:number;body:string;message_id:string|null;updated_at:number;agent_id:string|null;agent:string|null;sender:string|null}

export const scheduledRepliesSchema={type:'array',items:{type:'object'},description:'Present when a reply on this ticket was scheduled with send_at or by a teammate, newest first. state is waiting, sending, sent, cancelled, failed or uncertain. reason says why it was not sent and next what to do. by names who scheduled it, and yours is true for your own: take that back with happytohelp.conversations.unschedule and its id as scheduled_id.'}
export const scheduledFilter={type:'string' as const,enum:['waiting','not_sent'],description:'waiting: only tickets with a reply that waits for its time, yours or a teammate\'s. not_sent: only tickets where a scheduled reply of an agent was not sent, or its outcome is unknown, in the last 30 days, nobody took it back, and the team has written nothing since. ticket.scheduled_replies in happytohelp.conversations.read says why.'}
export const scheduledRowSchema={type:'object',description:'Only while a reply waits on the ticket for its time. The customer has no answer yet, but do not write another: sending one cancels it. Read the ticket to see its words.',properties:{id:{type:'string'},send_at:{type:'integer',description:'Unix milliseconds.'},by:{type:'string',enum:['agent','teammate']}},required:['id','send_at','by'],additionalProperties:false}

const byAgent=(s:string)=>`EXISTS(SELECT 1 FROM h2h_agent_operations op WHERE op.id=${s}.id AND op.project_id=${s}.project_id)`
/** The reply that waits on ticket `c`, as JSON. */
export const scheduledRowSql=`(SELECT json_object('id',s.id,'send_at',s.due_at,'by',CASE WHEN ${byAgent('s')} THEN 'agent' ELSE 'teammate' END) FROM workflow_schedules s
 WHERE s.project_id=c.project_id AND s.conversation_id=c.id AND s.kind='reply' AND s.state IN ('pending','sending') ORDER BY s.due_at,s.id LIMIT 1)`
const takenBack="('Cancelled by teammate','Taken back by the agent')"
export const scheduledFilterSql=(filter:unknown)=>filter==='waiting'?`AND ${scheduledRowSql} IS NOT NULL`
 :filter==='not_sent'?`AND EXISTS(SELECT 1 FROM workflow_schedules s WHERE s.project_id=c.project_id AND s.conversation_id=c.id AND s.kind='reply' AND s.state IN ('cancelled','failed','uncertain')
  AND coalesce(s.reason,'') NOT IN ${takenBack} AND s.updated_at>unixepoch()*1000-${kept} AND ${byAgent('s')}
  AND NOT EXISTS(SELECT 1 FROM messages later WHERE later.project_id=c.project_id AND later.conversation_id=c.id AND later.id IS NOT s.message_id AND later.created_at>=s.updated_at AND later.actor_role NOT IN ('contact','system','ai')))`:''

/** The database's own short reasons, where they say less than an agent needs. */
const reasons:Readonly<Record<string,string>>={
 'Customer replied':'Somebody wrote on the ticket first',
 'Ticket reassigned':'The ticket was assigned to somebody else first',
 'Ticket changed before the scheduled reply':'The ticket changed first: somebody wrote on it, or it was solved, closed or assigned',
 conversation_changed:'The ticket changed first: somebody wrote on it, or it was solved, closed or assigned',
}
export const whyNotSent=(reason:string|null)=>reason?reasons[reason]??reason:'It was stopped'
const next:Readonly<Record<string,string>>={
 waiting:'Nothing more is needed. It goes out by itself at its time.',
 cancelled:'Nothing was sent. Read the ticket as it is now. If the customer still needs an answer, write one that fits.',
 failed:'At least one copy of its email did not go out, and others may have. Read email_status of the message before you write again. If the owner had approved it, do what ticket.asked_owner says instead.',
 uncertain:'Nobody knows whether it reached the customer, and it is not sent again by itself. Do not send the same words again. Look for the message and its email_status, and tell a teammate, who can check with the mail provider. If the owner had approved it, do what ticket.asked_owner says.',
}

/** The replies scheduled on a ticket, and what became of them. Connected applications do not get it. */
export async function withScheduledReplies<T extends {ticket:object}>(env:Env,ctx:ToolContext,ticketId:string,read:T){
 if(ctx.clientId?.startsWith('edition:'))return read
 const {projectId}=await actorFor(env,ctx)
 const {results}=await env.DB.prepare(`SELECT s.id,s.state,s.reason,s.due_at,s.body,s.message_id,s.updated_at,op.agent_id,op.agent_name||' for '||op.sponsor_name agent,u.name sender
  FROM workflow_schedules s LEFT JOIN h2h_agent_operations op ON op.id=s.id AND op.project_id=s.project_id LEFT JOIN users u ON u.id=s.sender_id
  WHERE s.project_id=? AND s.conversation_id=? AND s.kind='reply' ORDER BY s.created_at DESC,s.id LIMIT ?`).bind(projectId,ticketId,shown).all<Row>()
 if(!results.length)return read
 return {...read,ticket:{...read.ticket,scheduled_replies:redacted(results.map(row=>{
  const state=row.state==='pending'?'waiting':row.state
  return {id:row.id,state,send_at:new Date(row.due_at).toISOString(),words:row.body,by:row.agent??row.sender,yours:row.agent_id===ctx.agent.id,
   ...(row.message_id?{message_id:row.message_id}:{}),...(['cancelled','failed','uncertain'].includes(state)?{reason:whyNotSent(row.reason)}:{}),...(next[state]?{next:next[state]}:{})}
 }))}}
}

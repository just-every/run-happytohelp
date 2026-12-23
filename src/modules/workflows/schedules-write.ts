import type {Actor,Env} from '../../platform/env'
import {ticketScopeSql} from '../access/ticket-scope'
import {publishScheduleMail} from '../integrations/notification-publication'
import type {ScheduleDefinition} from './schedules-model'

type Guard={sql:string;params:unknown[]}
interface Ticket {id:string;revision:number;ticket_version:number;last_message_id:string|null;assigned_to:string|null;group_id:string|null}

/** The one way a schedule is written, for a teammate and for an agent: only onto the ticket as it was read, under `guard`,
 * and with the audience its reply is held to when it goes out. `receipt` is written between the two. */
export async function scheduleStatements(env:Env,actor:Actor,ticket:Ticket,definition:ScheduleDefinition,{id,now,guard,dependencyId=null,receipt=[]}:
 {id:string;now:number;guard:Guard;dependencyId?:string|null;receipt?:D1PreparedStatement[]}){
 const role=await env.DB.prepare('SELECT mr.role_key,pr.updated_at FROM member_roles mr LEFT JOIN project_roles pr ON pr.project_id=mr.project_id AND pr.id=mr.role_key WHERE mr.project_id=? AND mr.user_id=?').bind(actor.projectId,actor.id).first<any>()
 return [env.DB.prepare(`INSERT INTO workflow_schedules(id,project_id,conversation_id,kind,due_at,timezone,body,owner_id,sender_id,sender_role,sender_role_key,sender_role_updated_at,dependency_id,expected_revision,expected_last_message_id,expected_assignee,expected_group_id,created_at,updated_at)
  SELECT ?,c.project_id,c.id,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? FROM conversations c WHERE c.project_id=? AND c.id=? AND c.ticket_version=? AND c.revision=? AND c.last_message_id IS ? AND c.assigned_to IS ? AND c.group_id IS ?
  AND c.status_category NOT IN ('solved','closed') AND EXISTS(${guard.sql}) AND EXISTS(SELECT 1 FROM memberships WHERE project_id=c.project_id AND user_id=?)
  AND NOT EXISTS(SELECT 1 FROM contact_erasures e WHERE e.project_id=c.project_id AND e.contact_id=c.contact_id)
  ${dependencyId?`AND EXISTS(SELECT 1 FROM conversations d WHERE d.id=? AND d.project_id=c.project_id AND ${ticketScopeSql('?','d')})`:''}
  ${definition.kind==='snooze'?"AND NOT EXISTS(SELECT 1 FROM workflow_schedules WHERE conversation_id=c.id AND kind='snooze' AND state='pending')":''}`)
  .bind(id,definition.kind,definition.due_at,definition.timezone,definition.body,definition.owner_id,actor.id,actor.role,role?.role_key??null,role?.updated_at??null,dependencyId,ticket.revision,ticket.last_message_id,ticket.assigned_to,ticket.group_id,now,now,
   actor.projectId,ticket.id,ticket.ticket_version,ticket.revision,ticket.last_message_id,ticket.assigned_to,ticket.group_id,...guard.params,definition.owner_id,...(dependencyId?[dependencyId,actor.id]:[])),
  ...receipt,publishScheduleMail(env,id)]
}

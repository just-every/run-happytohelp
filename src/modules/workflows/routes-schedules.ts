import {ticketScopeSql,requireTicketScope} from '../access/ticket-scope'
import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {Actor,AppEnv} from '../../platform/env'
import {memberAccess} from '../access/gate'
import {scope} from '../management/common'
import {dashboardAccess} from '../management/dashboard'
import {ticketAuthority,object,invalid} from '../tickets/model'
import {workflowNow} from './clock'
import {scheduleStatements} from './schedules-write'
import {AGENT_EDIT,agentScheduled} from './schedule-agent'
import {scheduleDefinition,scheduleReferences,scheduleRows,workflowTicketData,scheduleConflict} from './schedules-model'
export const workflowScheduleRoutes=new Hono<AppEnv>()
const prefix='/projects/:projectId'
workflowScheduleRoutes.get(`${prefix}/workflow-schedules`,async c=>{const actor=await scope(c) as Actor;return c.json({data:await scheduleRows(c.env,actor.projectId,actor.id,c.req.query('conversation_id'))})})
workflowScheduleRoutes.get(`${prefix}/conversations/:conversationId/workflows`,async c=>{const {actor,conversation}=await dashboardAccess(c);await requireTicketScope(c.env,actor.id,actor.projectId,conversation.id);const access=await memberAccess(c.env.DB,actor.projectId,actor.id);return c.json({data:{...await workflowTicketData(c.env,actor.projectId,conversation.id,actor.id),permissions:{manage:!!access?.permissions.has('conversations.manage'),reply:!!access?.permissions.has('conversations.reply')}}})})
workflowScheduleRoutes.post(`${prefix}/workflow-schedules`,async c=>{
 const actor=await scope(c) as Actor,b=object(await c.req.json()),now=workflowNow(c.env),definition=scheduleDefinition(b,now),guard=await ticketAuthority(c.env,actor,{sessionHash:c.get('sessionHash')},definition.kind==='reply'?'conversations.reply':'conversations.manage',typeof b.conversation_id==='string'?b.conversation_id:undefined)
 if(typeof b.conversation_id!=='string')invalid('Choose a ticket')
 await requireTicketScope(c.env,actor.id,actor.projectId,b.conversation_id)
 const ticket=await c.env.DB.prepare('SELECT c.* FROM conversations c WHERE c.project_id=? AND c.id=? AND c.status_category NOT IN (\'solved\',\'closed\') AND NOT EXISTS(SELECT 1 FROM contact_erasures e WHERE e.project_id=c.project_id AND e.contact_id=c.contact_id)').bind(actor.projectId,b.conversation_id).first<any>();if(!ticket)throw new HTTPException(404)
 for(const [key,column] of [['expected_revision','revision'],['expected_ticket_version','ticket_version'],['expected_last_message_id','last_message_id']])if(b[key]!==undefined&&b[key]!==ticket[column])throw scheduleConflict()
 const dependencyId=await scheduleReferences(c.env,actor.projectId,ticket.id,definition,actor.id)
 const id=crypto.randomUUID(),[result]=await c.env.DB.batch(await scheduleStatements(c.env,actor,ticket,definition,{id,now,guard,dependencyId}))
 if(!result.meta.changes)throw scheduleConflict()
 return c.json({data:await c.env.DB.prepare('SELECT * FROM workflow_schedules WHERE id=?').bind(id).first()},201)
})
workflowScheduleRoutes.patch(`${prefix}/workflow-schedules/:id`,async c=>{
 const actor=await scope(c) as Actor,b=object(await c.req.json()),row=await c.env.DB.prepare('SELECT * FROM workflow_schedules WHERE project_id=? AND id=?').bind(actor.projectId,c.req.param('id')).first<any>();if(!row)throw new HTTPException(404)
 await requireTicketScope(c.env,actor.id,actor.projectId,row.conversation_id)
 if(b.kind!==undefined&&b.kind!==row.kind)invalid('The schedule kind cannot change')
 if(b.conversation_id!==undefined&&b.conversation_id!==row.conversation_id)invalid('The scheduled ticket cannot change')
 if(row.state!=='pending')throw new HTTPException(409,{message:'This schedule has already settled; an uncertain send cannot be replayed'})
 const guard=await ticketAuthority(c.env,actor,{sessionHash:c.get('sessionHash')},row.kind==='reply'?'conversations.reply':'conversations.manage',row.conversation_id),now=workflowNow(c.env)
 if(row.sender_id!==actor.id&&!['owner','admin'].includes(actor.role))throw new HTTPException(403,{message:'Only the sender or a workspace lead can edit this schedule'})
 if(b.action==='cancel'){
  const result=await c.env.DB.prepare(`UPDATE workflow_schedules SET state='cancelled',reason='Cancelled by teammate',updated_at=?,version=version+1 WHERE id=? AND project_id=? AND state='pending' AND version=? AND EXISTS(${guard.sql})`).bind(now,row.id,actor.projectId,row.version,...guard.params).run();if(!result.meta.changes)throw scheduleConflict()
 }else{
  if(await agentScheduled(c.env,row.id))throw new HTTPException(409,{message:AGENT_EDIT})
  const definition=scheduleDefinition(b,now,row),dependencyId=await scheduleReferences(c.env,actor.projectId,row.conversation_id,definition,actor.id)
  const result=await c.env.DB.prepare(`UPDATE workflow_schedules SET due_at=?,timezone=?,body=?,owner_id=?,dependency_id=?,updated_at=?,version=version+1 WHERE id=? AND project_id=? AND state='pending' AND version=? AND EXISTS(${guard.sql}) AND EXISTS(SELECT 1 FROM memberships WHERE project_id=? AND user_id=?) ${dependencyId?`AND EXISTS(SELECT 1 FROM conversations d WHERE d.project_id=workflow_schedules.project_id AND d.id=? AND ${ticketScopeSql('?','d')})`:''}`).bind(definition.due_at,definition.timezone,definition.body,definition.owner_id,dependencyId,now,row.id,actor.projectId,row.version,...guard.params,actor.projectId,definition.owner_id,...(dependencyId?[dependencyId,actor.id]:[])).run();if(!result.meta.changes)throw scheduleConflict()
 }
 return c.json({data:await c.env.DB.prepare('SELECT * FROM workflow_schedules WHERE id=?').bind(row.id).first()})
})

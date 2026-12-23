import type {Env} from '../../platform/env'

/** The operation behind a reply an agent scheduled. It has the schedule's own id. Once the reply is on the ticket the
 * operation is an ordinary reply's, and names the message. */
export const SCHEDULED_REPLY='scheduled_reply'
/** A row `s` of workflow_schedules was written by an agent. */
export const agentScheduleSql=(s:string)=>`EXISTS(SELECT 1 FROM h2h_agent_operations made WHERE made.id=${s}.id AND made.project_id=${s}.project_id)`
/** Who scheduled row `s`, for the team, or null for a teammate. */
export const scheduledBySql=(s:string)=>`(SELECT made.agent_name||' for '||made.sponsor_name FROM h2h_agent_operations made WHERE made.id=${s}.id AND made.project_id=${s}.project_id)`
/** What let an agent's words go out covers those words at that time. Other words are a teammate's own reply. */
export const AGENT_EDIT='An agent scheduled this reply. Cancel it, and schedule your own if it should say something else or go out at another time.'
export const agentScheduled=async(env:Env,id:string)=>!!await env.DB.prepare(`SELECT 1 FROM workflow_schedules s WHERE s.id=? AND ${agentScheduleSql('s')}`).bind(id).first()

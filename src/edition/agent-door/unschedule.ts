import type {Actor,Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {workflowNow} from '../../modules/workflows/clock'

/** Takes back a reply this agent scheduled, while it still waits. Another agent's or a teammate's stays theirs. */
export async function unschedule(env:Env,ctx:ToolContext,actor:Actor,args:{id:string;scheduled_id:string},authority:NativeAgentAuthority){
 const row=await env.DB.prepare(`SELECT s.state,s.version,op.agent_id FROM workflow_schedules s LEFT JOIN h2h_agent_operations op ON op.id=s.id AND op.project_id=s.project_id
  WHERE s.id=? AND s.project_id=? AND s.conversation_id=? AND s.kind='reply'`).bind(args.scheduled_id,actor.projectId,args.id).first<{state:string;version:number;agent_id:string|null}>()
 if(!row)throw new ToolRefusal('not_found',undefined,{reason:'scheduled_id: no scheduled reply on this ticket has this id. Use id from ticket.scheduled_replies in happytohelp.conversations.read'})
 if(row.agent_id!==ctx.agent.id)throw new ToolRefusal('not_yours',undefined,{reason:'You did not schedule this reply, so it is not yours to take back. A teammate can cancel it on the ticket, under Schedules.'})
 if(row.state!=='pending')throw new ToolRefusal('already_settled',undefined,{reason:`This reply no longer waits: it is ${row.state}. Read ticket.scheduled_replies in happytohelp.conversations.read.`})
 const {sql,params}=authority[nativeAgentAuthority]
 const [result]=await env.DB.batch([
  env.DB.prepare(`UPDATE workflow_schedules SET state='cancelled',reason='Taken back by the agent',updated_at=?,version=version+1 WHERE id=? AND project_id=? AND state='pending' AND version=? AND EXISTS(${sql})`).bind(workflowNow(env),args.scheduled_id,actor.projectId,row.version,...params),
  agentOperation(env,authority,'conversation',args.id,{sql:"EXISTS(SELECT 1 FROM workflow_schedules WHERE id=? AND state='cancelled' AND version=?)",params:[args.scheduled_id,row.version+1]},{scheduled_id:args.scheduled_id}),
 ])
 if(!result.meta.changes)throw new ToolRefusal('revision_conflict')
 return {ticket:{id:args.id,scheduled_id:args.scheduled_id,state:'cancelled'}}
}

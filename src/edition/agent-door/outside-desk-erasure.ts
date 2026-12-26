import type {Env} from '../../platform/env'
import {agentErasureStatements} from '../../vendor/agent-base/modules/agent-door/index'
import {contactAgentArtifacts} from './artifacts'

/** The door's copies of what was read from and written to these outside tickets: calls, approvals, reviews, events and their
 * audit. The ids are random and used nowhere else, so nothing of another ticket matches. A request that still waited is closed. */
export async function outsideDoorErasure(env:Env,projectId:string,tickets:readonly string[]):Promise<D1PreparedStatement[]>{
 const values=JSON.stringify(tickets),erasureId=crypto.randomUUID()
 // Most tickets never had a call that names them, and the whole selection costs more than this one question.
 if(!await env.DB.prepare(`SELECT 1 FROM h2h_agent_operations WHERE project_id=?1 AND target_id IN (SELECT value FROM json_each(?2))
  UNION ALL SELECT 1 FROM agent_door_approvals WHERE json_extract(saved,'$.args.id') IN (SELECT value FROM json_each(?2)) LIMIT 1`).bind(projectId,values).first())return []
 return [...await agentErasureStatements({db:env.DB,map:contactAgentArtifacts,subject:{values},secret:String(env.INTEGRATION_ENCRYPTION_KEY??''),
  tombstone:{erasure_id:erasureId,at:new Date().toISOString()},checkpoint:async()=>[]}),
  env.DB.prepare("UPDATE agent_door_approvals SET state='refused' WHERE state='held' AND json_extract(saved,'$.tombstone.erasure_id')=?").bind(erasureId),
  outsideOperationErasure(env,projectId,tickets)]
}

export function outsideOperationErasure(env:Env,projectId:string,tickets:readonly string[]){
 return env.DB.prepare("UPDATE h2h_agent_operations SET target_id='',result_json='{}' WHERE project_id=? AND target_type='outside_ticket' AND target_id IN (SELECT value FROM json_each(?))").bind(projectId,JSON.stringify(tickets))
}

import type {Actor,Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {draftOperationPrefix} from './draft-operation'
import {specialistCandidates} from './specialist-candidates'
import type {DraftWake} from './draft-work'

/** Save the specialist's own words, unchanged, as the sponsor's unsent public
 * reply in the waked conversation. Never overwrites a person's draft or open
 * reply box: the waiting snapshot, the wake and the grant are all re-checked in
 * the write transaction. Returns the operation id, or null when the wake is stale. */
export async function writeSpecialistDraft(env:Env,actor:Actor,authority:NativeAgentAuthority,wake:DraftWake,content:string,sources:readonly string[]):Promise<string|null>{
 const guard=authority[nativeAgentAuthority],id=draftOperationPrefix+guard.ctx.operationId
 const receiptAuthority={[nativeAgentAuthority]:{...guard,operationId:id}}
 const replay=env.DB.prepare(`SELECT 1 FROM h2h_agent_operations WHERE id=? AND project_id=? AND sponsor_id=? AND tool=? AND target_id<>'' AND EXISTS(${guard.sql})`).bind(id,actor.projectId,actor.id,guard.tool,...guard.params)
 if(await replay.first())return id
 if(wake.current&&wake.conversation_id)for await(const {ticket,check} of specialistCandidates(env,actor,guard,wake.conversation_id)){
  const draftId=crypto.randomUUID()
  const admit={sql:`NOT EXISTS(SELECT 1 FROM h2h_agent_operations WHERE id=?) AND EXISTS(${guard.sql}) AND EXISTS(${check.sql})
   AND EXISTS(SELECT 1 FROM h2h_draft_work_wakes WHERE wake_key=? AND current=1 AND conversation_id=? AND grant_id=?)`,
   params:[id,...guard.params,...check.params,wake.wake_key,ticket.id,wake.grant_id]}
  const result=await env.DB.batch([
   agentOperation(env,receiptAuthority,'conversation',ticket.id,admit,{draft_id:draftId,sources}),
   env.DB.prepare(`INSERT INTO macro_drafts(project_id,conversation_id,actor_id,usage_id,draft_id,content,reply_type,unresolved_json,media_ids_json,updated_at)
    SELECT ?,?,?,NULL,?,?,'public','[]','[]',? WHERE changes()=1`).bind(actor.projectId,ticket.id,actor.id,draftId,content,Date.now()),
  ])
  if(result.at(-1)!.meta.changes||await replay.first())return id
 }
 // A stale wake is a replayable zero. Retire it so the next generation is offered.
 await env.DB.prepare(`UPDATE h2h_draft_work_wakes SET current=0
  WHERE wake_key=? AND current=1 AND EXISTS(${guard.sql})`).bind(wake.wake_key,...guard.params).run()
 return null
}

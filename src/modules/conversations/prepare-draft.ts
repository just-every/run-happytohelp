import type {Actor,Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {draftOperationPrefix} from './draft-operation'
import {draftCandidates} from './draft-candidates'
import type {DraftWake} from './draft-work'

export async function prepareDraft(env:Env,actor:Actor,authority:NativeAgentAuthority,wake:DraftWake|null):Promise<string|null>{
 const guard=authority[nativeAgentAuthority],id=draftOperationPrefix+guard.ctx.operationId
 const receiptAuthority={[nativeAgentAuthority]:{...guard,operationId:id}}
 const replay=env.DB.prepare(`SELECT 1 FROM h2h_agent_operations WHERE id=? AND project_id=? AND sponsor_id=? AND tool=? AND target_id<>'' AND EXISTS(${guard.sql})`).bind(id,actor.projectId,actor.id,guard.tool,...guard.params)
 if(await replay.first())return id
 if(wake && (!wake.current||!wake.conversation_id))return null
 for await(const {ticket,reply,check} of draftCandidates(env,actor,guard,wake?.conversation_id??undefined)){
   const now=Date.now(),draftId=crypto.randomUUID()
   // One native attribution row admits the operation. Every following insert
   // depends on the immediately preceding insert in the same transaction.
   const admit={sql:`NOT EXISTS(SELECT 1 FROM h2h_agent_operations WHERE id=?) AND EXISTS(${guard.sql})
    AND EXISTS(${check.sql})
    ${wake?'AND EXISTS(SELECT 1 FROM h2h_draft_work_wakes WHERE wake_key=? AND current=1 AND conversation_id=? AND grant_id=?)':''}`,
    params:[id,...guard.params,...check.params,...(wake?[wake.wake_key,ticket.id,wake.grant_id]:[])]}
   const result=await env.DB.batch([
    agentOperation(env,receiptAuthority,'conversation',ticket.id,admit,{draft_id:draftId}),
    ...(reply.source?[env.DB.prepare(`INSERT INTO macro_usage(id,project_id,macro_id,version,conversation_id,actor_id,command_id,created_at)
     SELECT ?,?,?,?,?,?,?,? WHERE changes()=1`).bind(draftId,actor.projectId,reply.source.id,reply.source.version,ticket.id,actor.id,id,now)]:[]),
    env.DB.prepare(`INSERT INTO macro_drafts(project_id,conversation_id,actor_id,usage_id,draft_id,content,reply_type,unresolved_json,media_ids_json,updated_at)
     SELECT ?,?,?,?,?,?,'public','[]','[]',? WHERE changes()=1`)
     .bind(actor.projectId,ticket.id,actor.id,reply.source?draftId:null,reply.source?null:draftId,reply.content,now),
   ])
   if(result.at(-1)!.meta.changes||await replay.first())return id
 }
 // A zero is replayable too. If this generation was still current, advance it
 // before reporting zero so a later eligibility change can be drained.
 if(wake)await env.DB.prepare(`UPDATE h2h_draft_work_wakes SET current=0
  WHERE wake_key=? AND current=1 AND EXISTS(${guard.sql})`).bind(wake.wake_key,...guard.params).run()
 return null
}

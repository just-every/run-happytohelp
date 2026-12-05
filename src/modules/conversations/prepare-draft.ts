import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {ticketScopeSql} from '../access/ticket-scope'
import {realContactSql} from '../customers/no-requester'
import {writableConversationSql} from '../conversation-actions/merge-read'
import {livePortalContact} from '../portal/identity'
import {aiHeldSql} from '../management/ai-held'
import {readMacro} from '../macros/store'
import {draftReplySources,matchDraftReply} from './draft-reply-match'

interface WaitingTicket {
 id:string
 contact_id:string
 brand_id:string|null
 revision:number
 ticket_version:number
 last_message_id:string
 content:string
}

const eligibleTicket=`FROM conversations c
 JOIN messages m ON m.id=c.last_message_id AND m.project_id=c.project_id AND m.conversation_id=c.id
 JOIN contacts ct ON ct.id=c.contact_id AND ct.project_id=c.project_id
 WHERE c.project_id=? AND ${ticketScopeSql('?')}
 AND c.resolved_at IS NULL AND c.status_category IN ('new','open') AND ${writableConversationSql()}
 AND m.actor_role='contact' AND m.actor_id=ct.id AND c.requester_id=ct.id AND m.erased_at IS NULL AND length(trim(m.content))>0
 AND ${livePortalContact('ct')} AND ${realContactSql('ct')}
 AND NOT EXISTS(SELECT 1 FROM move_in_message_sources imported WHERE imported.message_id=m.id)
 AND NOT ${aiHeldSql('EXISTS(SELECT 1 FROM conversation_ai ai WHERE ai.conversation_id=c.id AND ai.ai_id IS NOT NULL)')}
 AND NOT EXISTS(SELECT 1 FROM workflow_schedules s WHERE s.project_id=c.project_id AND s.conversation_id=c.id AND s.state IN ('pending','sending'))
 AND NOT EXISTS(SELECT 1 FROM macro_drafts d WHERE d.project_id=c.project_id AND d.conversation_id=c.id)`

export async function prepareDraft(env:Env,actor:Actor,authority:NativeAgentAuthority):Promise<0|1>{
 const guard=authority[nativeAgentAuthority]
 const usageId='agent-draft:'+guard.ctx.operationId
 const replay=env.DB.prepare(`SELECT 1 FROM macro_usage WHERE id=? AND project_id=? AND actor_id=? AND EXISTS(${guard.sql})`).bind(usageId,actor.projectId,actor.id,...guard.params)
 if(await replay.first())return 1
 const sources=await draftReplySources(env,actor)
 if(!sources.length)return 0
 const pageSize=32
 for(let offset=0;;offset+=pageSize){
  const tickets=await env.DB.prepare(`SELECT c.id,c.contact_id,c.brand_id,c.revision,c.ticket_version,c.last_message_id,m.content
   ${eligibleTicket} AND EXISTS(${guard.sql})
   ORDER BY CASE c.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
   m.created_at,c.id LIMIT ? OFFSET ?`).bind(actor.projectId,actor.id,...guard.params,pageSize,offset).all<WaitingTicket>()
  for(const ticket of tickets.results){
   const brand=ticket.brand_id??actor.projectId,source=matchDraftReply(ticket.content,brand,sources)
   if(!source)continue
   let macro
   try{macro=await readMacro(env,actor,source.id,brand)}
   catch(error){if(error instanceof HTTPException&&[403,404].includes(error.status))continue;throw error}
   if(macro.row.version!==source.version)continue
   const now=Date.now()
   // The usage row is the claim. Its SELECT rechecks tenant, scope, both
   // versions, the requester and every person's composer slot inside the batch.
   const result=await env.DB.batch([
    env.DB.prepare(`INSERT INTO macro_usage(id,project_id,macro_id,version,conversation_id,actor_id,command_id,created_at)
     SELECT ?,c.project_id,?,?,c.id,?,?,? ${eligibleTicket}
     AND c.id=? AND c.revision=? AND c.ticket_version=? AND c.last_message_id=? AND m.content=? AND c.contact_id=? AND c.brand_id IS ?
     AND EXISTS(${macro.guard.sql}) AND EXISTS(${guard.sql})
     AND NOT EXISTS(SELECT 1 FROM macro_usage WHERE id=?)`)
     .bind(usageId,source.id,source.version,actor.id,usageId,now,actor.projectId,actor.id,ticket.id,ticket.revision,ticket.ticket_version,
      ticket.last_message_id,ticket.content,ticket.contact_id,ticket.brand_id,...macro.guard.params,...guard.params,usageId),
    env.DB.prepare(`INSERT INTO macro_drafts(project_id,conversation_id,actor_id,usage_id,content,reply_type,unresolved_json,media_ids_json,updated_at)
     SELECT u.project_id,u.conversation_id,u.actor_id,u.id,v.content,'public','[]','[]',u.created_at FROM macro_usage u
     JOIN macro_versions v ON v.project_id=u.project_id AND v.macro_id=u.macro_id AND v.version=u.version
     WHERE u.id=? AND changes()=1`).bind(usageId),
    agentOperation(env,authority,'conversation',ticket.id,{sql:'changes()=1',params:[]},{draft_id:usageId}),
   ])
   if(result[1].meta.changes||await replay.first())return 1
   return 0
  }
  if(tickets.results.length<pageSize)return 0
 }
}

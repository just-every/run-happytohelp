import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {ticketScopeSql} from '../access/ticket-scope'
import {realContactSql} from '../customers/no-requester'
import {writableConversationSql} from '../conversation-actions/merge-read'
import {livePortalContact} from '../portal/identity'
import {readMacro} from '../macros/store'
import {actionableRequest,draftReplySources,matchDraftReply,standaloneReply} from './draft-reply-match'
import {draftOperationPrefix} from './draft-operation'
import {clarificationFor,missingDetailSql} from './draft-clarification'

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
 WHERE c.project_id=?
 AND c.resolved_at IS NULL AND c.status_category IN ('new','open') AND ${writableConversationSql()}
 AND m.actor_role='contact' AND m.actor_id=ct.id AND c.requester_id=ct.id AND m.erased_at IS NULL AND length(trim(m.content))>0
 AND ${livePortalContact('ct')} AND ${realContactSql('ct')}
 AND NOT EXISTS(SELECT 1 FROM move_in_conversations imported JOIN move_in_message_sources source ON source.message_id=m.id
  WHERE imported.conversation_id=c.id AND imported.project_id=c.project_id AND imported.source_state='spam')
 AND NOT EXISTS(SELECT 1 FROM workflow_schedules s WHERE s.project_id=c.project_id AND s.conversation_id=c.id AND s.state IN ('pending','sending'))
 AND NOT EXISTS(SELECT 1 FROM reply_draft_editors editor JOIN sessions s ON s.token_hash=editor.session_hash
  WHERE editor.project_id=c.project_id AND editor.conversation_id=c.id AND s.actor_id=editor.actor_id
  AND s.revoked_at IS NULL AND s.expires_at>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER))
 AND NOT EXISTS(SELECT 1 FROM macro_drafts d WHERE d.project_id=c.project_id AND d.conversation_id=c.id)
 AND ${ticketScopeSql('?','c','c.group_id',false)}`

async function compose(env:Env,actor:Actor,ticket:WaitingTicket,sources:Awaited<ReturnType<typeof draftReplySources>>){
 if(!actionableRequest(ticket.content))return null
 const brand=ticket.brand_id??actor.projectId,source=matchDraftReply(ticket.content,brand,sources)
 if(source){
  try{
   const {row,guard}=await readMacro(env,actor,source.id,brand)
   if(row.version===source.version&&row.title===source.title&&standaloneReply(row.content))return {
    source,content:String(row.content),
    sql:`EXISTS(${guard.sql}) AND EXISTS(SELECT 1 FROM macro_versions v WHERE v.project_id=c.project_id
     AND v.macro_id=? AND v.version=? AND v.content=? AND v.title=? AND v.actions_json=? AND v.scope_json=?)`,
    params:[...guard.params,source.id,source.version,row.content,row.title,row.actions_json,row.scope_json],
   }
  }catch(error){if(!(error instanceof HTTPException)||![403,404].includes(error.status))throw error}
 }
 const clarification=clarificationFor(ticket.content)
 return clarification?{source:null,content:clarification.content,sql:missingDetailSql,params:[JSON.stringify(clarification.detail)]}:null
}

export async function prepareDraft(env:Env,actor:Actor,authority:NativeAgentAuthority):Promise<string|null>{
 const guard=authority[nativeAgentAuthority],id=draftOperationPrefix+guard.ctx.operationId
 const receiptAuthority={[nativeAgentAuthority]:{...guard,operationId:id}}
 const replay=env.DB.prepare(`SELECT 1 FROM h2h_agent_operations WHERE id=? AND project_id=? AND sponsor_id=? AND tool=? AND target_id<>'' AND EXISTS(${guard.sql})`).bind(id,actor.projectId,actor.id,guard.tool,...guard.params)
 if(await replay.first())return id
 const sources=await draftReplySources(env,actor),pageSize=32
 for(let offset=0;;offset+=pageSize){
  const tickets=await env.DB.prepare(`SELECT c.id,c.contact_id,c.brand_id,c.revision,c.ticket_version,c.last_message_id,m.content
   ${eligibleTicket} AND EXISTS(${guard.sql})
   ORDER BY CASE c.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
   m.created_at,c.id LIMIT ? OFFSET ?`).bind(actor.projectId,actor.id,...guard.params,pageSize,offset).all<WaitingTicket>()
  for(const ticket of tickets.results){
   const reply=await compose(env,actor,ticket,sources)
   if(!reply)continue
   const now=Date.now(),draftId=crypto.randomUUID()
   // One native attribution row admits the operation. Every following insert
   // depends on the immediately preceding insert in the same transaction.
   const admit={sql:`NOT EXISTS(SELECT 1 FROM h2h_agent_operations WHERE id=?) AND EXISTS(${guard.sql})
    AND EXISTS(SELECT 1 ${eligibleTicket}
     AND c.id=? AND c.revision=? AND c.ticket_version=? AND c.last_message_id=? AND m.content=? AND c.contact_id=? AND c.brand_id IS ?
     AND ${reply.sql})`,
    params:[id,...guard.params,actor.projectId,actor.id,ticket.id,ticket.revision,ticket.ticket_version,ticket.last_message_id,ticket.content,ticket.contact_id,ticket.brand_id,...reply.params]}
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
  if(tickets.results.length<pageSize)return null
 }
}

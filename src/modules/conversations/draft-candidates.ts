import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import type {SqlGuard} from '../../platform/integration-authority'
import {ticketScopeSql} from '../access/ticket-scope'
import {realContactSql} from '../customers/no-requester'
import {writableConversationSql} from '../conversation-actions/merge-read'
import {livePortalContact} from '../portal/identity'
import {readMacro} from '../macros/store'
import {actionableRequest,draftReplySources,matchDraftReply,standaloneReply} from './draft-reply-match'
import {clarificationFor,missingDetailSql} from './draft-clarification'

/** Every page evaluates the whole waiting set before it sorts, so a poll costs one evaluation per page. */
export const candidatePageSize=500

export interface WaitingTicket {
 id:string
 contact_id:string
 brand_id:string|null
 revision:number
 ticket_version:number
 created_at:number
 last_message_id:string
 request_message_id:string
 content:string
}

// Workspace notices leave the current request unanswered. Look behind a
// notice by message revision, then check who authored the resulting turn.
// CROSS JOIN fixes the order: open tickets from the status-queue index, then their messages. Left free, SQLite
// starts from every contact-authored message in the workspace and a poll reads its whole history.
export const eligibleTicket=`FROM conversations c
 CROSS JOIN messages latest ON latest.id=c.last_message_id AND latest.project_id=c.project_id AND latest.conversation_id=c.id
 CROSS JOIN messages m ON m.id=CASE WHEN latest.actor_role='system' THEN (
  SELECT prior.id FROM messages prior WHERE prior.project_id=c.project_id AND prior.conversation_id=c.id
   AND prior.revision<latest.revision AND prior.actor_role<>'system' ORDER BY prior.revision DESC LIMIT 1
 ) ELSE latest.id END AND m.project_id=c.project_id AND m.conversation_id=c.id
 CROSS JOIN contacts ct ON ct.id=c.contact_id AND ct.project_id=c.project_id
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

// Both the signal and the composer evaluate this final condition. It includes
// transcript-wide clarification suitability and live access to any saved reply.
export async function* draftCandidates(env:Env,actor:Actor,guard?:SqlGuard,conversationId?:string){
 const target=conversationId===undefined?'':'AND c.id=?'
 const targetParams=conversationId===undefined?[]:[conversationId]
 const sources=await draftReplySources(env,actor),pageSize=candidatePageSize
 for(let offset=0;;offset+=pageSize){
  const tickets=await env.DB.prepare(`SELECT c.id,c.contact_id,c.brand_id,c.revision,c.ticket_version,c.last_message_id,m.id AS request_message_id,m.content,m.created_at
   ${eligibleTicket} ${target} ${guard?`AND EXISTS(${guard.sql})`:''}
   ORDER BY CASE c.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
   m.created_at,c.id LIMIT ? OFFSET ?`).bind(actor.projectId,actor.id,...targetParams,...(guard?.params??[]),pageSize,offset).all<WaitingTicket>()
  for(const ticket of tickets.results){
   const reply=await compose(env,actor,ticket,sources)
   if(!reply)continue
   const check={
    sql:`SELECT 1 ${eligibleTicket}
     AND (c.id,c.revision,c.ticket_version,c.last_message_id,m.id,m.created_at,m.content,c.contact_id,c.brand_id) IS (?,?,?,?,?,?,?,?,?)
     AND ${reply.sql}`,
    params:[actor.projectId,actor.id,ticket.id,ticket.revision,ticket.ticket_version,ticket.last_message_id,ticket.request_message_id,ticket.created_at,ticket.content,ticket.contact_id,ticket.brand_id,...reply.params],
   }
   yield {ticket,reply,check}
  }
  if(tickets.results.length<pageSize)return
 }
}

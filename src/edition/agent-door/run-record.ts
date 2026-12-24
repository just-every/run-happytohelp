import type {Env} from '../../platform/env'
import {REPLY_TOOL,START_TOOL} from '../../platform/agent-message-tools'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {SCHEDULED_REPLY} from '../../modules/workflows/schedule-agent'
import {committedReplyMailStatus} from './reply-mail-status'

/** What HappyToHelp's own records say of a sending or publishing whose run never reported back: what it stored, 'nothing' where the
 * store shows that it stored nothing, or null where it cannot tell. Each act is stored in one commit with its receipt, and that commit
 * asks whether the owner's yes is still this run's. Nothing is written here, and nobody's permission of now is asked: the owner's
 * request says what became of it, also after the agent's access ended. */
export type RunRecord=(env:Env,projectId:string,operationId:string,args:Record<string,unknown>,since:number)=>Promise<{operation:string;result:Record<string,unknown>}|'nothing'|null>

const instant=(at:number)=>new Date(at).toISOString()
export const replyRecord:RunRecord=async(env,projectId,operationId,args,since)=>{
 const id=String(args.id),tickets='SELECT ?2 UNION ALL SELECT f.conversation_id FROM ticket_followups f WHERE f.project_id=?1 AND f.original_id=?2'
 const [messages,schedules,ticket]=await env.DB.batch<Record<string,any>>([
  env.DB.prepare(`SELECT m.id,m.conversation_id,m.revision,op.id operation,EXISTS(SELECT 1 FROM conversation_outbox o WHERE o.project_id=m.project_id AND o.conversation_id=m.conversation_id AND o.message_id=m.id AND o.delivered_at IS NULL) waits
   FROM messages m JOIN h2h_agent_operations op ON op.project_id=m.project_id AND op.target_type='conversation' AND op.target_id=m.conversation_id AND op.tool=?4 AND json_extract(op.result_json,'$.message_id')=m.id
   WHERE m.project_id=?1 AND m.conversation_id IN (${tickets}) AND m.local_id=?3`).bind(projectId,id,'agent-door:'+operationId,REPLY_TOOL),
  // Until it goes out, the receipt of a scheduled reply also keeps the access it was scheduled under, by which an earlier version is found.
  env.DB.prepare(`SELECT s.id,s.due_at,s.state FROM h2h_agent_operations op JOIN workflow_schedules s ON s.id=op.id AND s.project_id=op.project_id
   WHERE op.project_id=?1 AND op.target_type IN ('conversation','${SCHEDULED_REPLY}') AND op.target_id=?2 AND op.tool=?4
    AND (json_extract(op.result_json,'$.decision_id')=?3 OR json_extract(json_extract(op.result_json,'$.access'),'$.operationId')=?3)`).bind(projectId,id,operationId,REPLY_TOOL),
  // An erasure empties messages and receipts too, so after one an empty record says nothing.
  env.DB.prepare(`SELECT 1 FROM conversations c WHERE c.id=?2 AND c.project_id=?1 AND ${contactAvailableSql()}
   AND NOT EXISTS(SELECT 1 FROM messages m WHERE m.project_id=?1 AND m.conversation_id IN (${tickets}) AND m.erased_at>=?3)`).bind(projectId,id,since-60000),
 ])
 const [message]=messages!.results,[scheduled]=schedules!.results
 if(message)return {operation:message.operation,result:{message:{id:message.id,conversation_id:message.conversation_id,revision:message.revision,
  effects:message.waits?'pending':'processed',email_status:await committedReplyMailStatus(env,projectId,message.id)}}}
 if(scheduled)return {operation:scheduled.id,result:{scheduled:{id:scheduled.id,conversation_id:id,send_at:instant(scheduled.due_at),state:scheduled.state==='pending'?'waiting':scheduled.state,
  note:'It was scheduled. Do not send it again. Read the ticket: ticket.scheduled_replies says whether it was sent and, if not, why.'}}}
 return ticket!.results.length?'nothing':null
}

export const publicationRecord:RunRecord=async(env,projectId,operationId,args)=>{
 const row=await env.DB.prepare(`SELECT id FROM h2h_agent_operations WHERE project_id=? AND target_type='article' AND target_id=? AND tool='happytohelp.articles.publish' AND json_extract(result_json,'$.decision_id')=?`)
  .bind(projectId,args.id,operationId).first<{id:string}>()
 return row?{operation:row.id,result:{article:{id:args.id,status:'published'}}}:'nothing'
}

/** Each person of a started conversation is stored alone. Only all of them, or nobody, is an answer. */
export const startRecord:RunRecord=async(env,projectId,operationId,args,since)=>{
 const {results}=await env.DB.prepare(`SELECT op.id operation,m.id message_id,m.conversation_id,m.local_id,m.erased_at,ct.id,ct.email FROM h2h_agent_operations op
   JOIN messages m ON m.id=json_extract(op.result_json,'$.message_id') AND m.project_id=op.project_id JOIN conversations c ON c.id=m.conversation_id LEFT JOIN contacts ct ON ct.id=c.contact_id
  WHERE op.project_id=? AND op.target_type='conversation' AND op.tool=? AND op.at>=? ORDER BY op.rowid`).bind(projectId,START_TOOL,since-60000)
  .all<{operation:string;message_id:string;conversation_id:string;local_id:string;erased_at:number|null;id:string|null;email:string|null}>()
 const own=results.filter(row=>row.local_id.startsWith(`agent-door:${operationId}:`))
 if(!own.length)return results.some(row=>row.erased_at)?null:'nothing'
 const asked=(args.people??[(args.new_person as {email:string}).email]) as string[]
 const started=own.flatMap(({id,email,conversation_id,message_id})=>{
  const person=asked.find(entry=>entry.trim()===id)??asked.find(entry=>entry.trim().toLowerCase()===email?.toLowerCase())??(asked.length===1?asked[0]:undefined)
  return id&&person?[{person,id,conversation_id,message_id}]:[]
 })
 return started.length===asked.length?{operation:own[0]!.operation,result:{started,skipped:[],delivery:'Queued for email. Read this operation with happytohelp.operations.read to see who got it.'}}:null
}

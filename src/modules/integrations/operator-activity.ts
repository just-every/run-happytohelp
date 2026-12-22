import {ticketScopeSql} from '../access/ticket-scope'
import type {Env} from '../../platform/env'
import {cronRoom} from '../../platform/cron-budget'
import {contactAvailableSql} from '../conversations/contact-privacy'
import {isAutomaticInboundEmail} from './inbound-origin'
import {customerAiSql} from '../ai-support/reply-mode'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {mailNotSentSql} from './message-mail-status'

const agentActiveMs=7*24*60*60*1000,agentAnswersWithinMs=60*60*1000
/** Nothing here tells the owner that a reply waits for a yes, so it keeps their mail back for a day at most. */
const heldQuietMs=24*60*60*1000
/** An activity row nobody waits on: a connected agent's later answer went out, or the mail was automatic.
 * An answer whose email failed leaves the customer waiting. */
export const settledActivitySql=(activity:string)=>`(EXISTS(SELECT 1 FROM messages answer JOIN message_authorship author ON author.message_id=answer.id AND author.source_kind='business-agent'
  WHERE answer.project_id=${activity}.project_id AND answer.conversation_id=${activity}.conversation_id AND answer.revision>${activity}.revision AND NOT ${mailNotSentSql('answer.id')})
 OR EXISTS(SELECT 1 FROM messages asked JOIN inbound_emails ie ON ie.project_id=asked.project_id AND ie.conversation_id=asked.conversation_id AND (ie.message_id=asked.id OR ie.local_id=asked.local_id)
  WHERE asked.id=${activity}.message_id AND ie.automatic=1))`

/** Operator activity is grouped after 60 seconds without transcript activity.
 * Reads are revision frontiers per recipient. Assignment-mail preferences do not
 * control unread mail. AI-owned conversations stay with the AI. Where a connected
 * agent has answered customers in the last seven days it gets an hour first, and a
 * reply it holds for approval keeps the message back until that is decided or ends,
 * or until the customer has waited a day. */
export async function queueOperatorActivity(env:Env,message:any,projectId:string){
 if(await isAutomaticInboundEmail(env,projectId,message))return {state:'automatic'}
 await env.DB.prepare(`INSERT OR IGNORE INTO operator_notification_activity(message_id,project_id,conversation_id,revision)
 SELECT m.id,m.project_id,m.conversation_id,m.revision FROM messages m JOIN conversations c ON c.id=m.conversation_id AND c.project_id=m.project_id
 WHERE m.id=? AND m.project_id=? AND m.actor_role='contact' AND ${contactAvailableSql()}`)
 .bind(message.id,projectId).run()
 return {state:'queued'}
}

export async function batchOperatorActivity(env:Env,now:number,projectId?:string,conversationId?:string){
 if(!await env.DB.prepare('SELECT 1 FROM operator_notification_activity WHERE batch_id IS NULL LIMIT 1').first())return
 const rows=await env.DB.prepare(`WITH held AS MATERIALIZED (
  SELECT json_extract(saved,'$.args.id') id FROM agent_door_approvals WHERE state='pending' AND json_extract(saved,'$.tool')=? AND json_extract(saved,'$.expires_at')>?),
 answering AS MATERIALIZED (SELECT DISTINCT project_id FROM h2h_agent_operations WHERE tool=? AND at>?),
 quiet AS (SELECT a.project_id,a.conversation_id,a.revision,${settledActivitySql('a')} settled,
   a.project_id NOT IN (SELECT project_id FROM answering) OR asked.created_at<=? due
  FROM operator_notification_activity a JOIN messages asked ON asked.id=a.message_id
  JOIN conversations c ON c.id=a.conversation_id AND c.project_id=a.project_id
  WHERE a.batch_id IS NULL AND c.updated_at<=? AND NOT EXISTS(SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.created_at>?)
  AND (a.conversation_id NOT IN (SELECT id FROM held WHERE id IS NOT NULL) OR asked.created_at<=?)
  ${projectId?'AND a.project_id=?':''} ${conversationId?'AND a.conversation_id=?':''})
 SELECT project_id,conversation_id,MAX(due AND NOT settled) due FROM quiet WHERE settled OR due
 GROUP BY project_id,conversation_id ORDER BY MIN(revision) LIMIT 25`)
 .bind(REPLY_TOOL,new Date(now).toISOString(),REPLY_TOOL,now-agentActiveMs,now-agentAnswersWithinMs,now-60000,now-60000,now-heldQuietMs,...(projectId?[projectId]:[]),...(conversationId?[conversationId]:[]))
 .all<{project_id:string;conversation_id:string;due:number}>()
 for(const row of rows.results){
  if(!cronRoom(env,2))break
  const batch=crypto.randomUUID()
  // The transaction claims at most 100 messages and snapshots the eligible
  // recipients together. Concurrent schedulers can never claim the same message.
  // A settled message is claimed without a notice.
  await env.DB.batch([
   env.DB.prepare(`UPDATE operator_notification_activity SET batch_id=? WHERE message_id IN (
    SELECT a.message_id FROM operator_notification_activity a JOIN conversations c ON c.id=a.conversation_id AND c.project_id=a.project_id
    WHERE a.batch_id IS NULL AND a.project_id=? AND a.conversation_id=? AND c.updated_at<=?
    AND NOT EXISTS(SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.created_at>?)
    AND (?=1 OR ${settledActivitySql('a')})
    ORDER BY a.revision LIMIT 100)`)
    .bind(batch,row.project_id,row.conversation_id,now-60000,now-60000,row.due),
   env.DB.prepare(`INSERT OR IGNORE INTO operator_notifications(id,project_id,conversation_id,user_id,kind,batch_id,through_revision,created_at)
    SELECT 'unread:'||?||':'||m.user_id,c.project_id,c.id,m.user_id,'unread',?,MAX(a.revision),?
    FROM conversations c JOIN operator_notification_activity a ON a.conversation_id=c.id AND a.project_id=c.project_id AND a.batch_id=?
    JOIN memberships m ON m.project_id=c.project_id
    LEFT JOIN user_project_preferences p ON p.project_id=m.project_id AND p.user_id=m.user_id
    LEFT JOIN conversation_reads r ON r.conversation_id=c.id AND r.user_id=m.user_id
    WHERE c.id=? AND c.project_id=? AND c.resolved_at IS NULL AND ${contactAvailableSql()} AND ${ticketScopeSql('m.user_id')}
    AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=c.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)
    AND (c.assigned_to=m.user_id OR (c.assigned_to IS NULL AND p.is_notified_on_unassigned_activity=1
     AND NOT (EXISTS(SELECT 1 FROM conversation_ai ai WHERE ai.conversation_id=c.id AND ai.ai_id IS NOT NULL) AND ${customerAiSql('c.project_id')})))
    AND a.revision>coalesce(r.revision,0) AND NOT ${settledActivitySql('a')} GROUP BY c.id,m.user_id`)
    .bind(batch,batch,now,batch,row.conversation_id,row.project_id)
  ])
 }
}

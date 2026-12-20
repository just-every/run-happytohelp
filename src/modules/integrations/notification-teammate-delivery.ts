import {ticketReference} from '../tickets/reference'
import type {Env} from '../../platform/env'
import {cronRoom} from '../../platform/cron-budget'
import {ticketScopeSql} from '../access/ticket-scope'
import {notificationTicketSql} from './triggers/eligibility'
import {deliverNotification,loopSuppressionHeaders} from './notification-delivery'
import {emailConfigured} from './email'
import {recipientReplyAddress} from './email-reply-address'
import {notificationLabels} from './notification-kinds'
type Notice={id:string;project_id:string;conversation_id:string;user_id:string;kind:string;email:number;email_address:string}
/** Claim into uncertainty before any provider work. A process lost after this
 * commit leaves a visible outcome and cannot cause an automatic replay. */
export async function deliverTeammateNotice(env:Env,row:Notice){
 const relation=row.kind==='assignment'?'c.assigned_to=?':row.kind==='group'?`c.assigned_to IS NULL AND EXISTS(SELECT 1 FROM ticket_group_members gm WHERE gm.project_id=c.project_id AND gm.group_id=c.group_id AND gm.user_id=?)`:row.kind==='follower'?`EXISTS(SELECT 1 FROM conversation_followers f WHERE f.conversation_id=c.id AND f.user_id=?)`:'1'
 const relationArgs=relation==='1'?[]:[row.user_id]
 // The captured destination belongs to this event. Decide and consume the
 // pending row atomically, even when a profile or preference just changed.
 const claim=await env.DB.prepare(`UPDATE notification_inbox SET state=CASE WHEN email=1 AND email_address=?
  AND EXISTS(SELECT 1 FROM memberships m JOIN users u ON u.id=m.user_id
   LEFT JOIN notification_preferences p ON p.project_id=m.project_id AND p.user_id=m.user_id AND p.kind=notification_inbox.kind
   LEFT JOIN user_settings s ON s.user_id=m.user_id LEFT JOIN email_settings e ON e.project_id=m.project_id
   WHERE m.project_id=notification_inbox.project_id AND m.user_id=notification_inbox.user_id
    AND u.email=notification_inbox.email_address AND coalesce(e.is_enabled,1)=1
    AND coalesce(p.email,CASE WHEN notification_inbox.kind='assignment' THEN s.is_notifiable_on_conversation_assignment END,1)=1)
  AND EXISTS(SELECT 1 FROM (${notificationTicketSql}) c WHERE ${relation} AND ${ticketScopeSql('?')})
  THEN ? ELSE 'complete' END
  WHERE id=? AND project_id=? AND conversation_id=? AND user_id=? AND kind=? AND state IN ('pending','awaiting_provider')
  RETURNING state,(SELECT inbound_address FROM email_settings WHERE project_id=?) inbound_address`)
 .bind(row.email_address,row.conversation_id,row.project_id,...relationArgs,row.user_id,emailConfigured(env)?'uncertain':'awaiting_provider',
  row.id,row.project_id,row.conversation_id,row.user_id,row.kind,row.project_id).first<{state:string;inbound_address:string|null}>()
 if(claim?.state!=='uncertain')return
 let state='uncertain'
 try{
  const url=typeof env.APP_ORIGIN==='string'?new URL(`/projects/${encodeURIComponent(row.project_id)}/conversations/${encodeURIComponent(row.conversation_id)}`,env.APP_ORIGIN).href:''
  const replyTo=claim.inbound_address?await recipientReplyAddress(env,claim.inbound_address,row.project_id,row.conversation_id,row.email_address):undefined
  const outcome=await deliverNotification(env,{projectId:row.project_id,to:row.email_address,subject:`Support ticket ${ticketReference(row.conversation_id)}`,text:`${notificationLabels[row.kind]}${url?'\n\nOpen ticket: '+url:''}`,replyTo,headers:loopSuppressionHeaders({}),idempotencyKey:row.id})
  state=outcome.state==='sending'?'uncertain':outcome.state
 }catch{}
 await env.DB.prepare("UPDATE notification_inbox SET state=? WHERE id=? AND state='uncertain'").bind(state,row.id).run()
}
export async function dispatchPendingTeammateNotifications(env:Env,options:{projectId?:string;conversationId?:string}={}){
 // Provider-blocked mail is dormant until configuration changes. Its inbox entry
 // already exists; it must never occupy the active delivery window every tick.
 const ready=emailConfigured(env)
  ? "INDEXED BY notification_inbox_provider_ready WHERE state IN ('pending','awaiting_provider')"
  : "INDEXED BY notification_inbox_pending WHERE state='pending'"
 const pending=await env.DB.prepare(`SELECT * FROM notification_inbox ${ready} ${options.projectId?'AND project_id=?':''} ${options.conversationId?'AND conversation_id=?':''} ORDER BY created_at,id LIMIT 100`)
 .bind(...(options.projectId?[options.projectId]:[]),...(options.conversationId?[options.conversationId]:[])).all<Notice>()
 // Includes reply-address proof, provider failure bookkeeping and final state.
 let visited=0
 for(const row of pending.results){if(!cronRoom(env,18))break;await deliverTeammateNotice(env,row);visited++}
 return visited<pending.results.length||pending.results.length===100
}

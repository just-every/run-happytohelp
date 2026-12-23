import type {Env} from '../../platform/env'
import {ticketScopeSql} from '../access/ticket-scope'

/** Mail in Suspended that may hold the answer a ticket waits for: it names the ticket and no machine wrote it. */
export const heldAnswerSql=(held:string)=>`${held}.candidate_conversation_id IS NOT NULL AND ${held}.reason NOT IN ('blocked_sender','mail_loop')
 AND NOT EXISTS(SELECT 1 FROM inbound_emails receipt WHERE receipt.project_id=${held}.project_id AND receipt.id=${held}.receipt_id AND receipt.automatic=1)`

/** Tells whoever looks after the ticket that such mail waits: the assignee, or for an unassigned ticket its group and
 * the teammates who chose to hear of unassigned tickets. Once per ticket while mail waits, so more of it makes no noise.
 * Nothing the mail says is repeated: nobody has checked who wrote it. */
export function heldAnswerNotice(env:Env,projectId:string,heldId:string){
 return env.DB.prepare(`INSERT OR IGNORE INTO notification_inbox(id,project_id,conversation_id,user_id,kind,inbox,email,email_address,created_at)
  SELECT 'held-mail:'||held.id||':'||m.user_id,held.project_id,c.id,m.user_id,'held_mail',coalesce(choice.inbox,1),coalesce(choice.email,1),u.email,held.created_at
  FROM suspended_emails held JOIN conversations c ON c.id=held.candidate_conversation_id AND c.project_id=held.project_id
  JOIN memberships m ON m.project_id=c.project_id JOIN users u ON u.id=m.user_id
  LEFT JOIN user_project_preferences p ON p.project_id=m.project_id AND p.user_id=m.user_id
  LEFT JOIN notification_preferences choice ON choice.project_id=m.project_id AND choice.user_id=m.user_id AND choice.kind=CASE WHEN c.assigned_to IS NULL THEN 'group' ELSE 'customer_updated' END
  WHERE held.id=? AND held.project_id=? AND ${heldAnswerSql('held')} AND ${ticketScopeSql('m.user_id')}
  AND (c.assigned_to=m.user_id OR c.assigned_to IS NULL AND (p.is_notified_on_unassigned_activity=1
   OR EXISTS(SELECT 1 FROM ticket_group_members gm WHERE gm.project_id=c.project_id AND gm.group_id=c.group_id AND gm.user_id=m.user_id)))
  AND NOT EXISTS(SELECT 1 FROM suspended_emails earlier WHERE earlier.project_id=held.project_id AND earlier.candidate_conversation_id=held.candidate_conversation_id
   AND earlier.id<>held.id AND earlier.expires_at>held.created_at AND ${heldAnswerSql('earlier')})`).bind(heldId,projectId)
}

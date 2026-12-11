import {abandonedNotificationReason} from './email-send-window'
import {beforeDispatch} from './rer-mail-contract'
import {agentRecipientsChanged} from './notification-recipients'

// Correlated with an authorized messages row (m). The ID range uses the delivery
// primary key for both the original command and its per-recipient siblings.
export const recordedMessageMailSql=`(WITH attempts AS (
 SELECT CASE
   WHEN d.state='failed' AND d.error LIKE 'Outbound notice rate limit%' THEN 'rate_limited'
   WHEN d.state='failed' AND d.error='Requester unavailable or email notices disabled' THEN 'consent_refused'
   WHEN d.state='failed' AND d.error='${agentRecipientsChanged}' THEN 'recipient_changed'
   ELSE d.state END state,
  d.updated_at,d.state='failed' AND d.error='${beforeDispatch}' pre_dispatch,
  d.state IN ('uncertain','failed') AND d.error IS NOT '${beforeDispatch}' AND EXISTS(
   SELECT 1 FROM rer_mail_commands c WHERE c.command_id=d.id AND c.project_id=m.project_id AND c.conversation_id=m.conversation_id
  ) checkable,d.state='uncertain' AND d.error='${abandonedNotificationReason}' abandoned
 FROM email_deliveries d WHERE d.project_id=m.project_id
  AND d.id>='message:'||m.id||':notification' AND d.id<'message:'||m.id||':notification;'
  AND (d.id='message:'||m.id||':notification' OR substr(d.id,1,length('message:'||m.id||':notification:'))='message:'||m.id||':notification:')
 )
 SELECT json_object('state',(SELECT state FROM attempts ORDER BY CASE state
  WHEN 'uncertain' THEN 1 WHEN 'sending' THEN 2 WHEN 'rate_limited' THEN 3
  WHEN 'consent_refused' THEN 4 WHEN 'recipient_changed' THEN 5 WHEN 'failed' THEN 6 ELSE 7 END LIMIT 1),
  'updatedAt',max(updated_at),'abandoned',max(abandoned),'preDispatch',min(CASE WHEN state='failed' THEN coalesce(pre_dispatch,0) ELSE 1 END),'checkable',max(checkable)) FROM attempts HAVING count(*)>0)`

export function recordedMessageMail(value:string|null){
 if(!value)return null
 const {state,updatedAt,abandoned,preDispatch,checkable}=JSON.parse(value) as {state:string;updatedAt:number;abandoned:number|null;preDispatch:number;checkable:number}
 return {state,updatedAt,...(checkable?{checkable:true}:{}),...(state==='failed'&&preDispatch?{reason:beforeDispatch}:{}),...(abandoned?{reason:abandonedNotificationReason}:{})}
}

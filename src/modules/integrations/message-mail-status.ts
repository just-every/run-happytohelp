import {abandonedNotificationReason} from './email-send-window'
import {agentRecipientsChanged} from './notification-recipients'

// Correlated with an authorized messages row (m). The ID range uses the delivery
// primary key for both the original command and its per-recipient siblings.
function mailStatusSql(events:boolean){return `(WITH attempts AS (
 SELECT CASE
   WHEN d.state='failed' AND d.error LIKE 'Outbound notice rate limit%' THEN 'rate_limited'
   WHEN d.state='failed' AND d.error='Requester unavailable or email notices disabled' THEN 'consent_refused'
   WHEN d.state='failed' AND d.error='${agentRecipientsChanged}' THEN 'recipient_changed'
   ELSE d.state END state,
  ${events?'event.state outcome,event.occurred_at,':''}
  d.updated_at,d.state='uncertain' AND d.error='${abandonedNotificationReason}' abandoned
 FROM email_deliveries d
 ${events?`LEFT JOIN resend_reply_events event ON event.event_hash=(
  SELECT e.event_hash FROM resend_reply_events e WHERE e.delivery_id=d.id AND d.state='sent' AND d.recipient<>''
  ORDER BY e.occurred_at DESC,e.state LIMIT 1)`:''}
 WHERE d.project_id=m.project_id
  AND d.id>='message:'||m.id||':notification' AND d.id<'message:'||m.id||':notification;'
  AND (d.id='message:'||m.id||':notification' OR substr(d.id,1,length('message:'||m.id||':notification:'))='message:'||m.id||':notification:')
 )
 SELECT json_object('state',(SELECT state FROM attempts ORDER BY CASE state
  WHEN 'uncertain' THEN 1 WHEN 'sending' THEN 2 WHEN 'rate_limited' THEN 3
  WHEN 'consent_refused' THEN 4 WHEN 'recipient_changed' THEN 5 WHEN 'failed' THEN 6 ELSE 7 END LIMIT 1),
  ${events?`'delivery',CASE WHEN count(outcome)>0 THEN json_object(
   'state',CASE WHEN count(*) FILTER(WHERE outcome='bounced')>0 THEN 'bounced'
    WHEN count(outcome)=count(*) THEN 'delivered' ELSE 'partial' END,
   'updatedAt',max(occurred_at),'delivered',count(*) FILTER(WHERE outcome='delivered'),
   'bounced',count(*) FILTER(WHERE outcome='bounced'),'unconfirmed',count(*)-count(outcome)) END,`:''}
  'updatedAt',max(updated_at),'abandoned',max(abandoned)) FROM attempts HAVING count(*)>0)`}
export const recordedMessageMailSql=mailStatusSql(false)
export const agentMessageMailSql=mailStatusSql(true)

export function recordedMessageMail(value:string|null){
 if(!value)return null
 const {state,updatedAt,abandoned,delivery}=JSON.parse(value) as {state:string;updatedAt:number;abandoned:number|null;delivery?:{state:'delivered'|'bounced'|'partial';updatedAt:number;delivered:number;bounced:number;unconfirmed:number}|null}
 return {state,updatedAt,...(delivery?{delivery}:{}),...(abandoned?{reason:abandonedNotificationReason}:{})}
}

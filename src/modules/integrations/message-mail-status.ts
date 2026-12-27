import {audienceChanged,audienceUnknown,reviewAudience} from './notification-publication'
import {abandonedNotificationReason} from './email-send-window'
import {agentRecipientsChanged} from './notification-recipients'
import {mailChanged} from './email-sender'
import {businessStoppedMail} from './rer-mail-hold'
import {heldMailReasonsSql} from './provider-mail-hold'
import {requesterCopyCte,requesterCopySql,requesterCopy,type RequesterEvidence} from './requester-copy'

/** A copy of the message named by the SQL expression `message` failed or bounced, so its words may not have arrived. */
export const mailNotSentSql=(message:string)=>`EXISTS(SELECT 1 FROM email_deliveries copy WHERE copy.id>='message:'||${message}||':notification' AND copy.id<'message:'||${message}||':notification;'
 AND (copy.state='failed' OR (SELECT e.state FROM resend_reply_events e WHERE e.delivery_id=copy.id ORDER BY e.occurred_at DESC,e.state LIMIT 1)='bounced'))`

/** The provider accepted a copy that has not bounced, whatever became of the others. Somebody may have the words. */
export const mailAcceptedSql=(message:string)=>`EXISTS(SELECT 1 FROM email_deliveries copy WHERE copy.id>='message:'||${message}||':notification' AND copy.id<'message:'||${message}||':notification;'
 AND copy.state='sent' AND (SELECT e.state FROM resend_reply_events e WHERE e.delivery_id=copy.id ORDER BY e.occurred_at DESC,e.state LIMIT 1) IS NOT 'bounced')`

/** Whether a copy of that message arrived is not known, or not yet. The same words sent again could reach somebody twice. */
export const mailUnclearSql=(message:string)=>`EXISTS(SELECT 1 FROM email_deliveries copy WHERE copy.id>='message:'||${message}||':notification' AND copy.id<'message:'||${message}||':notification;'
 AND copy.state IN ('uncertain','sending'))`

// Correlated with an authorized messages row (m). The ID range uses the delivery
// primary key for both the original command and its per-recipient siblings.
function mailStatusSql(events:boolean){return `(WITH attempts AS (
 SELECT CASE
   WHEN d.state='failed' AND d.error LIKE 'Outbound notice rate limit%' THEN 'rate_limited'
   WHEN d.state='failed' AND d.error='Requester unavailable or email notices disabled' THEN 'consent_refused'
   WHEN d.state='failed' AND d.error IN ('${agentRecipientsChanged}','${audienceChanged}') THEN 'recipient_changed'
   WHEN d.state='failed' AND d.error='${audienceUnknown}' THEN 'recipient_unverified'
   WHEN d.state='failed' AND d.error='${mailChanged}' THEN 'mail_changed'
   ELSE d.state END state,
  ${events?'event.state outcome,event.occurred_at,':''}
  CASE WHEN d.id='message:'||m.id||':notification' AND d.state='sent' AND d.recipient<>'' THEN
   (SELECT json_object('route',slot.destination,'sameRequester',slot.contact_id=t.contact_id,
     'current',lower(trim(d.recipient))=lower(trim(coalesce(nullif(json_extract(ct.metadata_json,'$.provided_email'),''),ct.email))))
    FROM notification_delivery_contacts slot JOIN conversations t ON t.id=slot.conversation_id AND t.project_id=slot.project_id
    JOIN contacts ct ON ct.id=slot.contact_id AND ct.project_id=slot.project_id
    WHERE slot.delivery_id=d.id AND slot.message_id=m.id AND slot.project_id=m.project_id AND slot.conversation_id=m.conversation_id)
  END destination,
  d.updated_at,d.state='uncertain' AND d.error='${abandonedNotificationReason}' abandoned,d.state='failed' AND d.error='${businessStoppedMail}' stopped,CASE WHEN d.error IN (${heldMailReasonsSql}) THEN d.error END again,
  d.id='message:'||m.id||':notification' is_primary,d.intent_hash,own.contact_id owner,own.destination route,
  CASE WHEN own.delivery_id IS NULL AND substr(d.id,1,length('message:'||m.id||':notification:contact:'))='message:'||m.id||':notification:contact:'
   THEN substr(d.id,length('message:'||m.id||':notification:contact:')+1) END keyed
 FROM email_deliveries d
 LEFT JOIN notification_delivery_contacts own ON own.delivery_id=d.id AND own.project_id=m.project_id
  AND own.conversation_id=m.conversation_id AND own.message_id=m.id
 ${events?`LEFT JOIN resend_reply_events event ON event.event_hash=(
  SELECT e.event_hash FROM resend_reply_events e WHERE e.delivery_id=d.id AND d.state='sent' AND d.recipient<>''
  ORDER BY e.occurred_at DESC,e.state LIMIT 1)`:''}
 WHERE d.project_id=m.project_id
  AND d.id>='message:'||m.id||':notification' AND d.id<'message:'||m.id||':notification;'
  AND (d.id='message:'||m.id||':notification' OR substr(d.id,1,length('message:'||m.id||':notification:'))='message:'||m.id||':notification:')
 ),${requesterCopyCte(events)}
 SELECT json_object('state',(SELECT state FROM attempts ORDER BY CASE state
  WHEN 'uncertain' THEN 1 WHEN 'sending' THEN 2 WHEN 'rate_limited' THEN 3
  WHEN 'consent_refused' THEN 4 WHEN 'recipient_changed' THEN 5 WHEN 'recipient_unverified' THEN 5 WHEN 'mail_changed' THEN 5 WHEN 'failed' THEN 6 ELSE 7 END LIMIT 1),
  ${events?`'delivery',CASE WHEN count(outcome)>0 THEN json_object(
   'state',CASE WHEN count(*) FILTER(WHERE outcome='bounced')>0 THEN 'bounced'
    WHEN count(outcome)=count(*) THEN 'delivered' ELSE 'partial' END,
   'updatedAt',max(occurred_at),'delivered',count(*) FILTER(WHERE outcome='delivered'),
   'bounced',count(*) FILTER(WHERE outcome='bounced'),'unconfirmed',count(*)-count(outcome)) END,`:''}
  'intent',(SELECT p.requester_rule FROM notification_publications p WHERE p.kind='message' AND p.work_id=m.id
    AND p.project_id=m.project_id AND p.conversation_id=m.conversation_id),
  'destination',max(destination),'accepted',count(*) FILTER(WHERE state='sent'),
  'updatedAt',max(updated_at),'abandoned',max(abandoned),'stopped',max(stopped),'again',max(again),
  'live',count(*) FILTER(WHERE state IN ('sent','uncertain','sending')),
  'requester',${requesterCopySql}) FROM attempts HAVING count(*)>0)`}
export const recordedMessageMailSql=mailStatusSql(false)
export const agentMessageMailSql=mailStatusSql(true)

// Only a real accepted claim describes a historical send. Do not expose the
// mailbox, the slot identity or another contact's preference to either reader.
function routeName(route:string){
 switch(route){
  case 'canonical':return 'the canonical address'
  case 'reply_to':return 'the ticket Reply-To'
  case 'explicit':return 'the chosen ticket address'
  case 'operator':return 'the operator’s choice'
  default:return 'the saved preference'
 }
}
type PrimaryCopy={route:string;current_requester:boolean;matches_preference?:boolean}
function primaryCopy(value:string|null):PrimaryCopy|undefined{
 if(!value)return
 const {route,sameRequester,current}=JSON.parse(value)
 return {route,current_requester:!!sameRequester,...(sameRequester&&current!=null?{matches_preference:!!current}:{})}
}
function destinationDetail({route,current_requester, matches_preference}:PrimaryCopy){
 const source=routeName(route)
 const comparison=!current_requester?'That recipient is not the current requester.':matches_preference===false?'The current preference differs.':matches_preference===true?'It matches the current preference.':''
 return ('The primary copy used '+source+'. '+comparison).trim()
}

export function recordedMessageMail(value:string|null){
 if(!value)return null
 const {state,updatedAt,abandoned,stopped,again,delivery,destination,accepted,intent,live,requester}=JSON.parse(value) as {stopped:number|null;again:string|null;intent:string|null;destination:string|null;accepted:number;state:string;updatedAt:number;abandoned:number|null;delivery?:{state:'delivered'|'bounced'|'partial';updatedAt:number;delivered:number;bounced:number;unconfirmed:number}|null;live:number;requester:RequesterEvidence|null}
 const primary=primaryCopy(destination)
 let detail=''
 if(state==='recipient_unverified')detail=audienceUnknown+'. '+reviewAudience
 if(state==='recipient_changed'){
  const prior=accepted?'The provider accepted '+accepted+(accepted===1?' copy. ':' copies. '):''
  const rule=intent?'The requester rule selected '+routeName(intent)+'. ':''
  detail=prior+audienceChanged+'. '+rule+reviewAudience
 }
 // A copy that left before the change is with somebody. Where the owner was asked, the ticket's own account of his answer goes first.
 if(state==='mail_changed')detail=mailChanged+(accepted
  ?'. The provider accepted '+accepted+(accepted===1?' copy':' copies')+' before that, and the rest was not sent. Do not send the same reply again. If ticket.asked_owner names this reply, do what it says.'
  :', so it was not sent. If ticket.asked_owner names this reply, do what it says. Otherwise send the same reply again: it is shown and asked anew.')
 if(state==='failed'&&stopped)detail=businessStoppedMail+'.'
 if((state==='sending'||state==='failed')&&again)detail=again+'.'
 if(state==='sent'&&primary)detail=destinationDetail(primary)
 return {state,updatedAt,...(intent?{requester_rule:intent}:{}),...(accepted?{accepted_copies:accepted}:{}),...(primary?{primary}:{}),
  ...(detail?{detail}:{}),...(delivery?{delivery}:{}),...(abandoned?{reason:abandonedNotificationReason}:{}),
  requester_copy:requesterCopy(requester,live)}
}

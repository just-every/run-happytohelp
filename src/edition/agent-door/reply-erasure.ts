import type {Env} from '../../platform/env'
import {messageToolsSql} from '../../platform/agent-message-tools'

const erasedContacts=`SELECT ?2 AS id UNION SELECT contact_id FROM mailbox_contact_aliases WHERE project_id=?1 AND canonical_id=?2`
const receiptRecipients=`json_each(result_json,'$.notification_recipient_ids')`
// Email recipients precede any additional readers in the receipt. Slot zero
// owns the primary delivery key. The other delivery keys carry their contact ID.
const historicalMail=`SELECT d.id,d.recipient,op.target_id AS conversation_id
 FROM h2h_agent_operations op JOIN ${receiptRecipients} recipient
 JOIN email_deliveries d ON d.project_id=op.project_id AND d.id=
  'message:'||json_extract(op.result_json,'$.message_id')||':notification'||
  CASE WHEN recipient.key=0 THEN '' ELSE ':contact:'||recipient.value END
 WHERE op.project_id=?1 AND op.tool IN ${messageToolsSql} AND recipient.value IN (${erasedContacts})`

export async function replyErasureContactRefs(db:Env['DB'],projectId:string,contactId:string){
 const {results}=await db.prepare(erasedContacts).bind(projectId,contactId).all<{id:string}>()
 return results.map(({id})=>({sourceUserId:id}))
}

export function replyErasureStatements(db:Env['DB'],projectId:string,contactId:string){
 const ownTicket=`target_id IN (SELECT id FROM conversations WHERE project_id=?1 AND contact_id=?2)`
 const withoutFingerprints=`json_remove(result_json,'$.notification_recipient_digest','$.notification_subject_digest','$.notification_mail_digest')`
 const remaining=`SELECT CASE WHEN value IN (${erasedContacts}) THEN NULL ELSE value END AS id
  FROM ${receiptRecipients} ORDER BY key`
 return [
  db.prepare(`WITH historical AS (${historicalMail})
   DELETE FROM email_reply_grants AS g WHERE project_id=?1 AND EXISTS(
    SELECT 1 FROM historical h WHERE h.conversation_id=g.conversation_id AND lower(h.recipient)=lower(g.recipient))`).bind(projectId,contactId),
  db.prepare(`UPDATE email_deliveries SET recipient='',subject='' WHERE project_id=?1
   AND (recipient<>'' OR subject<>'') AND id IN (SELECT id FROM (${historicalMail}))`).bind(projectId,contactId),
  // Keep positions for surviving recipients so a later erasure can still
  // identify their delivery. Remove the send authority even for partial erasure.
  db.prepare(`UPDATE h2h_agent_operations SET result_json=CASE
   WHEN ${ownTicket} OR NOT EXISTS(SELECT 1 FROM (${remaining}) WHERE id IS NOT NULL)
    THEN json_remove(${withoutFingerprints},'$.notification_recipient_ids')
   ELSE json_set(${withoutFingerprints},'$.notification_recipient_ids',
    json((SELECT json_group_array(id) FROM (${remaining})))) END
   WHERE project_id=?1 AND tool IN ${messageToolsSql} AND (
    (${ownTicket} AND json_type(result_json,'$.notification_recipient_ids') IS NOT NULL)
    OR (json_extract(result_json,'$.notification_recipient_digest') IS NOT NULL
      AND json_type(result_json,'$.notification_recipient_ids') IS NULL)
    OR EXISTS(SELECT 1 FROM ${receiptRecipients} WHERE value IN (${erasedContacts})))`).bind(projectId,contactId),
 ]
}

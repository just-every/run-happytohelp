import type {Env} from '../../platform/env'
import {livePortalContact} from '../../modules/portal/identity'

const erasedContacts=`SELECT ?2 AS id UNION SELECT contact_id FROM mailbox_contact_aliases WHERE project_id=?1 AND canonical_id=?2`
const replyTool="'happytohelp.conversations.reply'"
const receiptRecipients=`json_each(result_json,'$.notification_recipient_ids')`
// Email recipients precede any additional readers in the receipt. Slot zero
// owns the primary delivery key. The other delivery keys carry their contact ID.
const historicalMail=`SELECT d.id,d.recipient,op.target_id AS conversation_id
 FROM h2h_agent_operations op JOIN ${receiptRecipients} recipient
 JOIN email_deliveries d ON d.project_id=op.project_id AND d.id=
  'message:'||json_extract(op.result_json,'$.message_id')||':notification'||
  CASE WHEN recipient.key=0 THEN '' ELSE ':contact:'||recipient.value END
 WHERE op.project_id=?1 AND op.tool=${replyTool} AND recipient.value IN (${erasedContacts})`

export async function historicalReplyAddresses(db:Env['DB'],projectId:string,contactId:string){
 const {results}=await db.prepare(`SELECT DISTINCT recipient FROM (${historicalMail}) WHERE recipient<>''`).bind(projectId,contactId).all<{recipient:string}>()
 return results.map(({recipient})=>recipient)
}

export async function heldReplyErasureRefs(db:Env['DB'],projectId:string,contactId:string){
 // Older approvals recorded addresses without every contact ID. Retire any
 // stale address on their own ticket that can no longer be verified. This
 // also covers address changes that preceded a mailbox reconciliation.
 const {results}=await db.prepare(`SELECT id FROM (${erasedContacts})
  UNION SELECT json_extract(a.saved,'$.decision_id') FROM agent_door_approvals a
   JOIN conversations c ON c.id=json_extract(a.saved,'$.args.id') AND c.project_id=?1
   WHERE json_extract(a.saved,'$.tool')=${replyTool} AND (
    EXISTS(SELECT 1 FROM json_each(a.saved,'$.summary.recipients') address WHERE NOT EXISTS(
     SELECT 1 FROM contacts ct WHERE ct.project_id=c.project_id AND ${livePortalContact()}
      AND (ct.id=c.contact_id OR EXISTS(SELECT 1 FROM conversation_participants cp WHERE cp.conversation_id=c.id AND cp.contact_id=ct.id))
      AND (lower(trim(ct.email))=lower(address.value) OR lower(trim(json_extract(ct.metadata_json,'$.provided_email')))=lower(address.value))))
    OR EXISTS(SELECT 1 FROM json_each(a.saved,'$.summary.items') item
     WHERE item.value GLOB 'Customer portal: *' AND instr(item.value,' (')=0 AND NOT EXISTS(
      SELECT 1 FROM portal_identities pi JOIN contacts ct ON ct.id=pi.contact_id AND ct.project_id=pi.project_id
       WHERE pi.project_id=c.project_id AND ${livePortalContact()} AND pi.email=substr(item.value,length('Customer portal: ')+1))))`).bind(projectId,contactId).all<{id:string}>()
 return results.map(({id})=>id)
}

export function replyErasureStatements(db:Env['DB'],projectId:string,contactId:string){
 const ownTicket=`target_id IN (SELECT id FROM conversations WHERE project_id=?1 AND contact_id=?2)`
 const withoutFingerprints=`json_remove(result_json,'$.notification_recipient_digest','$.notification_subject_digest')`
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
   WHERE project_id=?1 AND tool=${replyTool} AND (
    (${ownTicket} AND json_type(result_json,'$.notification_recipient_ids') IS NOT NULL)
    OR (json_extract(result_json,'$.notification_recipient_digest') IS NOT NULL
      AND json_type(result_json,'$.notification_recipient_ids') IS NULL)
    OR EXISTS(SELECT 1 FROM ${receiptRecipients} WHERE value IN (${erasedContacts})))`).bind(projectId,contactId),
 ]
}

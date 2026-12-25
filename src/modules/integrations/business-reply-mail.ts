import {messageToolsSql} from '../../platform/agent-message-tools'
import {literal} from '../knowledge/door'
import {livePortalContact} from '../portal/identity'

/** The outbox supplies this fence from the authorized native reply, never from request JSON. */
export const businessReplyMail=Symbol('authorized Business reply mail')
export interface BusinessReplyMail {
 messageId:string
 recipientDigest:string
 /** The mail a person approved (email-sender.ts). It leaves only as that. */
 mailDigest?:string
}

export function businessReplyMailSql(projectId:string,authorization:BusinessReplyMail){
 return `EXISTS(SELECT 1 FROM messages m
  JOIN message_authorship a ON a.message_id=m.id AND a.project_id=m.project_id AND a.source_kind='business-agent'
  JOIN h2h_agent_operations op ON op.id=a.source_id AND op.project_id=a.project_id AND op.target_id=m.conversation_id
  WHERE m.id=${literal(authorization.messageId)} AND m.project_id=${literal(projectId)} AND m.erased_at IS NULL
  AND op.tool IN ${messageToolsSql} AND json_extract(op.result_json,'$.message_id')=m.id
  AND json_extract(op.result_json,'$.notification_recipient_digest')=${literal(authorization.recipientDigest)}
  AND NOT EXISTS(SELECT 1 FROM json_each(op.result_json,'$.notification_recipient_ids') recipient
   LEFT JOIN contacts ct ON ct.id=recipient.value AND ct.project_id=m.project_id
   WHERE ct.id IS NULL OR NOT (${livePortalContact()})))`
}

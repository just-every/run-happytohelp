import type {Env} from '../../../platform/env'
import {contactAvailableSql} from '../../conversations/contact-privacy'
import {unansweredMailSql} from '../email-classification'
const receiptSql=(which:string)=>`EXISTS(SELECT 1 FROM inbound_emails e WHERE e.project_id=c.project_id AND e.conversation_id=c.id AND ${which})`
const ticketSql=(mail:string,here='0')=>`SELECT c.*,CASE WHEN EXISTS(SELECT 1 FROM inbound_emails e WHERE e.project_id=c.project_id AND e.conversation_id=c.id) THEN 'email' ELSE c.channel END notification_channel,ct.name requester_name,p.name brand_name FROM conversations c
 JOIN contacts ct ON ct.id=c.contact_id AND ct.project_id=c.project_id JOIN projects p ON p.id=c.project_id
 WHERE c.id=? AND c.project_id=? AND ${contactAvailableSql()}
 AND coalesce(json_extract(ct.metadata_json,'$.unverified_sender'),0)!=1
 AND coalesce(json_extract(ct.metadata_json,'$.unusable_from'),0)!=1
 AND coalesce(json_extract(ct.metadata_json,'$.is_blocked'),0)!=1
 AND coalesce(json_extract(ct.metadata_json,'$.is_deleted'),0)!=1
 AND NOT EXISTS(SELECT 1 FROM project_settings s WHERE s.project_id=c.project_id AND json_extract(s.settings_json,'$.deleted_at') IS NOT NULL)
 AND ${mail}
 AND NOT EXISTS(SELECT 1 FROM messages first_request JOIN inbound_emails proof ON proof.project_id=first_request.project_id
 AND (proof.message_id=first_request.id OR proof.local_id=first_request.local_id) WHERE first_request.id=(
 SELECT first_message.id FROM messages first_message WHERE first_message.project_id=c.project_id AND first_message.conversation_id=c.id AND first_message.actor_role='contact' ORDER BY first_message.revision,first_message.id LIMIT 1)
 AND json_extract(proof.evidence_json,'$.sender_verified')=0 AND json_extract(proof.evidence_json,'$.grant.recipient') IS NULL)
 AND c.ticket_source NOT IN ('import','merge','legacy-import')
 AND NOT EXISTS(SELECT 1 FROM reporting_legacy_conversations s WHERE s.project_id=c.project_id AND s.conversation_id=c.id)
 AND (NOT EXISTS(SELECT 1 FROM move_in_conversations s WHERE s.project_id=c.project_id AND s.conversation_id=c.id) OR ${here})`
/** An imported ticket on which something happened here: a message no import brought, or mail that names it and waits. */
const wentOnHereSql=`EXISTS(SELECT 1 FROM messages here WHERE here.project_id=c.project_id AND here.conversation_id=c.id AND NOT EXISTS(SELECT 1 FROM move_in_message_sources brought WHERE brought.message_id=here.id))
 OR EXISTS(SELECT 1 FROM suspended_emails waits WHERE waits.project_id=c.project_id AND waits.candidate_conversation_id=c.id)`
/** A ticket whose requester may get mail HappyToHelp writes on its own: no mail on it carries a machine's mark. */
export const notificationTicketSql=ticketSql(`NOT ${receiptSql(unansweredMailSql('e'))}`)
/** A ticket the team may be told about. Only a ticket on which nothing but machines wrote stays silent: a person's
 * mail can carry the words of a payment notice, or share its ticket with an absence notice, and somebody waits. So does an
 * imported ticket, until something happens on it here. */
export const teammateTicketSql=ticketSql(`(NOT ${receiptSql('e.automatic=1')} OR EXISTS(SELECT 1 FROM messages said WHERE said.project_id=c.project_id AND said.conversation_id=c.id AND said.actor_role='contact'
 AND NOT ${receiptSql('e.automatic=1 AND (e.message_id=said.id OR e.local_id=said.local_id)')}))`,wentOnHereSql)
/** Historical and machine origins remain inert even when callers omit source. */
export async function notificationTicket(env:Env,projectId:string,conversationId:string){
 return env.DB.prepare(notificationTicketSql).bind(conversationId,projectId).first<any>()
}
export async function teammateTicket(env:Env,projectId:string,conversationId:string){
 return env.DB.prepare(teammateTicketSql).bind(conversationId,projectId).first<any>()
}

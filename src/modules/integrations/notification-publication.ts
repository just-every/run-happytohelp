import {businessStoppedSql} from '../../platform/business-ask'
import type {Env} from '../../platform/env'
import {literal} from '../knowledge/door'
import {agentScheduleSql} from '../workflows/schedule-agent'
import {notificationContactsSql} from './notification-contacts'

// Only routing facts. Profile edits, ticket activity and an untrusted Reply-To
// on automatic mail do not change the authorized audience. Include exclusions
// so a newly eligible participant cannot join a delayed fan-out.
const audience=`(SELECT json_group_array(json_array(person.id,v.canonical,
 CASE WHEN work.policy='human' THEN v.preference ELSE v.approved END,
 person.notice_eligible,person.notice_grant_proven,
 person.is_verified=1 AND lower(person.external_id)=lower(person.email),
 json_extract(person.metadata_json,'$.is_erasing','$.is_erased','$.is_deleted','$.is_blocked',
  '$.portal_notification_emails','$.unusable_from','$.unverified_sender','$.email_unproven','$.system_contact'),
 EXISTS(SELECT 1 FROM users u WHERE u.id=work.actor_id AND lower(trim(u.email)) IN
  (lower(trim(person.email)),CASE WHEN work.policy='human' OR json_extract(person.metadata_json,'$.provided_email_source')='operator'
    THEN lower(trim(json_extract(person.metadata_json,'$.provided_email'))) END)),
 CASE WHEN work.policy='contact' AND person.id<>work.actor_id THEN
  EXISTS(SELECT 1 FROM contacts author WHERE author.id=work.actor_id AND author.project_id=work.project_id
   AND lower(trim(json_extract(author.metadata_json,'$.provided_email'))) IN
    (lower(trim(person.email)),lower(trim(json_extract(person.metadata_json,'$.provided_email'))))) END
 ))
 FROM (${notificationContactsSql} WHERE c.id=work.conversation_id AND c.project_id=work.project_id ORDER BY ct.id) person
 LEFT JOIN notification_address_versions v ON v.contact_id=person.id)`

const policy=`CASE WHEN EXISTS(SELECT 1 FROM message_authorship a WHERE a.project_id=m.project_id AND a.message_id=m.id AND a.source_kind='business-agent') THEN 'sponsored'
 WHEN m.actor_role IN ('owner','admin','operator') AND EXISTS(SELECT 1 FROM users WHERE id=m.actor_id) THEN 'human'
 ELSE m.actor_role END`
// A preference learned from another ticket is not permission to send this
// ticket there. The private receipt records the normalized, authenticated
// candidate, even when the ingress did not supply a raw Reply-To header.
const explicitRequester=`work.kind='message' AND EXISTS(
 SELECT 1 FROM messages msg JOIN email_message_options opts ON opts.project_id=msg.project_id
  AND opts.conversation_id=msg.conversation_id AND opts.local_id=msg.local_id AND opts.agent_id=msg.actor_id
 WHERE msg.id=work.work_id AND opts.to_address IS NOT NULL)`
// As in notificationContactsSql, look up only this ticket’s contact IDs.
const ticketPreference=`NOT EXISTS(SELECT 1 FROM contacts person WHERE +person.project_id=t.project_id
 AND person.id IN (SELECT t.contact_id UNION ALL SELECT contact_id FROM conversation_participants WHERE conversation_id=t.id)
 AND json_extract(person.metadata_json,'$.provided_email_source')='reply_to'
 AND coalesce(json_extract(person.metadata_json,'$.portal_notification_emails'),1)<>0
 AND NOT (person.id=t.contact_id AND ${explicitRequester})
 AND json_extract(person.metadata_json,'$.provided_email') IS NOT (
  SELECT json_extract(i.evidence_json,'$.reply_target') FROM messages own JOIN inbound_emails i
   ON i.project_id=own.project_id AND i.conversation_id=own.conversation_id AND i.local_id=own.local_id
  WHERE own.actor_id=person.id AND own.actor_role='contact' AND own.project_id=t.project_id AND own.conversation_id=t.id
   AND own.erased_at IS NULL AND i.automatic=0 AND json_valid(i.evidence_json) AND json_extract(i.evidence_json,'$.sender_verified')=1
   AND json_extract(i.evidence_json,'$.reply_target') IS NOT NULL ORDER BY own.revision DESC LIMIT 1))`
// Describe the publication's requester rule without treating it as evidence
// of an attempt. A different person may own the primary accepted copy.
const requesterRule=`(SELECT CASE
 WHEN ${explicitRequester} THEN 'explicit'
 WHEN json_extract(metadata_json,'$.provided_email_source')='operator' THEN 'operator'
 WHEN work.policy='human' AND json_extract(metadata_json,'$.provided_email_source')='reply_to' THEN 'reply_to'
 WHEN work.policy='human' AND json_extract(metadata_json,'$.provided_email') IS NOT NULL THEN 'preference'
 WHEN email IS NOT NULL THEN 'canonical' END
 FROM contacts WHERE id=t.contact_id AND project_id=t.project_id)`
const insert=`INSERT INTO notification_publications
 (kind,work_id,project_id,conversation_id,requester_id,channel,revision,actor_id,policy,audience,requester_rule,revoked)
 SELECT work.kind,work.work_id,work.project_id,t.id,t.contact_id,t.channel,work.revision,work.actor_id,work.policy,${audience},${requesterRule},
  work.policy='human' AND NOT ${ticketPreference}
 FROM`
const ticketJoin='JOIN conversations t ON t.id=work.conversation_id AND t.project_id=work.project_id'

// Last admission write, after any new participants, authorship and inbound
// preference. Only fresh IDs minted inside this transaction may be bound.
export function publishMessageMail(env:Env,...ids:string[]){
 return env.DB.prepare(`${insert} (SELECT 'message' kind,m.id work_id,m.project_id,m.conversation_id,m.revision,m.actor_id,${policy} policy
  FROM messages m WHERE m.id IN (${ids.map(()=>'?')})) work ${ticketJoin}`).bind(...ids)
}
export function publishScheduleMail(env:Env,id:string){
 return env.DB.prepare(`${insert} (SELECT 'schedule' kind,id work_id,project_id,conversation_id,expected_revision revision,sender_id actor_id,CASE WHEN ${agentScheduleSql('workflow_schedules')} THEN 'sponsored' ELSE 'human' END policy
  FROM workflow_schedules WHERE id=? AND kind='reply') work ${ticketJoin}`).bind(id)
}

const matches=`work.revoked=0 AND work.requester_id=t.contact_id AND work.requester_id=coalesce(t.requester_id,t.contact_id)
 AND (work.policy<>'human' OR ${ticketPreference}) AND work.channel=t.channel AND work.audience=${audience}
 AND NOT EXISTS(SELECT 1 FROM contact_erasures er WHERE er.project_id=t.project_id AND er.contact_id=t.contact_id)`
export const scheduleAudienceSql=`EXISTS(SELECT 1 FROM notification_publications work ${ticketJoin}
 WHERE work.kind='schedule' AND work.work_id=ws.id AND work.project_id=ws.project_id AND work.conversation_id=ws.conversation_id
 AND work.actor_id=ws.sender_id AND work.revision=ws.expected_revision AND ${matches})`

// A native approval covers the requester independently of the ordered list of
// mailboxes. A requester may be a reader only, or share another reader's address.
export const publicationMail=Symbol('message publication')
export type PublicationMail={messageId:string;conversationId:string}
export type PublicationSlot=PublicationMail&{contactId:string;destination:string}
// Where the Business may only ask, no signed policy stands here, and its pause is the local one.
export function publicationSql(project:string,{messageId,conversationId}:PublicationMail){
 return `EXISTS(SELECT 1 FROM notification_publications work ${ticketJoin}
 JOIN messages m ON m.project_id=work.project_id AND m.conversation_id=t.id AND m.id=work.work_id
 WHERE work.kind='message' AND work.work_id=${literal(messageId)} AND work.project_id=${literal(project)}
 AND t.id=${literal(conversationId)} AND m.erased_at IS NULL AND work.revision=m.revision
 AND work.actor_id IS m.actor_id AND work.policy=${policy} AND ${matches}
 AND (work.policy<>'sponsored' OR (
  NOT ${businessStoppedSql}
  AND EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND local_paused=0 AND coalesce(json_extract(envelope,'$.paused'),0)=0))))`
}
export const audienceUnknown='No reliable audience was recorded for this publication'
export const audienceChanged='Email authorization changed or the audience could not be verified'
export const reviewAudience='Review the requester and recipients, check prior deliveries and compose a new reply if needed.'

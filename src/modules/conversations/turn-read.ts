import {authorEvidence,authorSql} from './author-read'
import {apiAppendSql} from './customer-turn'
import {contactAvailableSql} from './contact-privacy'

// Operator projections only. Neither relay identity, receipt contents, event
// keys nor private destinations are part of this contract. m is the selected
// public message, never the conversation's current requester or last actor.
export const turnSql=`CASE WHEN m.actor_role='contact' AND m.erased_at IS NULL AND EXISTS(
 SELECT 1 FROM conversations tc JOIN contacts author ON author.project_id=tc.project_id AND author.id=m.actor_id
 WHERE tc.project_id=m.project_id AND tc.id=m.conversation_id AND ${contactAvailableSql('tc')}
 AND json_extract(author.metadata_json,'$.is_erasing') IS NOT 1 AND json_extract(author.metadata_json,'$.is_erased') IS NOT 1
 ) THEN CASE
 WHEN EXISTS(SELECT 1 FROM move_in_message_sources src WHERE src.project_id=m.project_id AND src.message_id=m.id)
 OR EXISTS(SELECT 1 FROM legacy_import_state src WHERE src.target_table='messages' AND src.target_key=m.id)
 THEN json_object('origin','imported')
 ELSE coalesce((SELECT json_object('origin',t.origin,'action',t.action,'received_at',t.received_at,
  'released_at',t.released_at,'committed_at',t.committed_at,'event_type',t.event_type,'state',t.state,
  'attempts',t.attempts,'attempted_at',t.attempted_at,'settled_at',t.settled_at,'next_at',t.next_at)
 FROM customer_turns t WHERE t.project_id=m.project_id AND t.conversation_id=m.conversation_id AND t.message_id=m.id),
 CASE WHEN ${apiAppendSql} THEN json_object('origin','api_append')
 WHEN m.revision=1 AND EXISTS(
  SELECT 1 FROM api_conversations c JOIN api_requests r ON r.project_id=c.project_id AND r.source_product=c.source_product
   AND r.conversation_id=c.conversation_id AND r.contact_id=m.actor_id AND r.erased=0
  WHERE c.project_id=m.project_id AND c.conversation_id=m.conversation_id AND json_valid(r.response_json)
   AND ((r.status=201 AND json_extract(r.response_json,'$.data.id')=m.conversation_id AND m.local_id='api:'||r.key_digest)
    OR (r.status=202 AND json_extract(r.response_json,'$.data.state')='held_for_review'
     AND m.local_id='api:release:'||json_extract(r.response_json,'$.data.id'))))
 THEN json_object('origin','api_create')
 WHEN EXISTS(SELECT 1 FROM message_authorship a WHERE a.message_id=m.id AND a.project_id=m.project_id AND a.source_kind='insight')
 THEN json_object('origin','insight_choice')
 WHEN EXISTS(SELECT 1 FROM inbound_emails r WHERE r.project_id=m.project_id AND r.conversation_id=m.conversation_id
  AND r.message_id=m.id AND r.automatic=1) THEN json_object('origin','automatic_email')
 ELSE json_object('origin','unknown') END) END END`

export const operatorTurnSql=`${turnSql} turn_json,${authorSql} author_json`

export function withTurn<T extends {turn_json?:unknown;author_json?:unknown}>({turn_json,author_json,...message}:T){
 return {...message,...(author_json===undefined?{}:{author:authorEvidence(author_json)}),...(typeof turn_json==='string'?{customer_turn:JSON.parse(turn_json)}:{})}
}

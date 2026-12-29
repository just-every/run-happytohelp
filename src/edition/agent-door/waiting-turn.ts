import {authorEvidence,originalRequesterSql} from '../../modules/conversations/author-read'
import {operatorTurnSql,withTurn} from '../../modules/conversations/turn-read'
import {publicFileSql} from '../../modules/conversations/public-files'
import {overtakenBySql} from '../../modules/conversations/unanswered'
import type {Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {unknownTurn} from './conversation-id'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {writableConversationSql} from '../../modules/conversation-actions/merge-read'
import {mergedCandidatesSql} from '../../modules/conversation-actions/merged-wait'
import {livePortalContact} from '../../modules/portal/identity'
import {realContactSql} from '../../modules/customers/no-requester'
import {selectedTarget} from './local-credentials'
import {actorFor,redacted} from './read'
import {humanTurn} from './requester'
import {finishedHereOpenThereIdsSql,openInOtherDeskSql,waitsInOtherDeskSql,waitsSince} from '../../modules/move-in/other-desk'

// A requester edit can leave a message whose author is no longer the
// conversation contact. Check the two privacy fences independently.
const contactId=(column:'m.actor_id'|'c.requester_id'|'author.value')=>`SELECT ct.id FROM contacts ct
 WHERE ct.id=${column} AND ct.project_id=c.project_id AND ${realContactSql('ct')}
 AND ${livePortalContact()}`

const openHere="c.status_category IN ('new','open') AND c.resolved_at IS NULL"
/** Every ticket somebody can be waiting on: unfinished here, or finished here and still open in the desk it
 * came from. A merged question can wait on any surviving ticket. The queue starts from these indexed sets
 * and asks no other ticket for its turn. Takes the project three times. */
export const waitingCandidatesSql=`SELECT id FROM conversations INDEXED BY ticket_status_queue WHERE project_id=? AND status_category IN ('new','open') AND resolved_at IS NULL
 UNION ${finishedHereOpenThereIdsSql}
 UNION ${mergedCandidatesSql}`
// Select the latest public turn BEFORE checking its author. An answer, erased
// turn or old imported message must never uncover an earlier question. A message
// brought in counts only while the other desk is followed and still waits itself (`since` is what `waitsSince`
// gave), unless it was written there on a conversation that began here: that one waits like any other.
export const waitingTurnSql=(since:string)=>`CASE WHEN (${openHere} OR ${openInOtherDeskSql})
 AND ${writableConversationSql()} THEN (
 SELECT CASE WHEN m.actor_role='contact' AND m.erased_at IS NULL
  AND EXISTS(${contactId('m.actor_id')})
  AND CASE WHEN EXISTS(SELECT 1 FROM move_in_message_sources imported WHERE imported.message_id=m.id)
   AND EXISTS(SELECT 1 FROM move_in_conversations desk WHERE desk.conversation_id=c.id) THEN ${waitsInOtherDeskSql(since)} ELSE ${openHere} END
  AND m.revision<=c.revision
  AND (SELECT count(*) FROM messages tail WHERE tail.project_id=c.project_id AND tail.conversation_id=c.id
   AND tail.revision>m.revision)=c.revision-m.revision
  AND EXISTS(SELECT 1 FROM messages head WHERE head.id=c.last_message_id AND head.project_id=c.project_id
   AND head.conversation_id=c.id AND head.revision=c.revision)
  THEN m.id END FROM messages m
 WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.actor_role<>'system'
 AND ${humanTurn} AND ${overtakenBySql('m')} IS NULL
 ORDER BY m.revision DESC,m.id DESC LIMIT 1) END`

// All unfinished work brought in from another product, the years before the workspace
// began to follow it included. This says only that the ticket is unfinished, nobody
// has written on it here, and who wrote last there.
export const movedInTurnSql=`CASE WHEN c.status_category NOT IN ('solved','closed') AND c.resolved_at IS NULL
 AND ${writableConversationSql()} THEN (
 SELECT CASE WHEN m.erased_at IS NULL AND EXISTS(SELECT 1 FROM move_in_message_sources imported WHERE imported.message_id=m.id)
  -- A conversation that began here has no ticket ID there: its copy brought the message back. The patch leaves an absent one out.
  THEN json_patch('{}',json_object('last_turn',CASE WHEN m.actor_role='contact' THEN 'customer' ELSE 'staff' END,'at',m.created_at,
   'source',coalesce((SELECT vendor FROM move_in_conversations s WHERE s.project_id=c.project_id AND s.conversation_id=c.id),(SELECT vendor FROM move_in_origins o WHERE o.project_id=c.project_id AND o.target_kind='reply' AND o.target_id=m.id)),
   'source_ticket_id',(SELECT source_id FROM move_in_conversations s WHERE s.project_id=c.project_id AND s.conversation_id=c.id))) END
 FROM messages m WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.actor_role<>'system'
 AND ${humanTurn} AND ${overtakenBySql('m')} IS NULL
 ORDER BY m.revision DESC,m.id DESC LIMIT 1) END`

// SQLite rebuilds a correlated turns CTE for each reference. Once history
// is complete, seek by revision for the clocks, skipping automatic mail.
const revisionTime=(revision:'inbound'|'staff')=>`(SELECT m.created_at FROM messages m
 WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.revision=${revision})`
const firstUnanswered=`(SELECT m.created_at FROM messages m
 WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.revision>staff
 AND m.actor_role='contact' AND ${humanTurn} ORDER BY m.revision LIMIT 1)`

// Read every revision in index order into one aggregate. Check each distinct
// customer author on this ticket in the same snapshot. A single hidden author
// or missing predecessor leaves all the clocks unknown.
export const replyEvidenceSql=`(WITH turns AS (
 SELECT m.revision,m.actor_id,
  CASE WHEN m.erased_at IS NOT NULL OR EXISTS(SELECT 1 FROM move_in_message_sources src WHERE src.message_id=m.id)
    OR (m.revision=c.revision AND m.id IS NOT c.last_message_id) THEN 'gap'
   WHEN m.actor_role='system' OR NOT (${humanTurn}) THEN 'skip'
   WHEN m.actor_role='contact' THEN 'inbound'
   WHEN m.actor_role IN ('owner','admin','operator') THEN 'staff'
   ELSE 'gap' END kind
 FROM messages m WHERE m.project_id=c.project_id AND m.conversation_id=c.id ORDER BY m.revision
), history AS (
 SELECT max(revision) FILTER(WHERE kind='inbound') inbound,
  coalesce(max(revision) FILTER(WHERE kind='staff'),0) staff,
  json_group_array(DISTINCT actor_id) FILTER(WHERE kind='inbound') authors
 FROM turns HAVING count(*)=c.revision AND min(revision)=1 AND max(revision)=c.revision AND max(kind='gap')=0
)
SELECT json_object('reply_state',CASE WHEN staff>inbound THEN 'answered' ELSE 'unanswered' END,
 'latest_inbound_at',${revisionTime('inbound')},
 'latest_reply_at',${revisionTime('staff')},
 'continuous_wait_since',${firstUnanswered})
 FROM history WHERE inbound IS NOT NULL AND ${writableConversationSql()}
 AND NOT EXISTS(SELECT 1 FROM json_each(authors) author WHERE NOT EXISTS(${contactId('author.value')})))`

/** The latest public turn when a machine wrote it: an absence notice, a failed delivery. */
export const automaticMailSql=`(SELECT CASE WHEN NOT (${humanTurn}) THEN json_object('message_id',m.id,'created_at',m.created_at,'kind',(
  SELECT CASE WHEN EXISTS(SELECT 1 FROM json_each(ie.evidence_json,'$.reasons') WHERE value='delivery-failure') THEN 'delivery_failure'
   WHEN EXISTS(SELECT 1 FROM json_each(ie.evidence_json,'$.reasons') WHERE value='delivery-delayed') THEN 'delivery_delayed'
   WHEN EXISTS(SELECT 1 FROM json_each(ie.evidence_json,'$.reasons') WHERE value='agent-marked') THEN 'marked_by_agent' ELSE 'automatic_reply' END
  FROM inbound_emails ie WHERE ie.project_id=c.project_id AND ie.conversation_id=c.id AND ie.automatic=1 AND (ie.message_id=m.id OR ie.local_id=m.local_id) LIMIT 1)) END
 FROM messages m WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.actor_role<>'system' AND m.erased_at IS NULL
 ORDER BY m.revision DESC,m.id DESC LIMIT 1)`

export const visibleTicketSql=`c.project_id=? AND instr(lower(c.subject),lower(?))>0
 AND ${ticketScopeSql('?')} AND ${contactAvailableSql()}
 AND EXISTS(SELECT 1 FROM h2h_business_project link WHERE link.singleton=1 AND link.project_id=c.project_id)
 AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=c.project_id AND
  (json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL OR json_extract(ps.settings_json,'$.suspended_at') IS NOT NULL))`

// Never derive the author from today's requester or project a destination.
export const issueSql=`c.id,c.subject,c.revision,c.ticket_version,c.last_message_id,c.assigned_to,
 c.status_category status,c.priority,c.channel,c.created_at,
 (${contactId('c.requester_id')}) requester_id`

export async function waitingTurnRead(env:Env,ctx:ToolContext,id:string,messageId:string,q=''){
 const actor=await actorFor(env,ctx)
 await selectedTarget(env,ctx,'conversations',id)
 const row=await env.DB.prepare(`SELECT ${issueSql},${originalRequesterSql} requester_json,m.id message_id,m.content,m.revision message_revision,
  CASE WHEN instr(m.actor_id,'@')=0 THEN m.actor_id END actor_id,m.actor_role,m.created_at message_created_at,${operatorTurnSql},
  (SELECT json_group_array(json_object('filename',substr(f.filename,1,255),'content_type',substr(f.content_type,1,128),'size',f.size) ORDER BY f.id)
   FROM media f WHERE f.project_id=m.project_id AND f.conversation_id=m.conversation_id AND f.message_id=m.id
    AND f.uploaded_by=m.actor_id AND ${publicFileSql}) files,
  (SELECT json_group_array(t.name ORDER BY t.name) FROM conversation_tags ct
   JOIN workspace_tags t ON t.project_id=ct.project_id AND t.id=ct.tag_id
   WHERE ct.project_id=c.project_id AND ct.conversation_id=c.id) tag_names
  FROM conversations c JOIN messages m ON m.conversation_id=c.id AND m.project_id=c.project_id
  WHERE ${visibleTicketSql} AND c.id=? AND m.id=? AND m.id=(${waitingTurnSql(await waitsSince(env))})`)
  .bind(actor.projectId,q,actor.id,id,messageId).first()
 if(!row)throw await unknownTurn(env,ctx,actor,id,'needs_reply_message_id','this message does not wait for an answer now, or is not on this ticket. List again with needs_reply, and read the ticket with id alone for what was said')
 const {message_id,content,message_revision,actor_id,actor_role,message_created_at,tag_names,requester_json,turn_json,author_json,files,...ticket}=row
 const attachments=JSON.parse(String(files)).map((file:{filename:string;content_type:string;size:number})=>({
  filename:/[\\/:@\x00-\x1f]|(?:token|password|secret|api[_-]?key)=/i.test(file.filename)?'attachment':file.filename,
  content_type:/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(file.content_type)?file.content_type:'application/octet-stream',
  size:file.size,
 }))
 return redacted({ticket:{...ticket,original_requester:authorEvidence(requester_json),tag_names:JSON.parse(String(tag_names))},messages:[withTurn({turn_json,author_json,id:message_id,content,revision:message_revision,actor_id,actor_role,created_at:message_created_at})],
  attachments,activity:[],jobs:[]})
}

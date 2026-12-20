import type {Env} from '../../platform/env'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {writableConversationSql} from '../../modules/conversation-actions/merge-read'
import {realContactSql} from '../../modules/customers/no-requester'
import {selectedTarget} from './local-credentials'
import {actorFor,redacted} from './read'

// A requester edit can leave a message whose author is no longer the
// conversation contact. Check the two privacy fences independently.
const contactId=(column:'m.actor_id'|'c.requester_id')=>`SELECT ct.id FROM contacts ct
 WHERE ct.id=${column} AND ct.project_id=c.project_id AND ${realContactSql('ct')}
 AND coalesce(json_extract(ct.metadata_json,'$.is_erasing'),0)!=1
 AND coalesce(json_extract(ct.metadata_json,'$.is_erased'),0)!=1`

// Select the latest public turn BEFORE checking its author. An answer, erased
// turn or imported message must never uncover an earlier question.
export const waitingTurnSql=`CASE WHEN c.status_category IN ('new','open') AND c.resolved_at IS NULL
 AND ${writableConversationSql()} THEN (
 SELECT CASE WHEN m.actor_role='contact' AND m.erased_at IS NULL
  AND EXISTS(${contactId('m.actor_id')})
  AND NOT EXISTS(SELECT 1 FROM move_in_message_sources imported WHERE imported.message_id=m.id)
  THEN m.id END FROM messages m
 WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.actor_role<>'system'
 AND NOT EXISTS(SELECT 1 FROM inbound_emails ie WHERE ie.project_id=c.project_id
  AND ie.conversation_id=c.id AND ie.automatic=1 AND (ie.message_id=m.id OR ie.local_id=m.local_id))
 ORDER BY m.revision DESC,m.id DESC LIMIT 1) END`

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
 const row=await env.DB.prepare(`SELECT ${issueSql},m.id message_id,m.content,m.revision message_revision,
  m.actor_id,m.actor_role,m.created_at message_created_at,
  (SELECT json_group_array(t.name ORDER BY t.name) FROM conversation_tags ct
   JOIN workspace_tags t ON t.project_id=ct.project_id AND t.id=ct.tag_id
   WHERE ct.project_id=c.project_id AND ct.conversation_id=c.id) tag_names
  FROM conversations c JOIN messages m ON m.conversation_id=c.id AND m.project_id=c.project_id
  WHERE ${visibleTicketSql} AND c.id=? AND m.id=? AND m.id=(${waitingTurnSql})`)
  .bind(actor.projectId,q,actor.id,id,messageId).first()
 if(!row)throw new ToolRefusal('not_found')
 const {message_id,content,message_revision,actor_id,actor_role,message_created_at,tag_names,...ticket}=row
 return redacted({ticket:{...ticket,tag_names:JSON.parse(String(tag_names))},messages:[{id:message_id,content,revision:message_revision,actor_id,actor_role,created_at:message_created_at}],
  attachments:[],activity:[],jobs:[]})
}

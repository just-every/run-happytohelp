import type {Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {writableConversationSql} from '../../modules/conversation-actions/merge-read'
import {currentGrant} from './local-credentials'
import {actorFor,redacted} from './read'

// Ticket updates, private notes, automatic mail and system notices never
// answer the customer. Look at the latest public turn by revision.
const latestTurn=`SELECT CASE WHEN m.actor_role='contact' AND m.erased_at IS NULL
 AND NOT EXISTS(SELECT 1 FROM move_in_message_sources imported WHERE imported.message_id=m.id)
 THEN m.id END FROM messages m
 WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.actor_role<>'system'
 AND NOT EXISTS(SELECT 1 FROM inbound_emails ie WHERE ie.project_id=c.project_id
  AND ie.conversation_id=c.id AND ie.automatic=1 AND ie.local_id=m.local_id)
 ORDER BY m.revision DESC LIMIT 1`

export async function conversationList(env:Env,ctx:ToolContext,args:{q?:string;needs_reply?:boolean}){
 const actor=await actorFor(env,ctx)
 let targets:string|null=null
 if(ctx.clientId?.startsWith('edition:')){
  const grant=await currentGrant(env,ctx.clientId.slice(8))
  if(!grant||grant.principal_id!==ctx.person.id||grant.project_id!==actor.projectId)return {conversations:[]}
  targets=grant.targets
 }
 const rows=await env.DB.prepare(`SELECT c.id,c.subject,c.revision,c.ticket_version,c.last_message_id,c.assigned_to,c.status_category status,
  (SELECT count(*) FROM conversation_notes n WHERE n.conversation_id=c.id) note_count,
  CASE WHEN c.status_category IN ('new','open') AND c.resolved_at IS NULL AND ${writableConversationSql()}
   THEN (${latestTurn}) END needs_reply_message_id
  FROM conversations c JOIN h2h_business_project b ON b.singleton=1 AND b.project_id=c.project_id
  WHERE c.project_id=? AND instr(lower(c.subject),lower(?))>0 AND ${ticketScopeSql('?')} AND ${contactAvailableSql()}
   AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=c.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)
   AND (? IS NULL OR 'projects/'||c.project_id||'/conversations/'||c.id IN (SELECT value FROM json_each(?)))
   ${args.needs_reply?'AND needs_reply_message_id IS NOT NULL':''}
  ORDER BY c.updated_at DESC,c.id LIMIT 100`).bind(actor.projectId,args.q??'',actor.id,targets,targets).all()
 return redacted({conversations:rows.results})
}

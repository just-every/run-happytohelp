import {admitMessage,atomicMessage} from '../conversations/admission'
import type {Actor,Env} from '../../platform/env'
import {teamAvailability} from './live-availability'
import {workspaceMailMode} from '../integrations/email-provider'
import {awayHeld} from '../integrations/triggers/control'
import {publicAppearance} from '../widget/appearance.js'
import {backAt,humanResponseTime} from '../widget/availability-text.js'
import {workflowNow} from '../workflows/clock'
import {customerAiSql} from '../ai-support/reply-mode'
import {writableConversationSql} from '../conversation-actions/merge-read'

/** The away reply's author, and its local id: one per conversation, since a conversation's local ids are unique,
 * even when the outbox replays the visitor's message. Clients may not mint `away:` ids (admission.ts). */
export const AWAY_AUTHOR='away',AWAY_REPLY='away:reply'

/** Outside the workspace's hours, with "Accept new conversations" off, or with no teammate online while no assistant
 * answers the workspace's visitors (presence-based away), a visitor's chat message that no assistant will answer (none
 * assigned, or AI replies are drafts or off) earns
 * the workspace's away message, once per conversation (legacy chat sendMessage.js behaviour). It is the workspace
 * speaking, not a teammate or the AI: it is not emailed, earns no AI reply, and does not count as a reply in reports,
 * outcomes or automations (migration 241, workflows/time-rules.ts and rule-model.ts).
 * An owner can turn it off, and the hold on automatic notices skips it; the widget still says the team is away.
 * It is posted only directly after the message that earned it, judged by the schedule at that message's time and by
 * presence when its effects run. */
export async function postAwayReply(env:Env,message:Record<string,unknown>,actor:Actor,options:{teamOnly?:boolean}={}){
 if(actor.role!=='contact'||String(message.local_id||'').startsWith('email:'))return null
 const row=await env.DB.prepare(`SELECT c.revision,p.name,s.settings_json,ct.email,json_extract(ct.metadata_json,'$.provided_email') provided_email,(SELECT is_enabled FROM email_settings WHERE project_id=c.project_id) mail_enabled,
  (c.assigned_to IS NULL AND EXISTS(SELECT 1 FROM conversation_ai ca JOIN ai_profiles a ON a.id=ca.ai_id AND a.project_id=c.project_id AND a.is_enabled=1 WHERE ca.conversation_id=c.id) AND ${customerAiSql('c.project_id')}) assistant
  FROM conversations c JOIN projects p ON p.id=c.project_id JOIN contacts ct ON ct.id=c.contact_id AND ct.project_id=c.project_id LEFT JOIN project_settings s ON s.project_id=c.project_id
  WHERE c.id=? AND c.project_id=? AND c.last_message_id=? AND NOT EXISTS(SELECT 1 FROM messages WHERE conversation_id=c.id AND local_id=?)`).bind(message.conversation_id,actor.projectId,message.id,AWAY_REPLY).first<any>()
 if(!row||row.assistant)return null
 const settings=JSON.parse(row.settings_json||'{}')
 if(settings.away_reply_enabled===false)return null
 if(awayHeld(settings.automatic_notices,Number(message.created_at)))return null
 const sentAt=Number(message.created_at),state=await teamAvailability(env,actor.projectId,settings,sentAt,options)
 if(state.available)return null
 const configured=String(state.message||'').trim(),mail=workspaceMailMode(env,row.mail_enabled)==='remote',known=Boolean(row.email||row.provided_email)
 const back=state.opensAt?backAt(state.opensAt,{timeZone:state.timezone,now:sentAt,withZone:true}):''
 const reply=configured||`Thanks for your message. ${publicAppearance(settings,row.name).name} is away right now${back?` and back ${back}`:''}. We'll reply here${mail?known?' and by email':', and by email if you leave your address':''}.`
 const content=back?reply:[reply,humanResponseTime(settings.widget_settings?.text)].filter(Boolean).join(' ')
 // Stamped on the clock admission used for the message that earned it (a local install may set that clock).
 const id=crypto.randomUUID(),now=workflowNow(env)
 const admitted=await admitMessage(env,{[atomicMessage]:true,projectId:actor.projectId,conversationId:String(message.conversation_id),operatorId:actor.id,messages:[{content}],commit:([normalisedContent])=>[
  env.DB.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) SELECT ?,c.project_id,c.id,?,?,'system',?,c.revision+1,? FROM conversations c
   WHERE c.id=? AND c.project_id=? AND c.revision=? AND c.last_message_id=? AND ${writableConversationSql()} AND NOT EXISTS(SELECT 1 FROM messages WHERE conversation_id=c.id AND local_id=?)`)
   .bind(id,AWAY_REPLY,AWAY_AUTHOR,normalisedContent,now,message.conversation_id,actor.projectId,row.revision,message.id,AWAY_REPLY),
  env.DB.prepare('UPDATE conversations SET revision=revision+1,last_message_id=?,updated_at=? WHERE id=? AND EXISTS(SELECT 1 FROM messages WHERE id=?)').bind(id,now,message.conversation_id,id),
  // Delivered on insert: open widgets and inboxes receive it through the socket, and no follow-up ever runs for it.
  env.DB.prepare('INSERT INTO conversation_outbox(project_id,conversation_id,message_id,created_at,delivered_at) SELECT project_id,conversation_id,id,created_at,created_at FROM messages WHERE id=?').bind(id),
 ]})
 return admitted.accepted&&admitted.results![0].meta.changes?id:null
}

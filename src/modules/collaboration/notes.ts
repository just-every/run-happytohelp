import {agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {HTTPException} from 'hono/http-exception'
import type {SqlGuard} from '../../platform/integration-authority'
import type {Actor,Env} from '../../platform/env'
import {requiredString,id} from '../../platform/db'
import {publishActivity} from '../conversations/activity'
import {notifyTicketEvent} from '../integrations/triggers'
import {assertPublicReplyPlaceholders} from '../macros/placeholders'
import {replacedNote} from './note-read'
import {prepareNoteMedia} from './note-media'
import {collaborationGuard,memberIds,type CollaborationAuthority} from './authority'

/** Canonical persisted mention syntax; names are ordinary note text, IDs provide identity. */
export function mentionedUserIds(content:string){return [...new Set([...content.matchAll(/@\[([^\]\n]{1,120})\]\(user:([^\s)\n]{1,200})\)/g)].map(match=>match[2]))]}
export async function createNote(env:Env,actor:Actor,conversationId:string,body:Record<string,unknown>,authority:CollaborationAuthority,notes?:SqlGuard){
 if(!body||typeof body!=='object'||Array.isArray(body))throw new HTTPException(400,{message:'Provide a note.'})
 const content=requiredString(body.content,'content',50000),mentions=memberIds(mentionedUserIds(content))
 // Explicit IDs must describe exactly the note's visible mentions, never hidden notifications.
 if(body.mention_ids!==undefined){const supplied=memberIds(body.mention_ids);if(supplied.length!==mentions.length||supplied.some(id=>!mentions.includes(id)))throw new HTTPException(400,{message:'Mention recipients must match the teammates selected in the note.'})}
 assertPublicReplyPlaceholders(content)
 const media=await prepareNoteMedia(env,actor,conversationId,body.media_ids)
 const replaces=body.replaces===undefined?undefined:await ownEarlierNote(env,actor,conversationId,body.replaces,authority)
 if(replaces&&!notes)throw new HTTPException(409)
 const guard=await collaborationGuard(env,actor,conversationId,mentions,authority,'conversations.notes'),key=id(),now=Date.now()
 const result=await env.DB.batch([
  env.DB.prepare(`INSERT INTO conversation_notes(id,conversation_id,user_id,content,created_at) SELECT ?,?,?,?,? WHERE EXISTS(${guard.sql}) AND EXISTS(${media.guard.sql})
   ${notes?`AND EXISTS(${notes.sql})`:''} ${replaces?`AND EXISTS(${replaces.sql})`:''}`).bind(key,conversationId,actor.id,content,now,...guard.params,...media.guard.params,...(notes?.params??[]),...(replaces?.params??[])),
  env.DB.prepare('INSERT INTO conversation_note_mentions(note_id,user_id,created_at) SELECT n.id,j.value,? FROM conversation_notes n JOIN json_each(?) j WHERE n.id=?').bind(now,JSON.stringify(mentions),key),
  env.DB.prepare('INSERT INTO conversation_note_media(note_id,media_id) SELECT n.id,j.value FROM conversation_notes n JOIN json_each(?) j WHERE n.id=?').bind(JSON.stringify(media.ids),key),
  env.DB.prepare("INSERT INTO audit_events(id,project_id,at,category,action,outcome,actor_type,actor_id,source,target_type,target_id,detail_json) SELECT ?,?,?,'data','conversation.note_created','succeeded','user',?,?,'note',?,? WHERE EXISTS(SELECT 1 FROM conversation_notes WHERE id=?)").bind(crypto.randomUUID(),actor.projectId,now,actor.id,authority.source??'dashboard',key,JSON.stringify({conversationId,mentionIds:mentions,attachmentCount:media.ids.length}),key),
  // A person who sends a note has used the saved reply that opened in the note box. A reply saved for the customer stays, and an
  // agent's note uses up nothing.
  ...(authority[nativeAgentAuthority]?[]:[env.DB.prepare("DELETE FROM macro_drafts WHERE project_id=? AND conversation_id=? AND actor_id=? AND reply_type='note' AND EXISTS(SELECT 1 FROM conversation_notes WHERE id=?)").bind(actor.projectId,conversationId,actor.id,key)]),
  ...(authority[nativeAgentAuthority]?[agentOperation(env,authority as NativeAgentAuthority,'conversation',conversationId,{sql:'EXISTS(SELECT 1 FROM conversation_notes WHERE id=?)',params:[key]},{note_id:key,...(replaces?{replaces:replaces.note}:{})})]:[]),
 ])
 if(!result[0].meta.changes)throw new HTTPException(409,{message:'Conversation access changed. Reload and try again.'})
 await publishActivity(env,actor.projectId,conversationId,'note')
 await notifyTicketEvent(env,{projectId:actor.projectId,conversationId,event:mentions.length?'mention':'ticket_updated',eventId:key,actorId:actor.id,recipientIds:mentions,source:'native'})
 return {id:key,type:'INTERNAL_NOTE',payload:content,content,agent_id:actor.id,conversation_id:conversationId,bucket_id:conversationId,created_at:new Date(now).toISOString(),mention_ids:mentions,media:media.media}
}
/** An agent may put a note in the place of one that an agent of the same person left on the same ticket, never of one a person wrote. */
async function ownEarlierNote(env:Env,actor:Actor,conversationId:string,value:unknown,authority:CollaborationAuthority){
 const note=requiredString(value,'replaces',200)
 const sql=`SELECT 1 FROM h2h_agent_operations op JOIN conversation_notes n ON n.id=json_extract(op.result_json,'$.note_id')
  WHERE op.project_id=? AND op.target_type='conversation' AND op.target_id=? AND op.sponsor_id=? AND n.id=? AND n.conversation_id=op.target_id
  AND op.tool='happytohelp.conversations.note' AND n.user_id=op.sponsor_id`
 const params=[actor.projectId,conversationId,actor.id,note]
 if(!authority[nativeAgentAuthority]||!await env.DB.prepare(sql).bind(...params).first())
  throw new HTTPException(400,{message:'replaces must be the id of a note you left on this ticket yourself, as happytohelp.notes.read gives it.'})
 // Check ownership again and require the predecessor to be current under the same
 // transaction as the note and its receipt, even for a caller with a fresh read.
 return {note,params,sql:sql+` AND NOT ${replacedNote('op.project_id','op.target_id')}`}
}

import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {Actor,AppEnv} from '../../platform/env'
import {scope} from '../management/common'
import {availableTicketSql,invalid,ticketAuthority} from '../tickets/model'

export const draftEditorRoutes=new Hono<AppEnv>()
const path='/projects/:projectId/conversations/:conversationId/macro-draft/editors/:editorId'

draftEditorRoutes.on(['PUT','DELETE'],path,async c=>{
 const actor=await scope(c) as Actor,sessionHash=c.get('sessionHash')
 const {conversationId,editorId}=c.req.param()
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(editorId))invalid('Expected a UUIDv4 editor ID')
 const guard=await ticketAuthority(c.env,actor,{sessionHash},'conversations.reply',conversationId)
 if(c.req.method==='DELETE'){
  const result=await c.env.DB.prepare(`DELETE FROM reply_draft_editors
   WHERE project_id=? AND conversation_id=? AND actor_id=? AND editor_id=? AND EXISTS(${guard.sql})`)
   .bind(actor.projectId,conversationId,actor.id,editorId,...guard.params).run()
  return c.json({released:result.meta.changes>0})
 }
 // Reopening a retained edit can rebind its own key to a new native session.
 const result=await c.env.DB.prepare(`INSERT INTO reply_draft_editors(project_id,conversation_id,actor_id,editor_id,session_hash)
  SELECT c.project_id,c.id,?,?,? FROM conversations c WHERE c.project_id=? AND c.id=? AND ${availableTicketSql()} AND EXISTS(${guard.sql})
  ON CONFLICT(project_id,conversation_id,actor_id,editor_id) DO UPDATE SET session_hash=excluded.session_hash`)
  .bind(actor.id,editorId,sessionHash,actor.projectId,conversationId,...guard.params).run()
 if(!result.meta.changes)throw new HTTPException(404)
 return c.json({reserved:true})
})

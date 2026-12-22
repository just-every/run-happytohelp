import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {tagKey} from '../move-in/readers/common'
import {availableTicketSql,ticketAuthority,type TicketAuthority} from './model'

export type WorkspaceTag={id:string;name:string}
/** Names match without regard to case, as the workspace keeps them. */
export const findTag=(env:Env,projectId:string,name:string)=>env.DB.prepare('SELECT id,name FROM workspace_tags WHERE project_id=? AND normalized_name=?').bind(projectId,tagKey(name)).first<WorkspaceTag>()

/** Finds the workspace tag with this name, or creates it for a ticket this person may change now. */
export async function ticketTag(env:Env,actor:Actor,conversationId:string,value:unknown,authority:TicketAuthority,version:number|null=null):Promise<WorkspaceTag>{
 const name=typeof value==='string'?value.trim():''
 if(!name||name.length>80)throw new HTTPException(400,{message:'Tag names must contain 1–80 characters'})
 const guard=await ticketAuthority(env,actor,authority,'conversations.manage',conversationId)
 await env.DB.prepare(`INSERT INTO workspace_tags(id,project_id,name,normalized_name) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM conversations c WHERE c.id=? AND c.project_id=? AND c.status_category<>'closed' AND c.ticket_version=coalesce(?,c.ticket_version) AND ${availableTicketSql()}) AND EXISTS(${guard.sql}) ON CONFLICT(project_id,normalized_name) DO NOTHING`)
  .bind(crypto.randomUUID(),actor.projectId,name,tagKey(name),conversationId,actor.projectId,version,...guard.params).run()
 const tag=await findTag(env,actor.projectId,name)
 if(!tag)throw new HTTPException(409,{message:'Ticket or authority changed. Refresh before adding a tag.'})
 return tag
}

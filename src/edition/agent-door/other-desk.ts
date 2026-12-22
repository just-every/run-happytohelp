import type {Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {otherDeskSql,otherDeskView} from '../../modules/move-in/other-desk'
import {actorFor} from './read'

/** Inside a ticket that came from another product: where else its customer may be served, before anybody answers. */
export async function withOtherDesk<T extends {ticket:object}>(env:Env,ctx:ToolContext,ticketId:string,read:T){
 const {projectId}=await actorFor(env,ctx)
 const row=await env.DB.prepare(`SELECT c.status_category status,${otherDeskSql} desk FROM conversations c WHERE c.id=? AND c.project_id=?`).bind(ticketId,projectId).first<{status:string;desk:string|null}>()
 const other_desk=otherDeskView(row?.desk,row?.status??'')
 return other_desk?{...read,ticket:{...read.ticket,other_desk}}:read
}

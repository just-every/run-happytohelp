import type {Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index.ts'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index.ts'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {afterId,idPage,pageSize} from './id-page'
import {staffProject} from './support-reads'

/** Current members a ticket can be assigned to, by ID and name only. With a ticket,
 * the people whose role sees it and, when it is in a group, that group's members:
 * the rule assignment itself applies (tickets/mutate-validation.ts). */
export async function teammates(env:Env,ctx:ToolContext,args:{id?:string;cursor?:string}){
 const search=args.id===undefined?'teammates':'teammates:'+args.id
 const after=await afterId(search,args.cursor),actor=await staffProject(env,ctx)
 let ticket=''
 const params:unknown[]=[actor.projectId,after]
 if(args.id!==undefined){
  if(!await env.DB.prepare(`SELECT 1 FROM conversations c WHERE c.project_id=? AND c.id=? AND ${ticketScopeSql('?')}`).bind(actor.projectId,args.id,actor.id).first())throw new ToolRefusal('not_found')
  ticket=`AND EXISTS(SELECT 1 FROM conversations c WHERE c.project_id=m.project_id AND c.id=? AND ${ticketScopeSql('m.user_id')}
   AND (c.group_id IS NULL OR EXISTS(SELECT 1 FROM ticket_group_members g WHERE g.project_id=c.project_id AND g.group_id=c.group_id AND g.user_id=m.user_id)))`
  params.push(args.id)
 }
 const rows=await env.DB.prepare(`SELECT u.id,u.name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.project_id=? AND u.id>? ${ticket} ORDER BY u.id LIMIT ?`)
  .bind(...params,pageSize+1).all<{id:string;name:string|null}>()
 const {page,next_cursor}=await idPage(search,rows.results)
 return {teammates:page,next_cursor}
}

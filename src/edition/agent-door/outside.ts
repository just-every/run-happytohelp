import type {Env} from '../../platform/env'
import {excludedWorkspaceSql,outsiderSql} from '../../modules/integrations/turn-authority'
import {waitsSince} from '../../modules/move-in/other-desk'
import {ToolRefusal,outsideTool,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {heardThere,leftOut} from './outside-desk-heard'
import {accessFor} from './read'
import {withSupportReadEffects} from './read-effects'
import {visibleTicketSql,waitingTurnSql} from './waiting-turn'

/** The door refuses to answer at all when an id is not plain. An import can bring such an id, so it is left out here. */
const plainId=(column:string)=>`length(${column})<=200 AND ${column} NOT GLOB '*[^A-Za-z0-9_.:-]*'`

/** People who wrote and still wait, by the message that waits: the same turn, with the same id, as needs_reply shows.
 * It starts at the index of customer messages by time, so a look reads what is new and not the whole queue. */
const waitingSince=(since:string)=>`SELECT w.id,w.conversation_id,w.created_at
 FROM messages w INDEXED BY switch_on_messages
 CROSS JOIN conversations c ON c.id=w.conversation_id
 JOIN contacts author ON author.project_id=w.project_id AND author.id=w.actor_id
 JOIN contacts requester ON requester.project_id=w.project_id AND requester.id=c.contact_id
 WHERE w.project_id=? AND w.actor_role='contact' AND w.created_at>=? AND ${visibleTicketSql}
 AND ${plainId('w.id')} AND ${plainId('c.id')}
 AND ${outsiderSql('author')} AND ${outsiderSql('requester')}
 AND json_extract(author.metadata_json,'$.is_blocked') IS NOT 1 AND json_extract(requester.metadata_json,'$.is_blocked') IS NOT 1
 AND NOT EXISTS(SELECT 1 FROM memberships own JOIN users u ON u.id=own.user_id WHERE own.project_id=w.project_id AND u.email=author.email COLLATE NOCASE)
 AND NOT EXISTS(SELECT 1 FROM projects here LEFT JOIN project_settings ps ON ps.project_id=here.id WHERE here.id=w.project_id AND (${excludedWorkspaceSql('ps','here.id')}))
 AND w.id=(${waitingTurnSql(since)})
 ORDER BY w.created_at,w.id LIMIT ?`

export function outsideTools(env:Env):ToolDefinition[]{
 const prepared=new WeakMap<Record<string,unknown>,{person:string;record:unknown}>()
 const tool=outsideTool('happytohelp',['CONVERSATION-001'],async({since,limit},ctx:ToolContext)=>{
  // A connected application holds a list of its own tickets and learns of no other.
  if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
  const {actor,access}=await accessFor(env,ctx),{projectId}=actor,from=Date.parse(since),out=leftOut(env,ctx,access,projectId,from)
  const [here,known]=await env.DB.batch([env.DB.prepare(waitingSince(await waitsSince(env))).bind(projectId,from,projectId,'',actor.id,limit),...(out?[out]:[])])
  const events=(here!.results as {id:string;conversation_id:string;created_at:number}[]).map(row=>({id:row.id,kind:'wrote',at:new Date(row.created_at).toISOString(),waits:true,
   open:{tool:'happytohelp.conversations.read',args:{id:row.conversation_id}}}))
  // The owner is a teammate, so an empty answer says that nobody waits in a kept desk, and it is not asked further.
  if(!known?.results.length)return events
  return [...events,...await heardThere(env,projectId,from,limit,known.results as {email:string}[])].sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:0).slice(0,limit)
 })
 const description=`${tool.description} Here that is customers who wrote and wait, on tickets kept here and in the Zendesk or Freshdesk the company keeps.`
 return [withSupportReadEffects(env,{...tool,description,async classify(args,ctx){
  prepared.set(args,{person:ctx.person.id,record:(await tool.run(args,ctx)).result})
  return tool.classify(args,ctx)
 }},prepared)]
}

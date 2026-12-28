import {createHash} from 'node:crypto'
import type {Env} from '../../platform/env'
import type {MemberAccess} from '../../modules/access/gate'
import {excludedWorkspaceSql} from '../../modules/integrations/turn-authority'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import type {OutsideEvent} from '../../vendor/agent-base/modules/agent-door/outside'
import {READ} from './outside-desk-names'
import {maySeeDesk} from './outside-desk-shared'

const sha=(value:string)=>createHash('sha256').update(value).digest('hex')
/** Takes the project and a time. The store notes `heard_at` once for each message a customer waits with (migration 381). */
export const heardSql=`t.project_id=? AND t.state='waiting' AND t.heard_at>=?
 AND NOT EXISTS(SELECT 1 FROM projects here LEFT JOIN project_settings ps ON ps.project_id=here.id WHERE here.id=t.project_id AND (${excludedWorkspaceSql('ps','here.id')}))`
export const withoutApproval=`NOT EXISTS(SELECT 1 FROM agent_door_approvals a WHERE json_extract(a.saved,'$.args.id')=+t.id AND json_extract(a.saved,'$.args.last_message_id')=+t.last_public_id
   AND json_extract(a.saved,'$.args.last_message_id') IS NOT NULL)`
export const omitted=(out:readonly {email:string}[])=>JSON.stringify(out.map(({email})=>sha(email.trim().toLowerCase())))
export const waitingSql=`${heardSql} AND coalesce(t.customer_hash,'') NOT IN (SELECT value FROM json_each(?))
  AND NOT EXISTS(SELECT 1 FROM outside_writes w WHERE w.project_id=t.project_id AND w.ticket_id=t.id AND w.base_id=t.last_public_id AND w.state='done')
  AND ${withoutApproval}`
export const heardId=(desk:{vendor:string;account:string},number:string,message:string)=>
 sha(`outside:${desk.vendor}:${desk.account}:${number}:${message}`)

/** Whose ticket in the kept desk wakes nobody, as with a ticket kept here: teammates and blocked people. They are read only when
 * somebody waits there. Null when whoever connected the agent may not see that desk. */
export const excludedPeople=(env:Env,projectId:string,since:number)=>env.DB.prepare(`WITH waits AS MATERIALIZED (SELECT 1 FROM outside_tickets t WHERE ${heardSql} LIMIT 1)
  SELECT u.email FROM waits CROSS JOIN memberships m CROSS JOIN users u WHERE m.project_id=? AND u.id=m.user_id
  UNION ALL SELECT ct.email FROM waits CROSS JOIN contacts ct WHERE ct.project_id=? AND json_extract(ct.metadata_json,'$.is_blocked') IS 1 AND ct.email IS NOT NULL`)
  .bind(projectId,since,projectId,projectId)
export const leftOut=(env:Env,ctx:ToolContext,access:MemberAccess,projectId:string,since:number)=>maySeeDesk(ctx,access)?excludedPeople(env,projectId,since):null

/** Customers who wait in the desk the company keeps, by the message that waits, from when HappyToHelp learnt of it. One is out as soon
 * as the agent's note or answer to that message is there, or was put to the owner, whatever became of it: nobody starts on it twice.
 * The id is made of the desk, the ticket and the message, so it stays the same when the desk is connected anew. */
export async function heardThere(env:Env,projectId:string,since:number,limit:number,out:readonly {email:string}[],latest=false,ticket?:string):Promise<OutsideEvent[]>{
 const {results}=await env.DB.prepare(`SELECT t.id,t.number,t.last_public_id,t.heard_at,d.vendor,d.account FROM outside_tickets t JOIN outside_desks d ON d.project_id=t.project_id
  WHERE ${waitingSql}${ticket?' AND t.id=?':''}
  ORDER BY t.heard_at ${latest?'DESC':'ASC'},t.id LIMIT ?`).bind(projectId,since,omitted(out),...ticket?[ticket]:[],limit)
  .all<{id:string;number:string;last_public_id:string;heard_at:number;vendor:string;account:string}>()
 return results.map(row=>({id:heardId(row,row.number,row.last_public_id),kind:'wrote',at:new Date(row.heard_at).toISOString(),waits:true,open:{tool:READ,args:{id:row.id}}}))
}

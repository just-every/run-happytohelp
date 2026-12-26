import type {Actor,Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import type {EarlierMail,RepeatCheck} from './repeated-files'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {humanTurn} from './requester'
import {skip,type Recipient,type Skipped} from './start-people'

/** Shorter than a day, so that a daily reminder in the same words still goes out. */
const repeatHours=20
interface Audience {recipients:Recipient[];skipped:Skipped[]}
/** Leaves out who was just sent this very message. An agent whose first call had no clear end calls again with a new key, and every
 * call opens conversations of its own, so it would reach them twice. Mail that failed or bounced has to be sent again, and somebody
 * who has written since is answered afresh. */
export async function withoutRepeats(env:Env,actor:Actor,ctx:Pick<ToolContext,'operationId'>,{subject,content,check}:{subject:string;content:string;check:RepeatCheck},{recipients,skipped}:Audience):Promise<Audience>{
 const {results}=await env.DB.prepare(`SELECT c.contact_id,CASE WHEN ${ticketScopeSql('?')} THEN c.id END id,${check.columns} FROM conversations c
  JOIN operator_ticket_commands cmd ON cmd.project_id=c.project_id AND cmd.conversation_id=c.id AND cmd.local_id>='agent-door:' AND cmd.local_id<'agent-door;'
  JOIN messages sent ON sent.project_id=c.project_id AND sent.conversation_id=c.id AND sent.local_id=cmd.local_id
  WHERE c.project_id=? AND c.contact_id IN (SELECT value FROM json_each(?)) AND c.created_at>? AND c.subject=? AND sent.content=? AND sent.erased_at IS NULL
  AND substr(cmd.local_id,1,length(?))<>? AND ${check.where}
  AND NOT EXISTS(SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.revision>sent.revision AND m.actor_role='contact' AND ${humanTurn})
  ORDER BY unclear`).bind(actor.id,actor.projectId,JSON.stringify(recipients.map(person=>person.id)),Date.now()-repeatHours*3600000,subject,content,
   `agent-door:${ctx.operationId}:`,`agent-door:${ctx.operationId}:`).all<{contact_id:string;id:string|null}&EarlierMail>()
 const before=new Map<string,{id:string|null;unclear:boolean}>()
 for(const row of results){
  const match=await check.match(row)
  if(match&&!before.get(row.contact_id)?.unclear)before.set(row.contact_id,{id:row.id,unclear:match==='unclear'})
 }
 return {recipients:recipients.filter(person=>!before.has(person.id)),skipped:[...skipped,...recipients.flatMap(person=>{
  const earlier=before.get(person.id)
  return earlier?[{...skip(person.person,earlier.unclear?'may_have_it':'already_written',person.id),...(earlier.id?{conversation_id:earlier.id}:{})}]:[]
 })]}
}

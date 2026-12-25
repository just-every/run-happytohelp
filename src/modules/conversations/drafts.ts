import {replaceableDraft} from '../macros/draft'
import {draftWords} from '../../edition/agent-door/corrections/drafts'
import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../platform/agent-authority'
import {availableTicketSql,getTicket,ticketAuthority,type TicketAuthority} from '../tickets/model'
import type {SqlGuard} from '../../platform/integration-authority'
import {requiredString} from '../../platform/db'

export const reviewedDraftGuards=Symbol('reviewed draft grant')
export type DraftAuthority=TicketAuthority&{[reviewedDraftGuards]?:SqlGuard[]}

/** The native composer owns one slot per person. Its opaque id is a compare-and-swap
 * version, including when the current draft came from a macro. No delivery work is admitted. */
export async function saveReplyDraft(env:Env,actor:Actor,conversationId:string,input:{content:unknown;draft_id:string|null;revision:number;last_message_id:string|null},authority:DraftAuthority){
 const content=requiredString(input.content,'content',50000)
 const guard=await ticketAuthority(env,actor,authority,'conversations.reply')
 const ticket=await getTicket(env,actor,conversationId)
 if(input.draft_id!==null)await replaceableDraft(env,actor,conversationId,ticket.brand_id??actor.projectId)
 const version=crypto.randomUUID(),now=Date.now()
 // Check each grant predicate under the same D1 transaction as the draft.
 // Splitting the statements keeps installation-bound grants within D1's SQL limits.
 const assertions=(authority[reviewedDraftGuards]??[]).map(check=>
  env.DB.prepare('INSERT INTO ik_d1_assertions(ok) SELECT 0 WHERE NOT coalesce(('+check.sql+'),0)').bind(...check.params))
 const result=await env.DB.batch([
  ...assertions,
  env.DB.prepare(`INSERT INTO macro_drafts(project_id,conversation_id,actor_id,usage_id,draft_id,content,reply_type,unresolved_json,media_ids_json,updated_at)
   SELECT c.project_id,c.id,?,NULL,?,?,'public','[]','[]',? FROM conversations c
   WHERE c.id=? AND c.project_id=? AND c.revision=? AND c.last_message_id IS ? AND c.status_category<>'closed' AND ${availableTicketSql()}
   AND EXISTS(${guard.sql}) AND (SELECT coalesce(draft_id,usage_id) FROM macro_drafts WHERE project_id=c.project_id AND conversation_id=c.id AND actor_id=?) IS ?
   ON CONFLICT(project_id,conversation_id,actor_id) DO UPDATE SET usage_id=NULL,draft_id=excluded.draft_id,content=excluded.content,reply_type=excluded.reply_type,unresolved_json='[]',media_ids_json='[]',updated_at=excluded.updated_at`)
   .bind(actor.id,version,content,now,conversationId,actor.projectId,input.revision,input.last_message_id,...guard.params,actor.id,input.draft_id),
  ...(authority[nativeAgentAuthority]?[agentOperation(env,authority as NativeAgentAuthority,'conversation',conversationId,{sql:'EXISTS(SELECT 1 FROM macro_drafts WHERE project_id=? AND conversation_id=? AND actor_id=? AND draft_id=?)',params:[actor.projectId,conversationId,actor.id,version]},{draft_id:version}),...draftWords(env,actor.projectId,conversationId,version,content,now)]:[]),
 ]).catch(error=>{
  if(assertions.length&&String(error).includes('IMPORT_ATOMIC_GUARD'))throw new HTTPException(409,{message:'The grant changed before the draft could be saved.'})
  throw error
 })
 if(!result[assertions.length].meta.changes)throw new HTTPException(409,{message:'Draft, conversation or authority changed. Read the current draft before editing.'})
 // Only identifiers enter the door's durable replay receipt. Content is read afresh
 // through the native draft service, after current ownership and erasure checks.
 return {id:version,conversation_id:conversationId,revision:input.revision}
}

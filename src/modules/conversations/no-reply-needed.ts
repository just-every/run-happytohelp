import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {agentOperation,type NativeAgentAuthority} from '../../platform/agent-authority'
import {collaborationGuard} from '../collaboration/authority'
import {publishActivity} from './activity'

const mark='agent-marked'
export type MarkRefusal='not_an_email'|'marked_by_sender'|'mark_unchanged'

/** An agent says that one customer email needs no reply because a machine wrote it, or takes
 * that back. Every reader follows the receipt's classification, so only that and the turn it
 * was counted as change. A mark the mail itself carried is never taken back. The ticket's
 * status stays as it is, and a count already sent to the Business stays sent. */
export async function setNoReplyNeeded(env:Env,actor:Actor,input:{id:string;messageId:string;noReplyNeeded:boolean},authority:NativeAgentAuthority):Promise<MarkRefusal|null>{
 const {id,messageId,noReplyNeeded}=input,{projectId}=actor
 const receipt=`FROM inbound_emails r JOIN messages m ON m.id=r.message_id AND m.project_id=r.project_id AND m.conversation_id=r.conversation_id
  WHERE r.project_id=? AND r.conversation_id=? AND r.message_id=? AND m.actor_role='contact' AND m.erased_at IS NULL AND json_valid(coalesce(r.evidence_json,'{}'))`
 const params=[projectId,id,messageId]
 const current=await env.DB.prepare(`SELECT r.automatic,json_extract(r.evidence_json,'$.agent_mark') marked ${receipt}`).bind(...params).first<{automatic:number;marked:string|null}>()
 if(!current)return 'not_an_email'
 if(current.automatic&&current.marked===null)return 'marked_by_sender'
 if(Boolean(current.automatic)===noReplyNeeded)return 'mark_unchanged'
 const guard=await collaborationGuard(env,actor,id,[],authority,'conversations.manage'),operation=crypto.randomUUID()
 const done='EXISTS(SELECT 1 FROM audit_events WHERE id=?)'
 const reasons="coalesce(json_extract(evidence_json,'$.reasons'),'[]')"
 const mail=env.DB.prepare(noReplyNeeded
  ?`UPDATE inbound_emails SET automatic=1,evidence_json=json_set(coalesce(evidence_json,'{}'),'$.reasons',json(json_insert(${reasons},'$[#]','${mark}')),
    '$.agent_mark',coalesce((SELECT t.origin FROM customer_turns t WHERE t.message_id=inbound_emails.message_id),'unknown')) WHERE project_id=? AND conversation_id=? AND message_id=? AND ${done}`
  :`UPDATE inbound_emails SET automatic=0,evidence_json=json_remove(json_set(evidence_json,'$.reasons',json((SELECT json_group_array(value) FROM json_each(${reasons}) WHERE value<>'${mark}'))),'$.agent_mark')
    WHERE project_id=? AND conversation_id=? AND message_id=? AND ${done}`).bind(...params,operation)
 // An unsent count waits with the mark. The relay checks its authority again before it sends one.
 const turn=env.DB.prepare(noReplyNeeded
  ?`UPDATE customer_turns SET origin='automatic_email',state=CASE WHEN state='pending' THEN 'excluded' ELSE state END,next_at=CASE WHEN state='pending' THEN NULL ELSE next_at END WHERE project_id=? AND conversation_id=? AND message_id=? AND ${done}`
  :`UPDATE customer_turns SET origin=(SELECT json_extract(r.evidence_json,'$.agent_mark') FROM inbound_emails r WHERE r.project_id=customer_turns.project_id AND r.message_id=customer_turns.message_id),
    state=CASE WHEN state='excluded' AND event_key IS NOT NULL THEN 'pending' ELSE state END,next_at=CASE WHEN state='excluded' AND event_key IS NOT NULL THEN committed_at ELSE next_at END WHERE project_id=? AND conversation_id=? AND message_id=? AND ${done}`).bind(...params,operation)
 const [admitted]=await env.DB.batch([
  env.DB.prepare(`INSERT INTO audit_events(id,project_id,at,category,action,outcome,actor_type,actor_id,source,target_type,target_id,detail_json)
   SELECT ?,?,?,'data',?,'succeeded','user',?,'api','message',?,'{}' WHERE EXISTS(${guard.sql}) AND EXISTS(SELECT 1 ${receipt} AND r.automatic=? AND (r.automatic=0 OR json_extract(r.evidence_json,'$.agent_mark') IS NOT NULL))`)
   .bind(operation,projectId,Date.now(),noReplyNeeded?'conversation.no_reply_needed':'conversation.reply_needed',actor.id,messageId,...guard.params,...params,current.automatic),
  agentOperation(env,authority,'conversation',id,{sql:done,params:[operation]},{message_id:messageId}),
  ...(noReplyNeeded?[mail,turn]:[turn,mail]),
 ])
 if(!admitted.meta.changes)throw new HTTPException(409,{message:'The message changed. Read the ticket again.'})
 await publishActivity(env,projectId,id,'message')
 return null
}

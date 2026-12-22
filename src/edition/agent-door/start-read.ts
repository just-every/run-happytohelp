import type {Actor,Env} from '../../platform/env'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {agentMessageMailSql} from '../../modules/integrations/message-mail-status'
import {replyMailStatus} from './reply-mail-status'

/** Every conversation the call behind this receipt started, and what happened to each person's mail.
 * The call's messages share the first part of their local id. */
export async function startedPeople(env:Env,actor:Actor,messageId:string){
 const {results}=await env.DB.prepare(`SELECT c.contact_id id,cmd.conversation_id,m.id message_id,${agentMessageMailSql} mail,o.delivered_at
  FROM messages receipt JOIN operator_ticket_commands own ON own.project_id=receipt.project_id AND own.conversation_id=receipt.conversation_id AND own.local_id=receipt.local_id
  JOIN operator_ticket_commands cmd ON cmd.project_id=own.project_id AND cmd.actor_id=own.actor_id
   AND cmd.local_id>=substr(own.local_id,1,length(own.local_id)-32) AND cmd.local_id<substr(own.local_id,1,length(own.local_id)-33)||';'
  JOIN conversations c ON c.id=cmd.conversation_id AND c.project_id=cmd.project_id
  JOIN messages m ON m.project_id=cmd.project_id AND m.conversation_id=cmd.conversation_id AND m.local_id=cmd.local_id
  LEFT JOIN conversation_outbox o ON o.message_id=m.id
  WHERE receipt.project_id=? AND receipt.id=? AND ${ticketScopeSql('?')} AND ${contactAvailableSql()} ORDER BY cmd.created_at,cmd.conversation_id`)
  .bind(actor.projectId,messageId,actor.id).all<{id:string;conversation_id:string;message_id:string;mail:string|null;delivered_at:number|null}>()
 return results.map(({mail,delivered_at,...person})=>({...person,
  email_status:!mail&&delivered_at===null?{state:'queued',detail:'Waiting to be sent.'}:replyMailStatus(mail)}))
}

import type {Actor,Env} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {mailNotSentSql} from '../../modules/integrations/message-mail-status'
import {untoldAmong} from './facts-told'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'
import {committedReplyMailStatus} from './reply-mail-status'
import {humanTurn} from './requester'

export interface SentReply {id:string;conversation_id:string;revision:number;operation:string;recipientDigest:string}

/** The reply that already carries these words on this ticket, while no person has written since. An approved reply is
 * sent by itself, and an agent that then calls again with a new key would send it twice. A reply whose email failed or
 * bounced is not one: it has to be sent again. */
export async function repeatedReply(env:Env,actor:Actor,conversationId:string,content:string){
 const row=await env.DB.prepare(`SELECT sent.id,sent.conversation_id,sent.revision,op.id operation,json_extract(op.result_json,'$.notification_recipient_digest') recipientDigest
  FROM conversations c JOIN messages sent ON sent.conversation_id=c.id AND sent.project_id=c.project_id
  JOIN message_authorship a ON a.message_id=sent.id AND a.project_id=sent.project_id AND a.source_kind='business-agent'
  JOIN h2h_agent_operations op ON op.id=a.source_id AND op.project_id=sent.project_id AND op.tool=?
  WHERE c.id=? AND c.project_id=? AND sent.content=? AND sent.erased_at IS NULL
  AND NOT EXISTS(SELECT 1 FROM media f WHERE f.message_id=sent.id)
  AND NOT EXISTS(SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.revision>sent.revision AND m.actor_role='contact' AND ${humanTurn})
  AND NOT ${mailNotSentSql('sent.id')}
  ORDER BY sent.revision DESC LIMIT 1`).bind(REPLY_TOOL,conversationId,actor.projectId,content).first<SentReply>()
 return row
}

/** Raised before any policy decision, so a repeat asks nobody and sends nothing. plain-answers returns it as the sent reply. */
export async function replyAlreadySent(env:Env,actor:Actor,sent:SentReply,tells:unknown){
 // Nothing is sent, so nothing is marked. Say so when a fact named here is still news.
 const untold=await untoldAmong(env,actor.projectId,tells)
 const facts=untold?` ${untold===1?'One fact':`${untold} facts`} named in tells ${untold===1?'is':'are'} still marked as not told: this call marked nothing. If that reply already said it, use happytohelp.facts.update with told true. If not, send other words with tells.`:''
 const mail=await committedReplyMailStatus(env,actor.projectId,sent.id)
 // While the provider refuses mail for now, the reply waits here and is sent by itself.
 const words=mail.state==='sending'?'This reply already has these words, and its email is still on its way: email_status says how it stands.':'These words already went to the customer in this reply, and the customer has not written since.'
 return new ToolRefusal('reply_already_sent',undefined,{message:{id:sent.id,conversation_id:sent.conversation_id,revision:sent.revision,effects:'processed',
  already_sent:words+' Nothing was sent again and nothing more needs to be done. To say something more, use other words.'+facts,
  email_status:mail},operation:sent.operation})
}

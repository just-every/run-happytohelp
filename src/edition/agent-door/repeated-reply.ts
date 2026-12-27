import type {Actor,Env} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {untoldAmong} from './facts-told'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'
import {committedReplyMailStatus,replyMailStatus} from './reply-mail-status'
import {humanTurn} from './requester'
import {mailAcceptedSql,mailNotSentSql} from '../../modules/integrations/message-mail-status'
import type {EarlierMail,RepeatCheck} from './repeated-files'

interface Reply {id:string;conversation_id:string;revision:number;operation:string}
interface SentReply extends Reply {unconfirmed:boolean;partly:boolean;mail?:string|null}

/** The reply that already carries these words on this ticket, while no person has written since. An approved reply is
 * sent by itself, and an agent that then calls again with a new key would send it twice. A reply whose email failed or
 * bounced is not one: it has to be sent again, unless another copy of it may have arrived, because a reply goes to
 * everybody on the ticket at once. With files it is the same reply when the same files went with it. While nobody knows
 * whether that one arrived, the words alone are a repeat too. */
export async function repeatedReply(env:Env,actor:Actor,conversationId:string,content:string,check:RepeatCheck,recipientDigest:string){
 const {results}=await env.DB.prepare(`SELECT sent.id,${check.columns},${mailNotSentSql('sent.id')} partly,sent.conversation_id,sent.revision,op.id operation,
   json_extract(op.result_json,'$.notification_recipient_digest') recipientDigest
  FROM conversations c JOIN messages sent ON sent.conversation_id=c.id AND sent.project_id=c.project_id
  JOIN message_authorship a ON a.message_id=sent.id AND a.project_id=sent.project_id AND a.source_kind='business-agent'
  JOIN h2h_agent_operations op ON op.id=a.source_id AND op.project_id=sent.project_id AND op.tool=?
  WHERE c.id=? AND c.project_id=? AND sent.content=? AND sent.erased_at IS NULL
  AND (${check.where}${check.hasFiles?'':` OR NOT EXISTS(SELECT 1 FROM media f WHERE f.project_id=sent.project_id AND f.conversation_id=sent.conversation_id AND f.message_id=sent.id) AND ${mailAcceptedSql('sent.id')}`})
  AND NOT EXISTS(SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.project_id=c.project_id AND m.revision>sent.revision AND m.actor_role='contact' AND ${humanTurn})
  ORDER BY sent.revision DESC`).bind(REPLY_TOOL,conversationId,actor.projectId,content).all<Reply&EarlierMail&{partly:number;recipientDigest:string|null}>()
 for(const row of results){
  // A different audience makes a new reply. Missing audience evidence cannot confirm an earlier file send.
  if(row.recipientDigest!==recipientDigest&&(!check.hasFiles||row.recipientDigest))continue
  const match=await check.match(row)
  if(match){
   const {id,conversation_id,revision,operation}=row
   return {id,conversation_id,revision,operation,unconfirmed:check.hasFiles&&(!row.recipientDigest||match==='unclear'),partly:!check.hasFiles&&!!row.partly,mail:check.hasFiles?row.mail:undefined}
  }
 }
 return null
}

/** Raised before any policy decision, so a repeat asks nobody and sends nothing. plain-answers returns it as the sent reply. */
export async function replyAlreadySent(env:Env,actor:Actor,sent:SentReply,tells:unknown){
 // Nothing is sent, so nothing is marked. Say so when a fact named here is still news.
 const untold=await untoldAmong(env,actor.projectId,tells)
 const marked=untold?` ${untold===1?'One fact':`${untold} facts`} named in tells ${untold===1?'is':'are'} still marked as not told: this call marked nothing.`:''
 const facts=marked&&marked+' If that reply already said it, use happytohelp.facts.update with told true. If not, send other words with tells.'
 const mail=sent.mail===undefined?await committedReplyMailStatus(env,actor.projectId,sent.id):replyMailStatus(sent.mail)
 if(sent.partly)return new ToolRefusal('reply_unconfirmed',undefined,{uncertain:true,
  reason:'These words are already in this ticket. At least one copy of the email with them failed or bounced, and another was accepted or may still arrive, so somebody may have it. Nothing was sent again.'+marked,
  next:'Do not send these words again, with this key or another. Ask the owner to check each copy with the mail provider.',
  message:{id:sent.id,conversation_id:sent.conversation_id,revision:sent.revision,email_status:mail}})
 if(sent.unconfirmed||mail.state==='uncertain'||mail.state==='unavailable')return new ToolRefusal('reply_unconfirmed',undefined,{uncertain:true,
  reason:sent.unconfirmed?'An earlier reply with these words has a file. Its mail status does not confirm every copy. Nothing was sent again.'+facts:'These words are already in this ticket, and nobody knows whether the email with them was sent. The customer may have it. Nothing was sent again.'+facts,
  next:'Do not send these words again, with this key or another. Tell the owner, who can look for the email at the mail provider. If it is not there, write to the customer in other words.',
  message:{id:sent.id,conversation_id:sent.conversation_id,revision:sent.revision,email_status:mail}})
 // While the provider refuses mail for now, the reply waits here and is sent by itself.
 const words=mail.state==='sending'?'This reply already has these words, and its email is still on its way: email_status says how it stands.':'These words already went to the customer in this reply, and the customer has not written since.'
 return new ToolRefusal('reply_already_sent',undefined,{message:{id:sent.id,conversation_id:sent.conversation_id,revision:sent.revision,effects:'processed',
  already_sent:words+' Nothing was sent again and nothing more needs to be done. To say something more, use other words.'+facts,
  email_status:mail},operation:sent.operation})
}

import type {Env} from '../../platform/env'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'
import {replyMailProblem,type ReplyMailProblem} from '../../modules/integrations/reply-readiness'
import {notificationAddress,type NotificationContact} from '../../modules/integrations/notification-recipients'
import {readDoNotWrite,type DoNotWrite} from '../../modules/customers/do-not-write'
import {humanTurn} from './requester'

const draft='Save the answer with happytohelp.conversations.draft so a teammate can send it.'
const refusal=(code:string,reason:string,detail:string,next:string)=>new ToolRefusal(code,detail,{reason,detail,next})

export function channelRefusal(channel:string){
 return ['sms','whatsapp','instagram','messenger','slack','teams'].includes(channel)
  ?refusal('reply_channel_unsupported','channel_replies_itself',`This ticket is on ${channel}, whose own connection delivers replies.`,draft)
  :refusal('reply_channel_unsupported','channel_unsupported',`An agent cannot reply on the ${channel} channel.`,draft)
}

const mailProblems:Record<ReplyMailProblem,[detail:string,next:string]>={
 workspace_mail_off:['Email is turned off for this workspace.',`Ask an owner or admin to turn on email in Settings. ${draft}`],
 mail_not_configured:['This installation has no working email provider.',`Ask the owner to finish email setup. ${draft}`],
 mailbox_unavailable:['The mailbox chosen for this ticket is not connected for live mail.',`Ask an owner or admin to reconnect it in Settings. ${draft}`],
 replies_not_received:['The workspace cannot receive email, so the customer’s answer could not return to this ticket.',`Ask an owner or admin to finish receiving email in Settings. ${draft}`],
 reply_route_unknown:['The workspace’s receiving address could not be checked just now.','Try the same reply again in a few minutes.'],
}

/** A handed-over request reaches its customer by email alone. Another reader or a
 * copied participant never stands in for a requester who would hear nothing. */
export async function requireMailedRequester(env:Env,projectId:string,conversation:{id:string;contact_id:string;mailbox_id:string|null},contacts:NotificationContact[],recipients:readonly {id:string;email:string}[]){
 const mailed=recipients.find(recipient=>recipient.id===conversation.contact_id)
 if(!mailed){
  const requester=contacts.find(contact=>contact.id===conversation.contact_id)
  if(!requester||!notificationAddress(requester))throw refusal('recipient_unavailable','no_email_address','The requester has no usable email address.',`Add the customer’s address to their contact, or answer in the tool that sent this request. ${draft}`)
  if(JSON.parse(requester.metadata_json||'{}').portal_notification_emails===0)throw refusal('recipient_unavailable','opted_out','The requester turned off email about their requests.','Do not email them. Leave a note for the team, or answer in the tool that sent this request.')
  throw refusal('recipient_unavailable','address_not_allowed','The requester’s address is unconfirmed or belongs to the person this agent works for.',`Ask a teammate to check the address on the contact. ${draft}`)
 }
 const problem=await replyMailProblem(env,projectId,conversation,mailed.email)
 if(problem)throw refusal('reply_mail_unavailable',problem,...mailProblems[problem])
}

/** When they asked: the day they told another tool, or the message here that says so. */
export const whenAsked=async(env:Env,projectId:string,mark:DoNotWrite)=>mark.asked_at??(await env.DB.prepare('SELECT created_at FROM messages WHERE id=? AND project_id=?').bind(mark.message_id??'',projectId).first<{created_at:number}>())?.created_at??mark.at

export const ASKED_NOT='asked_not_to_be_written_to'
/** A person who asked not to be written to is answered, never written to anew. So an agent replies only on a ticket
 * where they wait for an answer, or where they have written since they asked. A teammate decides for themselves. */
export async function requireAsked(env:Env,projectId:string,conversationId:string,marked:readonly string[]){
 const marks=(await Promise.all(marked.map(id=>readDoNotWrite(env,projectId,id)))).filter(mark=>!!mark)
 // The earliest is the most lenient.
 const asked=await Promise.all(marks.map(mark=>whenAsked(env,projectId,mark)))
 const theirs=await env.DB.prepare(`SELECT 1 FROM conversations c JOIN messages m ON m.conversation_id=c.id AND m.project_id=c.project_id
  WHERE c.id=? AND c.project_id=? AND m.actor_role='contact' AND m.erased_at IS NULL AND ${humanTurn}
  AND (m.created_at>=? OR m.revision>coalesce((SELECT max(sent.revision) FROM messages sent WHERE sent.conversation_id=c.id AND sent.project_id=c.project_id
   AND sent.actor_role NOT IN ('contact','ai','system')),-1)) LIMIT 1`).bind(conversationId,projectId,Math.min(...asked)).first()
 if(!theirs)throw refusal('recipient_unavailable',ASKED_NOT,'This person asked not to be written to, and on this ticket they have written nothing since and wait for no answer.',
  'Do not write to them. Answer when they write again. If the owner still wants them told, leave a note for the team with happytohelp.conversations.note.')
}

import type {Env} from '../../platform/env'
import {emailConfigured} from './email-config'
import {previewReplyAddress} from './email-reply-address'
import {mailboxMode} from './mailboxes/mode'

/** Why an email from this ticket could not leave, or could not be answered on the
 * same ticket. Null when both work. It follows the choices notifyMessage and
 * prepareConversationEmail make for the same ticket, and sends nothing. */
export type ReplyMailProblem='workspace_mail_off'|'mail_not_configured'|'mailbox_unavailable'|'replies_not_received'|'reply_route_unknown'
export async function replyMailProblem(env:Env,projectId:string,conversation:{id:string;mailbox_id:string|null},recipient:string):Promise<ReplyMailProblem|null>{
 const [settings,mailbox]=await Promise.all([
  env.DB.prepare('SELECT is_enabled,inbound_address FROM email_settings WHERE project_id=?').bind(projectId).first<{is_enabled:number;inbound_address:string|null}>(),
  conversation.mailbox_id?env.DB.prepare('SELECT address,provider,status,cursor_json FROM mailbox_connections WHERE id=? AND project_id=?').bind(conversation.mailbox_id,projectId).first<{address:string;provider:string;status:string;cursor_json:string}>():null,
 ])
 if(settings?.is_enabled===0)return 'workspace_mail_off'
 if(conversation.mailbox_id&&(mailbox?.status!=='connected'||mailboxMode(mailbox)==='history'))return 'mailbox_unavailable'
 // A connected mailbox sends with its own connection. Every other route needs the installation's provider.
 if((!mailbox||mailbox.provider==='forwarding')&&!emailConfigured(env))return 'mail_not_configured'
 try{return await previewReplyAddress(env,mailbox?.address??settings?.inbound_address,projectId,conversation.id,recipient,true)?null:'replies_not_received'}
 catch{return 'reply_route_unknown'}
}

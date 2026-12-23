import {assertLiveMailboxSelection} from '../integrations/mailboxes/mode'
import {outboundChannel} from './outbound-ticket-channel'
import {realContactSql} from '../customers/no-requester'
import {doNotWriteRefusal,doNotWriteSql,readDoNotWrite} from '../customers/do-not-write'
import {requireTicketScope,ticketScopeSql} from '../access/ticket-scope'
import {destinationScopeSql} from '../access/destination-scope'
import {prepareOutboundConfiguration} from './outbound-configuration'
import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import type {AuditSource} from '../audit/record'
import {ticketAuthority,type TicketAuthority} from '../tickets/model'
import {apiContactIdentityGuard} from './contact-identity'
import {trackingStatement} from '../outcomes/state'
import {emailThreadingStatements} from '../integrations/email-threading'
import {emailAddress} from '../integrations/inbound-routing'
import {noticeCommand,type OutboundTicketInput} from './outbound-ticket-input'
const writableContact=`${realContactSql('ct')} AND COALESCE(json_extract(ct.metadata_json,'$.is_erasing'),0)!=1 AND COALESCE(json_extract(ct.metadata_json,'$.is_erased'),0)!=1 AND COALESCE(json_extract(ct.metadata_json,'$.is_deleted'),0)!=1 AND COALESCE(json_extract(ct.metadata_json,'$.is_blocked'),0)!=1`
/** The contact a first message to an address nobody here has yet makes. Always the same one. */
export const newRequesterId=async(projectId:string,email:string)=>`outbound-${await hashToken(JSON.stringify([projectId,email]))}`
/** Reserve one durable ticket per operator command. A lost response resumes the
 * same first-message admission; changed command content is always a conflict. */
export async function reserveOutboundTicket(env:Env,actor:Actor,caller:TicketAuthority,input:OutboundTicketInput,channel:Awaited<ReturnType<typeof outboundChannel>>=null){
 const source=caller.source??'dashboard'
 const intentHash=await hashToken(JSON.stringify(input)),conversationId=`ticket-${await hashToken(JSON.stringify([actor.projectId,actor.id,input.localId]))}`,now=Date.now(),authority=await ticketAuthority(env,actor,caller,'conversations.reply')
 if(input.mailboxId)await assertLiveMailboxSelection(env,actor.projectId,input.mailboxId)
 const existing=await env.DB.prepare('SELECT * FROM operator_ticket_commands WHERE project_id=? AND actor_id=? AND local_id=?').bind(actor.projectId,actor.id,input.localId).first<{conversation_id:string;intent_hash:string;kind:string}>()
 if(existing){if(existing.intent_hash!==intentHash)throw new HTTPException(409,{message:'Ticket command conflicts with an earlier request'});await requireTicketScope(env,actor.id,actor.projectId,existing.conversation_id);return {conversationId:existing.conversation_id,duplicate:true}}
 const contacts=channel?[{id:channel.thread.contact_id,email:channel.thread.email??null,metadata_json:channel.thread.metadata_json,do_not_write:await readDoNotWrite(env,actor.projectId,channel.thread.contact_id)?1:0}]:(await env.DB.prepare(`SELECT ct.id,ct.email,ct.metadata_json,${doNotWriteSql('ct')} do_not_write FROM contacts ct WHERE ct.project_id=? AND ${input.requesterId?'ct.id=?':'lower(ct.email)=?'} LIMIT 2`).bind(actor.projectId,input.requesterId??input.requesterEmail).all<{id:string;email:string|null;metadata_json:string;do_not_write:number}>()).results
 if(contacts.length>1)throw new HTTPException(409,{message:'Multiple contacts use this email; select the requester explicitly'})
 const selected=contacts[0],privacy=JSON.parse(selected?.metadata_json??'{}')
 if(selected&&['is_erasing','is_erased','is_deleted','is_blocked'].some(key=>privacy[key]))throw new HTTPException(409,{message:'Requester is unavailable'})
 // A call log or an internal note writes nothing to them.
 const writes=input.kind!=='call'&&input.firstComment!=='internal'
 if(writes&&selected?.do_not_write)throw new HTTPException(409,{message:doNotWriteRefusal})
 if(input.requesterId&&!selected)throw new HTTPException(404,{message:'Requester not found'})
 if(!channel&&selected&&input.requesterEmail&&selected.email?.toLowerCase()!==input.requesterEmail)throw new HTTPException(409,{message:'Requester email does not match the selected contact'})
 const toAddress=emailAddress(selected?.email??input.requesterEmail)
 if(input.kind==='email'&&!toAddress)throw new HTTPException(400,{message:'Requester needs an email address'})
 const contactId=selected?.id??(input.requesterEmail?await newRequesterId(actor.projectId,input.requesterEmail):`outbound-${await hashToken(JSON.stringify([actor.projectId,actor.id,input.localId]))}`),statements:D1PreparedStatement[]=[]
 if(!selected){const guard=apiContactIdentityGuard(actor.projectId,{email:input.requesterEmail},authority)
  statements.push(env.DB.prepare(`INSERT OR IGNORE INTO contacts(id,project_id,name,email,created_at,is_verified) SELECT ?,?,?,?,?,0 WHERE EXISTS(${guard.sql}) AND NOT EXISTS(SELECT 1 FROM contacts WHERE project_id=? AND lower(email)=?)`).bind(contactId,actor.projectId,input.requesterName||input.requesterEmail,input.requesterEmail,now,...guard.params,actor.projectId,input.requesterEmail))
 }
 const configuration=await prepareOutboundConfiguration(env,actor,input,contactId,authority.access)
 const hasMailbox=input.kind==='email'&&input.mailboxId!==null
 const mailboxGuard=hasMailbox?`AND EXISTS(SELECT 1 FROM mailbox_connections mailbox WHERE mailbox.id=? AND mailbox.project_id=ct.project_id AND mailbox.status='connected' AND coalesce(json_extract(mailbox.cursor_json,'$.mode'),'live')='live' AND (mailbox.provider='forwarding' OR mailbox.credential_cipher IS NOT NULL) AND (? IS NULL OR EXISTS(SELECT 1 FROM mailbox_addresses sender WHERE sender.mailbox_id=mailbox.id AND sender.project_id=ct.project_id AND lower(sender.address)=? AND sender.can_send=1)))`:''
 statements.push(env.DB.prepare(`INSERT OR IGNORE INTO conversations(id,project_id,contact_id,created_at,updated_at,submitter_id,submitter_type,ticket_actor_id,ticket_actor_type,ticket_source,subject,channel,assigned_to,mailbox_id,group_id) SELECT ?,ct.project_id,ct.id,?,?,?,'agent',?,'user',?,?,?,?,?,? FROM contacts ct WHERE ct.id=? AND ct.project_id=? AND ${writableContact} ${writes?`AND NOT ${doNotWriteSql('ct')}`:''} AND ct.email IS ? AND EXISTS(${authority.sql}) AND ${destinationScopeSql('?','ct','?')} ${mailboxGuard} AND ${configuration.sql} ${channel?`AND ${channel.sql}`:''}`).bind(conversationId,now,now,actor.id,actor.id,source,input.subject,input.kind==='call'?'phone':input.kind,configuration.assigneeId,input.mailboxId,configuration.groupId,contactId,actor.projectId,selected?.email??input.requesterEmail,...authority.params,actor.id,configuration.groupId,...(hasMailbox?[input.mailboxId,input.fromAddress,input.fromAddress]:[]),...configuration.params,...(channel?.args??[])))
 statements.push(env.DB.prepare(`INSERT OR IGNORE INTO operator_ticket_commands(project_id,actor_id,local_id,conversation_id,intent_hash,kind,created_at,support_thread_id) SELECT project_id,?,?,?,?,?,?,? FROM conversations WHERE id=? AND project_id=? AND contact_id=?`).bind(actor.id,input.localId,conversationId,intentHash,input.kind,now,channel?.thread.id??null,conversationId,actor.projectId,contactId))
 // The newest created ticket receives subsequent customer replies; older ticket
 // commands and authenticated inbound-event receipts retain the earlier
 // conversations’ thread links; only this pointer chooses the next inbound ticket.
 if(channel)statements.push(env.DB.prepare(`UPDATE support_channel_threads SET conversation_id=? WHERE id=? AND EXISTS(SELECT 1 FROM operator_ticket_commands WHERE conversation_id=? AND intent_hash=?)`).bind(conversationId,channel.thread.id,conversationId,intentHash))
 for(const [field,value] of Object.entries(configuration.values))if(value!==null)statements.push(env.DB.prepare(`INSERT OR IGNORE INTO ticket_field_values(project_id,conversation_id,field_id,value_json) SELECT project_id,conversation_id,?,? FROM operator_ticket_commands WHERE project_id=? AND conversation_id=? AND intent_hash=?`).bind(field,JSON.stringify(value),actor.projectId,conversationId,intentHash))
 if(input.formId||input.fields||input.groupId!==undefined||input.assigneeId!==undefined){
  const changes={form:configuration.provenance?{from:null,to:configuration.provenance.title,formId:configuration.provenance.id,version:configuration.provenance.version}:undefined,group_id:{from:null,to:configuration.groupId},assigned_to:{from:null,to:configuration.assigneeId},fields:Object.fromEntries(Object.entries(configuration.values).map(([id,value])=>[id,{from:null,to:value}]))}
  statements.push(env.DB.prepare(`INSERT OR IGNORE INTO ticket_history(id,project_id,conversation_id,actor_id,actor_type,source,at,changes_json) SELECT 'outbound-config:'||conversation_id,project_id,conversation_id,actor_id,'user',?,?,? FROM operator_ticket_commands WHERE project_id=? AND conversation_id=? AND intent_hash=?`).bind(source,now,JSON.stringify(changes),actor.projectId,conversationId,intentHash))
 }
 statements.push(env.DB.prepare(`INSERT OR IGNORE INTO audit_events(id,project_id,at,category,action,outcome,actor_type,actor_id,source,target_type,target_id,detail_json)
  SELECT 'outbound-ticket:'||conversation_id,project_id,created_at,'data','ticket.created','succeeded','user',actor_id,?,'conversation',conversation_id,json_object('kind',kind)
  FROM operator_ticket_commands WHERE project_id=? AND conversation_id=? AND intent_hash=?`).bind(source,actor.projectId,conversationId,intentHash))
 if(input.kind==='email'&&input.firstComment!=='internal')statements.push(env.DB.prepare(`INSERT OR IGNORE INTO email_message_options(project_id,conversation_id,local_id,mailbox_id,agent_id,from_address,to_address,cc_json,bcc_json,created_at) SELECT project_id,conversation_id,?,?,?,?,?,?,?,? FROM operator_ticket_commands WHERE project_id=? AND conversation_id=? AND intent_hash=?`).bind(input.localId,input.mailboxId,actor.id,input.fromAddress,toAddress,JSON.stringify(input.cc),JSON.stringify(input.bcc),now,actor.projectId,conversationId,intentHash))
 statements.push(trackingStatement(env,conversationId,true))
 if(input.kind==='email')statements.push(...emailThreadingStatements(env,{projectId:actor.projectId,conversationId,createdAt:now,keys:[{kind:'subject_token',value:`h2h:${conversationId}`,source:'native',sourceRef:'operator_ticket'}]}))
 if(input[noticeCommand])statements.push(env.DB.prepare(`UPDATE outbound_notice_commands SET receipts_json=json_insert(receipts_json,?,json_object('conversationId',?)) WHERE project_id=? AND id=? AND outcome='succeeded' AND EXISTS(SELECT 1 FROM operator_ticket_commands WHERE project_id=? AND conversation_id=? AND intent_hash=?)`).bind(`$."${input.localId}"`,conversationId,actor.projectId,input[noticeCommand],actor.projectId,conversationId,intentHash))
 const results=await env.DB.batch(statements)
 const command=await env.DB.prepare('SELECT intent_hash FROM operator_ticket_commands WHERE project_id=? AND actor_id=? AND local_id=?').bind(actor.projectId,actor.id,input.localId).first<{intent_hash:string}>()
 if(!command)await prepareOutboundConfiguration(env,actor,input,contactId,authority.access)
 if(!command)throw new HTTPException(409,{message:'Requester, mailbox or operator authority changed; reload before creating the ticket'})
 if(command.intent_hash!==intentHash)throw new HTTPException(409,{message:'Ticket command conflicts with an earlier request'})
 return {conversationId,duplicate:results[selected?0:1].meta.changes===0}
}
export async function logOutboundNote(env:Env,actor:Actor,sessionHash:string,conversationId:string,content:string,kind:'email'|'call'){
 const noteId=`${kind==='call'?'call':'initial-note'}-${conversationId}`,now=Date.now(),authority=await ticketAuthority(env,actor,{sessionHash,source:'dashboard'},'conversations.reply')
 await env.DB.prepare(`INSERT OR IGNORE INTO conversation_notes(id,conversation_id,user_id,content,created_at) SELECT ?,c.id,?,?,? FROM conversations c JOIN contacts ct ON ct.id=c.contact_id AND ct.project_id=c.project_id WHERE c.id=? AND c.project_id=? AND ${writableContact} AND ${ticketScopeSql('?')} AND EXISTS(${authority.sql})`).bind(noteId,actor.id,content,now,conversationId,actor.projectId,actor.id,...authority.params).run()
 const note=await env.DB.prepare(`SELECT n.* FROM conversation_notes n JOIN conversations c ON c.id=n.conversation_id JOIN contacts ct ON ct.id=c.contact_id AND ct.project_id=c.project_id WHERE n.id=? AND c.project_id=? AND ${writableContact} AND ${ticketScopeSql('?')} AND EXISTS(${authority.sql})`).bind(noteId,actor.projectId,actor.id,...authority.params).first()
 if(!note)throw new HTTPException(409,{message:kind==='call'?'Call log admission denied':'Initial note admission denied'})
 return note
}

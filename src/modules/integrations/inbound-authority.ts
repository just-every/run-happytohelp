import type {Actor,Env} from '../../platform/env.ts'
import {mailboxProofSql,portalMailboxSql,signedMailboxSql} from '../identity/mailbox'
import {consumedReplyGrantSql} from './notice-address-proof'
import {id} from '../../platform/db.ts'
import {contactWritableSql} from '../../platform/contact-state.ts'
import {mayReplySql} from '../access/reply-sql'
import {writableConversationSql} from '../conversation-actions/merge-read'

// A Symbol cannot arrive in a public JSON message command. Admission rechecks the
// receipt and sender authority in the transaction that commits the message.
export const inboundAuthority=Symbol('authenticated inbound email')
/** `grant`: the hash of the reply address this sender holds for the addressed
 * conversation (issued to exactly this sender), when the mail arrived through it.
 * `authenticated`: the ingress verified the From address.
 * `automatic`: a machine wrote it, so it changes nothing about who waits. */
export interface InboundAuthority {sender:string;receiptId:string;claimToken:string;raw:string;cc:string[];authenticated:boolean;grant?:string;automatic?:boolean;mailboxId?:string;mailboxAddress?:string}
const availableAs=(alias:string)=>`${contactWritableSql(alias)} AND coalesce(json_extract(${alias}.metadata_json,'$.is_blocked'),0)!=1 AND coalesce(json_extract(${alias}.metadata_json,'$.is_deleted'),0)!=1`,available=availableAs('contacts')

/** A contact's address is proven, so mail from that address is theirs, when mail
 * this desk received created the contact, or a widget signature names exactly that
 * address, or a portal link proved that mailbox. An address a widget visitor typed (`email_unproven`, set by the widget) is
 * where notifications may go, never who mail is from: otherwise an anonymous visitor
 * who types a customer's address would read that customer's mail. */
const unproven=(alias:string)=>`coalesce(json_extract(${alias}.metadata_json,'$.email_unproven'),0)=1`
export const provenAddressSql=(alias:string)=>`(${signedMailboxSql(alias)} OR coalesce(${alias}.is_verified,0)!=1 AND NOT ${unproven(alias)} OR ${portalMailboxSql(alias)})`

/** Whose incoming mail this is. An address another tool passed on (`api_asserted_by`,
 * for example from its contact form) was only typed: it receives that ticket's
 * replies, but does not claim the mailbox owner's mail until that mailbox has
 * itself written here. Otherwise two people's requests would share one history. */
export const mailboxOwnerSql=(alias:string)=>`(${provenAddressSql(alias)} AND (json_extract(${alias}.metadata_json,'$.api_asserted_by') IS NULL OR ${mailboxProofSql(alias)}))`
/** The address was only typed into another tool's form, and nothing has proven its mailbox since. */
export const typedAddressSql=(ct:string)=>`(json_extract(${ct}.metadata_json,'$.api_asserted_by') IS NOT NULL AND NOT ${mailboxProofSql(ct)})`
/** The ticket's requester is still only that typed address: its mailbox has neither
 * written here nor answered this ticket. An address an operator chose is not it. */
export const typedRequesterSql=(ct:string,conversation:string)=>`(${typedAddressSql(ct)}
 AND coalesce(json_extract(${ct}.metadata_json,'$.provided_email_source'),'')<>'operator'
 AND NOT ${consumedReplyGrantSql(ct,conversation)})`

// A contact kept apart for mail whose From could not be authenticated (below).
const UNVERIFIED_SENDER="coalesce(json_extract(metadata_json,'$.unverified_sender'),0)=1"
const ownContact=`NOT ${UNVERIFIED_SENDER} AND ${mailboxOwnerSql('contacts')}`

/** The project's contact for a sender address, created on first mail. Retained
 * history may hold two contacts with one address; the earliest keeps the mail, as
 * legacy did. A blocked, deleted or erased contact receives nothing (null). */
export async function emailContact(env:Env,projectId:string,email:string){
 return senderContact(env,projectId,email,ownContact,'{}')
}

async function senderContact(env:Env,projectId:string,email:string,kind:string,metadata:string){
 const read=()=>env.DB.prepare(`SELECT * FROM contacts WHERE project_id=? AND lower(email)=? AND ${kind} ORDER BY ${portalMailboxSql('contacts')} DESC,is_verified DESC,created_at,id LIMIT 1`).bind(projectId,email).first<any>()
 let contact=await read()
 if(!contact){
  await env.DB.prepare(`INSERT INTO contacts(id,project_id,email,metadata_json,created_at) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM contacts WHERE project_id=? AND lower(email)=? AND ${kind})`).bind(id(),projectId,email,metadata,Date.now(),projectId,email).run()
  contact=await read()
 }
 if(!contact||!await env.DB.prepare(`SELECT id FROM contacts WHERE id=? AND project_id=? AND ${available}`).bind(contact.id,projectId).first())return null
 return contact
}

/** Give a contact with no name the one their own proven mail carries. A name anybody
 * set (a teammate, an import, a widget signature or an earlier email) always stays. */
export async function nameContact(env:Env,projectId:string,contactId:string,sender:string,name:unknown){
 if(typeof name!=='string'||!name.trim())return
 await env.DB.prepare(`UPDATE contacts SET name=? WHERE id=? AND project_id=? AND lower(email)=? AND coalesce(trim(name),'')=''
  AND coalesce(trim(json_extract(metadata_json,'$.provided_name')),'')='' AND ${available}`).bind(name.trim().slice(0,200),contactId,projectId,sender).run()
}

/** The current participant or workspace member a sender address names in this
 * conversation, or null. Member authority needs `members`: an authenticated From
 * or possession of that member's reply address. A contact whose address is not
 * proven (typed into the widget or another tool's form, or a verified visitor's unsigned email) writes here
 * only through the reply address issued to it for this conversation (`granted`):
 * whoever reads that mailbox was sent this thread and is answering it. Fresh mail
 * from that address, or mail to another thread, goes to its own email contact. */
/** A member whose role cannot reply publicly (a collaborator, or a custom role without it) never writes to a thread by email. */
export async function emailActor(env:Env,projectId:string,conversation:any,sender:string,members:boolean,granted:boolean):Promise<Actor|null>{
 const people=members?(await env.DB.prepare(`SELECT u.id,m.role FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.project_id=? AND lower(u.email)=? AND ${mayReplySql('m')} LIMIT 2`).bind(projectId,sender).all<{id:string;role:Actor['role']}>()).results:[]
 const contacts=(await env.DB.prepare(`SELECT ct.id FROM contacts ct WHERE ct.project_id=? AND lower(ct.email)=? AND ${granted?'1':mailboxOwnerSql('ct')} AND ${availableAs('ct')} AND (ct.id=? OR EXISTS(SELECT 1 FROM conversation_participants cp WHERE cp.conversation_id=? AND cp.contact_id=ct.id))`).bind(projectId,sender,conversation.contact_id,conversation.id).all<{id:string}>()).results
 if(people.length+contacts.length!==1)return null
 if(people[0])return {id:people[0].id,role:people[0].role,projectId}
 return {id:contacts[0].id,contactId:contacts[0].id,role:'contact',projectId}
}

/** A reply from a preferred notification address (`provided_email`), through the
 * reply address issued to it for this conversation, is the reply of the primary
 * contact or participant holding that preference; the primary contact first. */
export async function preferredAddressActor(env:Env,projectId:string,conversation:any,sender:string):Promise<Actor|null>{
 const contacts=(await env.DB.prepare(`SELECT ct.id FROM contacts ct WHERE ct.project_id=? AND lower(json_extract(ct.metadata_json,'$.provided_email'))=? AND ${availableAs('ct')} AND (ct.id=? OR EXISTS(SELECT 1 FROM conversation_participants cp WHERE cp.conversation_id=? AND cp.contact_id=ct.id)) ORDER BY ct.id=? DESC LIMIT 2`).bind(projectId,sender,conversation.contact_id,conversation.id,conversation.contact_id).all<{id:string}>()).results
 const contact=contacts[0]?.id===conversation.contact_id||contacts.length===1?contacts[0]:null
 return contact?{id:contact.id,contactId:contact.id,role:'contact',projectId}:null
}

/** Shared by selection, retry and guarded creation. Bind project, primary contact
 * and receiving mailbox as ?1 through ?3. Imported history needs a local message other
 * than automatic mail. A request typed into a form, here or in another tool, takes
 * only its own answers: anybody can type an address. As in inbound-origin, before receipt completion the local
 * id and conversation identify the admitted message. */
export const freshMailThreadSql=(alias:string)=>`${alias}.project_id=?1 AND ${alias}.contact_id=?2
 AND ${alias}.resolved_at IS NULL AND ${alias}.status_category<>'closed'
 AND (?3 IS NULL OR ${alias}.mailbox_id=?3) AND ${writableConversationSql(alias)}
 AND NOT EXISTS(SELECT 1 FROM request_form_submissions form WHERE form.conversation_id=${alias}.id AND form.project_id=${alias}.project_id)
 AND ${alias}.channel<>'api' AND ${alias}.channel NOT LIKE 'api:%'
 AND (NOT EXISTS(SELECT 1 FROM move_in_conversations imported WHERE imported.project_id=${alias}.project_id AND imported.conversation_id=${alias}.id)
  OR EXISTS(SELECT 1 FROM messages written WHERE written.conversation_id=${alias}.id AND written.project_id=${alias}.project_id
   AND NOT EXISTS(SELECT 1 FROM move_in_message_sources moved WHERE moved.message_id=written.id)
   AND NOT EXISTS(SELECT 1 FROM inbound_emails mail WHERE mail.project_id=written.project_id
    AND mail.local_id=written.local_id AND mail.automatic=1
    AND (mail.message_id=written.id OR (mail.message_id IS NULL AND mail.conversation_id=written.conversation_id)))))`

/** Keep a failed delivery's destination if still eligible, otherwise select afresh. */
export async function openEmailConversation(env:Env,projectId:string,contactId:string,mailboxId?:string|null,retryId?:string|null){
 const query=`SELECT * FROM conversations c WHERE ${freshMailThreadSql('c')}`
 const args=[projectId,contactId,mailboxId??null]
 if(retryId){
  const prior=await env.DB.prepare(query+' AND c.id=?4').bind(...args,retryId).first<any>()
  if(prior)return prior
 }
 return env.DB.prepare(query+' ORDER BY c.updated_at DESC,c.id LIMIT 1').bind(...args).first<any>()
}

/** The latest ticket we answered to this mailbox: what an automatic answer that names no thread
 * answers. Any status, because it never reopens one. A request another tool passed on with this
 * address counts once a reply address was issued to it. */
export async function answeredEmailConversation(env:Env,projectId:string,contactId:string,sender:string,mailboxId?:string|null,retryId?:string|null){
 return env.DB.prepare(`SELECT * FROM conversations c WHERE c.project_id=?1 AND c.contact_id IN (SELECT ?2 UNION ALL
   SELECT ct.id FROM contacts ct WHERE ct.project_id=?1 AND lower(ct.email)=?5 AND json_extract(ct.metadata_json,'$.api_asserted_by') IS NOT NULL AND ${availableAs('ct')})
  AND (c.contact_id=?2 OR EXISTS(SELECT 1 FROM email_reply_grants issued WHERE issued.project_id=c.project_id AND issued.conversation_id=c.id AND lower(issued.recipient)=?5)) AND (?3 IS NULL OR c.mailbox_id=?3) AND ${writableConversationSql('c')}
  AND EXISTS(SELECT 1 FROM messages answer WHERE answer.conversation_id=c.id AND answer.project_id=c.project_id AND answer.actor_role NOT IN ('contact','system')
   AND NOT EXISTS(SELECT 1 FROM move_in_message_sources moved WHERE moved.message_id=answer.id))
  ORDER BY c.id IS ?4 DESC,c.updated_at DESC,c.id LIMIT 1`).bind(projectId,contactId,mailboxId??null,retryId??null,sender).first<any>()
}

/** CC recipients the sender may add. Workspace addresses, members and contacts that
 * cannot take part are skipped; none of them refuses the message. They join as
 * `cc_header` participants, which a Cc header alone never proves (participant-proof.ts). */
export async function ccContacts(env:Env,projectId:string,conversation:any,addresses:string[],skipped:ReadonlySet<string>){
 const contacts:string[]=[]
 for(const address of addresses){
  if(skipped.has(address))continue
  if(await workspaceAddress(env,projectId,address))continue
  const contact=await emailContact(env,projectId,address)
  if(contact&&contact.id!==conversation.contact_id)contacts.push(contact.id)
 }
 return contacts
}
/** An address of this workspace itself: a mailbox, a sender or a teammate's own. */
export async function workspaceAddress(env:Env,projectId:string,address:string){
 return Boolean(await env.DB.prepare(`SELECT 1 FROM mailbox_addresses WHERE project_id=?1 AND lower(address)=?2 UNION ALL SELECT 1 FROM email_settings WHERE project_id=?1 AND (lower(inbound_address)=?2 OR lower(from_address)=?2)
  UNION ALL SELECT 1 FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.project_id=?1 AND lower(u.email)=?2 LIMIT 1`).bind(projectId,address).first())
}

import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {emailAddress,mailbox} from './inbound-routing'
import {receivingState} from './inbound-capability'
import {replySubaddress,replyToken} from './reply-token'

/** The conversation's contact or a participant holding the recipient's address (as its email or preferred address).
 * Both arms read those contacts by key, so the grant reads the thread's own people, not the workspace's contacts. */
const recipientContact=(alias:string)=>`(lower(${alias}.email)=? OR lower(json_extract(${alias}.metadata_json,'$.provided_email'))=?) AND coalesce(json_extract(${alias}.metadata_json,'$.is_erasing'),0)!=1 AND coalesce(json_extract(${alias}.metadata_json,'$.is_erased'),0)!=1 AND coalesce(json_extract(${alias}.metadata_json,'$.is_blocked'),0)!=1`

/** Stable per-recipient possession proof. Gateway authentication alone proves
 * which service posted a message, not ownership of an SMTP envelope address.
 * None is issued for a mailbox that cannot receive mail: a reply there would be lost. */
export async function previewReplyAddress(env:Env,address:unknown,projectId:string,conversationId:string,recipient:string,requireKnownRoute=false){
 const base=mailbox(address),email=emailAddress(recipient),secret=env.INBOUND_EMAIL_TOKEN||env.INTEGRATION_ENCRYPTION_KEY
 if(!base||!email||typeof secret!=='string'||!secret)return undefined
 const route=await receivingState(env,base)
 if(requireKnownRoute&&route.reason==='dns_unknown')throw new Error('The reply route could not be verified')
 if(!route.ready)return undefined
 const token=await replyToken(secret,['reply-v1',projectId,conversationId,email],base)
 return {address:replySubaddress(base,token),token,email}
}

export async function recipientReplyAddress(env:Env,address:unknown,projectId:string,conversationId:string,recipient:string,allowUnscoped=false){
 const route=await previewReplyAddress(env,address,projectId,conversationId,recipient)
 if(!route)return undefined
 const {email,token}=route,digest=await hashToken(token)
 await env.DB.prepare(`INSERT OR IGNORE INTO email_reply_grants(token_hash,project_id,conversation_id,recipient,created_at)
  SELECT ?,c.project_id,c.id,?,? FROM conversations c JOIN contacts primary_contact ON primary_contact.id=c.contact_id AND primary_contact.project_id=c.project_id
  WHERE c.id=? AND c.project_id=? AND coalesce(json_extract(primary_contact.metadata_json,'$.is_erasing'),0)!=1 AND coalesce(json_extract(primary_contact.metadata_json,'$.is_erased'),0)!=1
  AND (? OR EXISTS(SELECT 1 FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.project_id=c.project_id AND lower(u.email)=?)
   OR EXISTS(SELECT 1 FROM contacts ct WHERE ct.id=c.contact_id AND ct.project_id=c.project_id AND ${recipientContact('ct')})
   OR EXISTS(SELECT 1 FROM conversation_participants cp WHERE cp.conversation_id=c.id AND EXISTS(SELECT 1 FROM contacts ct WHERE ct.id=cp.contact_id AND ct.project_id=c.project_id AND ${recipientContact('ct')})))`)
  .bind(digest,email,Date.now(),conversationId,projectId,allowUnscoped?1:0,email,email,email,email,email).run()
 if(!await env.DB.prepare('SELECT 1 FROM email_reply_grants WHERE token_hash=? AND project_id=? AND conversation_id=? AND recipient=?').bind(digest,projectId,conversationId,email).first())return undefined
 return route.address
}

/** The reply address this ticket issued to exactly this recipient. */
export async function issuedReplyGrant(env:Env,projectId:string,conversationId:string,recipient:string){
 return (await env.DB.prepare('SELECT token_hash FROM email_reply_grants WHERE project_id=? AND conversation_id=? AND lower(recipient)=? ORDER BY created_at DESC LIMIT 1').bind(projectId,conversationId,recipient).first<{token_hash:string}>())?.token_hash
}

/** The thread and recipient a reply address was issued for. Whether the sender may
 * use it is decided against that recipient by the inbound policy. */
export async function replyGrant(env:Env,projectId:string,token:string){
 return env.DB.prepare('SELECT conversation_id,lower(recipient) recipient FROM email_reply_grants WHERE token_hash=? AND project_id=?').bind(await hashToken(token),projectId).first<{conversation_id:string;recipient:string}>()
}

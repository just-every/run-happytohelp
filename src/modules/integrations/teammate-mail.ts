import type {Actor,Env} from '../../platform/env'
import {id} from '../../platform/db'
import {writableConversationSql} from '../conversation-actions/merge-read'
import {companyDomain} from '../identity/workspace-defaults'
import {trackingStatement} from '../outcomes/tracking'
import {mayReplySql} from '../access/reply-sql'
import {emailContact,workspaceAddress} from './inbound-authority'

/** A teammate writes to a client from their own mailbox, with this desk in copy, and names no ticket. The client is the
 * customer and the mail is the team's first message to them. Each such mail opens its own ticket.
 * Null when nobody outside the company is addressed: then the teammate asks this desk something, like any customer. */
export async function teammateTicket(env:Env,mail:{projectId:string;mailboxId:string|null;from:string;own:(string|null)[];addressed:(string|null)[];recordId:string;claimToken:string;retryId?:string|null}){
 const member=await env.DB.prepare(`SELECT u.id,m.role FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.project_id=? AND lower(u.email)=? AND ${mayReplySql('m')} LIMIT 1`).bind(mail.projectId,mail.from).first<{id:string;role:Actor['role']}>()
 if(!member)return null
 const company=new Set([mail.from,...mail.own].map(address=>address&&companyDomain(address)).filter(Boolean))
 for(const address of mail.addressed as string[]){
  if(address===mail.from||mail.own.includes(address)||company.has(companyDomain(address))||await workspaceAddress(env,mail.projectId,address))continue
  const actor:Actor={...member,projectId:mail.projectId},contact=await emailContact(env,mail.projectId,address)
  if(!contact)return {actor,conversation:null}
  const read=(ticket:string)=>env.DB.prepare(`SELECT * FROM conversations c WHERE c.id=? AND c.project_id=? AND c.contact_id=? AND c.status_category<>'closed' AND ${writableConversationSql('c')}`).bind(ticket,mail.projectId,contact.id).first<any>()
  const prior=mail.retryId&&await read(mail.retryId);if(prior)return {actor,conversation:prior}
  const key=id(),now=Date.now()
  await env.DB.batch([
   env.DB.prepare("INSERT INTO conversations(id,project_id,contact_id,created_at,updated_at,mailbox_id,submitter_id,submitter_type,ticket_actor_id,ticket_actor_type) VALUES(?1,?2,?3,?4,?4,?5,?6,'agent',?6,'user')").bind(key,mail.projectId,contact.id,now,mail.mailboxId,member.id),
   env.DB.prepare('UPDATE inbound_emails SET conversation_id=? WHERE id=? AND claim_token=?').bind(key,mail.recordId,mail.claimToken),
   trackingStatement(env,key,true),
  ])
  return {actor,conversation:await read(key)}
 }
 return null
}

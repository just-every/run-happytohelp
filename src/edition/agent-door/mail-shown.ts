import type {Actor,Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {agentMailChoice,plainLine} from '../../modules/integrations/agent-mail-words'
import {agentMails,type AgentMailDraft} from '../../modules/integrations/agent-mail'
import {mailDigest} from '../../modules/integrations/email-sender'
import {typedRequesterSql} from '../../modules/integrations/inbound-authority'
import {followupContactsSql,notificationContactsSql} from '../../modules/integrations/notification-contacts'
import {messageNotificationRecipients,type NotificationContact} from '../../modules/integrations/notification-recipients'
import type {Person} from '../../vendor/agent-base/modules/agent-door/types'

type Made=Awaited<ReturnType<typeof agentMails>>
/** Stored beside a message a person approved when no mail could leave for it: a mail that could leave later was never shown. */
const nothingShown='none'
const digests=async({mails,off}:Made)=>off?nothingShown:(await Promise.all(mails.map(({mail})=>mailDigest(mail)))).join(' ')

/** A formatted signature in words, with each link's address. Its mark changes with its look, which words cannot show. */
async function signatureWords(html:string){
 const plain=html.replace(/<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi,(_,a,b,c,words)=>`${words} (${a??b??c}) `)
  .replace(/<img\b[^>]*>/gi,' [picture] ').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ').replace(/ ([,.;:])/g,'$1').trim()
 return `Signature in the formatted view: ${plain} (look ${(await hashToken(html)).slice(0,6)})`
}
const subjectShown=(subject:string)=>`Subject: ${subject.replace(/\[H2H:the-new-ticket\]$/,'[H2H: number of the new ticket]')}`

export interface ShownMail {
 /** What the request says of the mail. The mail's own words are the last line, after its sender and subject. */
 items:string[]
 /** The mails that may leave on the yes of the people in `approvers`, or empty when nobody was asked. */
 digest:string
 made:Made
}
/** The mail an agent asks to send, for the request a person answers. The words above it can depend on who says yes, so the
 * request shows the one and names the other. `chat`: somebody also reads the words in the chat or the portal. */
export async function shownMail(env:Env,draft:AgentMailDraft,approvers:readonly Pick<Person,'id'>[],chat:boolean):Promise<ShownMail>{
 const {by}=await agentMailChoice(env,draft.projectId),ids=approvers.map(person=>person.id)
 const made=await agentMails(env,draft,by?[by.id]:[])
 const leaves=by&&!ids.includes(by.id)?()=>agentMails(env,draft,ids):()=>made
 const digest=ids.length&&draft.recipients.length?await digests(await leaves()):''
 if(!made.mails.length)return {made,digest,items:[...(made.off?[`No email leaves for this. ${made.off}.`]:[]),draft.content]}
 const [{mail},...others]=made.mails
 return {made,digest,items:[
  ...(chat?['In the chat and the customer portal they read only the agent’s words, with nothing above or below them.']:[]),
  ...others.map(({to,mail:other})=>other.text===mail.text?`To ${to.join(', ')} with another ${subjectShown(other.subject)}`:`To ${to.join(', ')} it leaves so:\n${subjectShown(other.subject)}\n${other.text}`),
  ...(by?[`${by.name} chose the line about AI for mail that they approve themselves. If somebody else says yes, it reads: ${plainLine}`]:[]),
  ...(mail.signatureHtml?[await signatureWords(mail.signatureHtml)]:[]),
  `From: ${mail.from}`,subjectShown(mail.subject),mail.text]}
}

/** The same mail for a reply that waits, from what is saved now. Null when its ticket is gone. */
export async function replyDraft(env:Env,actor:Pick<Actor,'id'|'projectId'>,args:{id:string;content:string;media_ids?:readonly string[];file_ids?:readonly string[];follow_up?:boolean}):Promise<AgentMailDraft|null>{
 const [tickets,contacts,sender,typed]=await env.DB.batch<any>([
  env.DB.prepare('SELECT subject,mailbox_id FROM conversations WHERE id=? AND project_id=?').bind(args.id,actor.projectId),
  env.DB.prepare(`${args.follow_up?followupContactsSql:notificationContactsSql} WHERE c.id=? AND c.project_id=? ORDER BY ct.id=c.contact_id DESC,ct.id`).bind(args.id,actor.projectId),
  env.DB.prepare('SELECT id,email FROM users WHERE id=?').bind(actor.id),
  env.DB.prepare(typedAddressSql(!!args.follow_up)).bind(args.id,actor.projectId)])
 const ticket=tickets!.results[0]
 if(!ticket)return null
 return draftOf(actor,{id:args.id,...ticket},args,messageNotificationRecipients(contacts!.results as NotificationContact[],sender!.results[0],'business-agent').recipients,typed!.results,!!args.follow_up)
}
/** The requester while their address was only typed into a form. That mail carries no words of the form. */
export const typedAddressSql=(followUp:boolean)=>`SELECT ct.id,ct.email FROM conversations c JOIN contacts ct ON ct.id=c.contact_id AND ct.project_id=c.project_id
 WHERE c.id=? AND c.project_id=? AND ${typedRequesterSql('ct',followUp?"''":'c.id')}`
export const draftOf=(actor:Pick<Actor,'id'|'projectId'>,ticket:{id:string;subject:string;mailbox_id:string|null},args:{content?:unknown;media_ids?:unknown;file_ids?:unknown},recipients:readonly {email:string}[],typed:readonly {email:string|null}[],followUp:boolean):AgentMailDraft=>({
 projectId:actor.projectId,actorId:actor.id,conversationId:followUp?null:ticket.id,filesOf:ticket.id,mailboxId:ticket.mailbox_id,subject:ticket.subject,content:String(args.content),mediaIds:(args.media_ids??[]) as string[],fileIds:(args.file_ids??[]) as string[],
 recipients:recipients.map(({email})=>({email,typed:typed.some(contact=>contact.email?.toLowerCase()===email.toLowerCase())}))})

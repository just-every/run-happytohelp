import {isNoRequester} from '../customers/no-requester'
import {hashToken} from '../../platform/auth'
import {mailboxAddress} from '../../platform/mailbox'
export const agentRecipientsChanged='Customer email recipients changed after the agent reply was authorized'
export type NotificationContact={id:string;project_id?:string;email:string|null;metadata_json?:string;is_verified?:number;external_id?:string|null;notice_grant_proven?:number;notice_eligible?:number;do_not_write?:number;widget_contact_id?:string}
const mailbox=(value:unknown)=>typeof value==='string'&&value.length<=254&&/^[^\s@<>(),:;"\\]+@[^\s@<>(),:;"\\]+\.[^\s@<>(),:;"\\]+$/.test(value.trim())?value.trim().toLowerCase():null
const metadata=(contact:NotificationContact)=>JSON.parse(contact.metadata_json||'{}')

/** Human reply delivery honours a collected preference. Automatic mail uses
 * customerNoticeAddress instead. Neither changes canonical identity or authority.
 * Mail with no usable From names nobody to answer: its contact is notified only at
 * an address an operator chose for it. */
export function notificationAddress(contact:NotificationContact){if(isNoRequester(contact))return null;const flags=metadata(contact);return mailbox(flags.provided_email)||(flags.unusable_from?null:mailbox(contact.email))}

/** Automatic ticket notices cannot inherit an unproven reply preference. A signed
 * widget identity proves its canonical address, even after it types a preference.
 * K3 also allows the widget's own canonical address on its own widget ticket. Old
 * preferences with no recorded source stay available for human replies only. */
export function customerNoticeAddress(contact:NotificationContact,widgetContactId?:string){
 if(isNoRequester(contact))return null
 const flags=metadata(contact)
 if(flags.provided_email_source==='operator')return mailboxAddress(flags.provided_email)
 const signed=contact.is_verified===1&&mailbox(contact.external_id)===mailbox(contact.email)
 return flags.unusable_from||(flags.unverified_sender||flags.email_unproven)&&!signed&&!contact.notice_grant_proven&&contact.id!==widgetContactId?null:mailbox(contact.email)
}

/** Only an actual teammate's persisted message may honour an unproven Reply-To.
 * AI may run as a person, and API messages carry an operator role without a user;
 * neither conveys human recipient choice. Business-authored messages use the
 * same verified or operator-approved address policy as other automated mail. */
export function messageNotificationRecipients(contacts:NotificationContact[],sender:NotificationContact|undefined,role:string,senderContactId?:string){
 const human=!!sender&&['owner','admin','operator'].includes(role)
 const selected=notificationRecipients(human?contacts:contacts.filter(contact=>contact.notice_eligible===1),sender,senderContactId,
  human?notificationAddress:contact=>customerNoticeAddress(contact,contact.widget_contact_id),human||role==='business-agent')
 const byId=new Map(contacts.map(contact=>[contact.id,contact]))
 return {...selected,recipients:selected.recipients.map(person=>{
  const contact=byId.get(person.id)!,flags=metadata(contact)
  const destination=mailbox(flags.provided_email)===person.email&&flags.provided_email_source==='operator'?'operator':
   human&&mailbox(flags.provided_email)?flags.provided_email_source==='reply_to'?'reply_to':'preference':'canonical'
  return {...person,destination}
 })}
}

/** Deduplicate by destination after applying safety and author exclusions. Automatic mail leaves
 * alone a person who asked not to be written to; only a direct answer by a teammate or an agent
 * still reaches them. */
export function notificationRecipients(contacts:NotificationContact[],sender:NotificationContact|undefined,senderContactId:string|undefined,address:(contact:NotificationContact)=>string|null,direct=false){
 const senderEmails=new Set<string>()
 if(sender)for(const value of [sender.email,metadata(sender).provided_email]){const email=mailbox(value);if(email)senderEmails.add(email)}
 const excluded=new Set(senderEmails)
 const recipients:{id:string;email:string}[]=[]
 let senderAddress=false,leftAlone=false
 for(const contact of contacts){
  const flags=metadata(contact)
  if(isNoRequester(contact)||contact.id===senderContactId||flags.is_erasing||flags.is_erased||flags.is_deleted||flags.is_blocked||flags.portal_notification_emails===0)continue
  const email=address(contact)
  if(email&&contact.do_not_write&&!direct){leftAlone=true;continue}
  if(email&&senderEmails.has(email))senderAddress=true
  if(email&&!excluded.has(email)){recipients.push({id:contact.id,email});excluded.add(email)}
 }
 return {recipients,state:recipients.length?'not_recorded':leftAlone?'do_not_write':senderAddress?'sender_address':'no_recipient'}
}

/** A request another tool handed over through the workspace API. Email is its only way back to the customer. */
export const apiRequestChannel=(channel:string)=>channel==='api'||channel.startsWith('api:')
export const businessReplyChannel=(channel:string)=>channel==='email'||channel==='widget'||apiRequestChannel(channel)

/** Bind a Business reply's native fan-out without retaining a second address list. */
export function notificationRecipientDigest(channel:string,recipients:readonly {id:string;email:string}[]){
 return hashToken(JSON.stringify([channel,recipients.map(({id,email})=>[id,email])]))
}

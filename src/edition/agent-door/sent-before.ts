import type {Actor,Env} from '../../platform/env'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {storedSha256} from '../../modules/agent-files/fingerprint'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {publicFileSql} from '../../modules/conversations/public-files'
import {agentMessageMailSql} from '../../modules/integrations/message-mail-status'
import type {JsonSchema} from '../../vendor/agent-base/modules/agent-door/index'
import {targetId} from './input'
import {replyMailStatus} from './reply-mail-status'

/** What an agent learns before it sends a file: which earlier mails of this workspace carried exactly these bytes, whatever their words
 * and whoever wrote them. It is information. It refuses nothing and asks nobody: a reminder with the bill, or one leaflet for many, is
 * ordinary mail. */
const compared=40,shown=10,atOnce=4
interface Candidate {message_id:string;object_key:string;size:number;readable:number}
interface Mail {ticket_id:string;at:number;contact_id:string;mail:string|null;copies:string}
interface Copy {contact:string|null;address:string}
export interface For {contactId:string|null;email:string|null}

/** The copies the mail made, one for each address. */
const copies=`email_deliveries d WHERE d.project_id=m.project_id AND d.id>='message:'||m.id||':notification' AND d.id<'message:'||m.id||':notification;'`
const queued='EXISTS(SELECT 1 FROM conversation_outbox o WHERE o.message_id=m.id AND o.delivered_at IS NULL)'
const candidates=`SELECT m.id message_id,f.object_key,f.size,${ticketScopeSql('?')} readable
 FROM media f JOIN messages m ON m.id=f.message_id AND m.project_id=f.project_id AND m.conversation_id=f.conversation_id
 JOIN conversations c ON c.id=m.conversation_id AND c.project_id=m.project_id JOIN contacts ct ON ct.id=c.contact_id AND ct.project_id=c.project_id
 WHERE f.project_id=? AND f.size=? AND f.message_id IS NOT NULL AND m.actor_role NOT IN ('contact','system') AND ${publicFileSql} AND ${contactAvailableSql()}
 AND (${queued} OR EXISTS(SELECT 1 FROM ${copies}))
 ORDER BY (ct.id IS ? OR lower(ct.email) IS ?) DESC,m.created_at DESC,m.id LIMIT ${compared+1}`

const words={
 none:'No earlier mail from here is known to have carried exactly these bytes.',
 same:'An earlier mail to this person carried exactly these bytes: email_status says what became of it. A reminder may carry them again. Do not send a second copy by mistake.',
 other:'An earlier mail to somebody else carried exactly these bytes. If this file is meant for one person, such as a bill, check whose it is before you send it. The same leaflet for many people is ordinary.',
 unknown:'Nobody knows whether at least one of these mails left. Ask the owner to look for it at the mail provider before you send this person another copy.',
 elsewhere:'A mail on a ticket that you may not read carried exactly these bytes too. Nothing more is said about it here. If this file is meant for one person, ask the owner before you send it.',
 incomplete:'Not every earlier file of this size could be compared, so there may be more.',
}
const flag={type:'boolean'}
export const sentBeforeSchema:JsonSchema={type:'object',description:'The earlier mails from this workspace that carried exactly these bytes, by an agent or a teammate, whatever their words, also when nobody knows whether they left. It is information for you: it changes no approval and refuses nothing. says puts it in words.',
 properties:{says:{type:'string'},mails:{type:'array',description:'Those on tickets that you may read: to this person first, then the newest.',items:{type:'object',properties:{ticket_id:targetId,
   to_this_person:{type:'boolean',description:'Whether a copy went to the person this file is for.'},to:{type:'array',items:{type:'string'},description:'The addresses, when you may read people.'},at:{type:'string'},
   email_status:{type:'object',properties:{state:{type:'string'},detail:{type:'string'}},required:['state'],additionalProperties:false}},required:['ticket_id','to_this_person','at','email_status'],additionalProperties:false}},
  on_other_tickets:{...flag,description:'true: a mail on a ticket that you may not read carried them too.'},incomplete:{...flag,description:'true: there are more, or not every earlier file of this size could be compared.'}},
 required:['says','mails'],additionalProperties:false}

/** Of files with the same size, those with the same bytes. A stored file that cannot be read now says nothing either way. */
async function sameBytes(env:Env,rows:readonly Candidate[],sha256:string){
 const same:Candidate[]=[];let unread=false
 for(let at=0;at<rows.length;at+=atOnce){
  const part=rows.slice(at,at+atOnce),found=await Promise.all(part.map(row=>storedSha256(env,row).catch(()=>null)))
  found.forEach((value,index)=>{if(value===sha256)same.push(part[index]!);else if(!value)unread=true})
 }
 return {same,unread}
}

export async function sentBefore(env:Env,actor:Pick<Actor,'id'|'projectId'>,file:{size:number;sha256:string},person:For,seesPeople:boolean){
 const {results}=await env.DB.prepare(candidates).bind(actor.id,actor.projectId,file.size,person.contactId,person.email).all<Candidate>()
 const {same,unread}=await sameBytes(env,results.slice(0,compared),file.sha256)
 const own=[...new Set(same.filter(row=>row.readable).map(row=>row.message_id))],elsewhere=same.some(row=>!row.readable)
 const rows=own.length?(await env.DB.prepare(`SELECT c.id ticket_id,m.created_at at,c.contact_id,${agentMessageMailSql} mail,
   (SELECT json_group_array(json_object('contact',(SELECT slot.contact_id FROM notification_delivery_contacts slot WHERE slot.delivery_id=d.id),'address',d.recipient)) FROM ${copies}) copies
  FROM json_each(?) chosen JOIN messages m ON m.id=chosen.value JOIN conversations c ON c.id=m.conversation_id AND c.project_id=m.project_id
  WHERE m.project_id=? ORDER BY chosen.key`).bind(JSON.stringify(own.slice(0,shown)),actor.projectId).all<Mail>()).results:[]
 const address=rows.length?person.email??(await env.DB.prepare('SELECT lower(email) email FROM contacts WHERE id=? AND project_id=?').bind(person.contactId,actor.projectId).first<{email:string|null}>())?.email??null:null
 const mails=rows.map(row=>{
  const made=JSON.parse(row.copies) as Copy[],{state,detail}:{state:string;detail?:string}=row.mail?replyMailStatus(row.mail):{state:'queued',detail:'Waiting to be sent.'}
  return {ticket_id:row.ticket_id,to_this_person:made.length?made.some(copy=>copy.contact!==null&&copy.contact===person.contactId||!!address&&copy.address.toLowerCase()===address):row.contact_id===person.contactId,
   ...(seesPeople?{to:[...new Set(made.map(copy=>copy.address).filter(Boolean))]}:{}),at:new Date(row.at).toISOString(),email_status:{state,...(detail?{detail}:{})}}
 })
 const incomplete=unread||results.length>compared||own.length>shown
 const says=[mails.some(mail=>mail.to_this_person)&&words.same,mails.some(mail=>!mail.to_this_person)&&words.other,mails.some(mail=>mail.email_status.state==='uncertain')&&words.unknown,elsewhere&&words.elsewhere].filter(Boolean)
 return {says:[...(says.length?says:[words.none]),...(incomplete?[words.incomplete]:[])].join(' '),mails,...(elsewhere?{on_other_tickets:true}:{}),...(incomplete?{incomplete:true}:{})}
}

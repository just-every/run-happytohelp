import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {contactWritable} from '../../platform/contact-state'
import {auditStatement,type AuditSource} from '../audit/record'
import {ticketScopeSql} from '../access/ticket-scope'

/** This person asked not to be written to. A teammate or an agent sets it from the message that
 * says so, or an agent brings it from another tool they told (opt-outs/bring.ts); nothing sets it from
 * words alone. Automatic mail leaves them alone. A direct answer to something they write later stays
 * possible. A mark rests on a message here, or on `opt_out`, `tool`, `reference` and `asked_at`. */
export interface DoNotWrite {message_id?:string;conversation_id?:string;at:number;by:{type:'user'|'agent';id:string}
 opt_out?:string;tool?:string;reference?:string;asked_at?:number}

const own=(ct:string,path='')=>`json_extract(${ct}.metadata_json,'$.do_not_write${path}')`
// One person can have several contacts with one address, their own or the one a teammate chose for
// their mail. The address lookup index answers this.
export const sameAddress=(ct:string)=>`marked.project_id=${ct}.project_id AND lower(marked.email) IN (lower(nullif(${ct}.email,'')),lower(nullif(trim(json_extract(${ct}.metadata_json,'$.provided_email')),'')))`

/** When this person asked, 0 when they did not. `ct` is a trusted alias of a contacts row. */
export const doNotWriteAtSql=(ct:string)=>`max(coalesce(${own(ct,'.at')},0),coalesce((SELECT max(${own('marked','.at')}) FROM contacts marked WHERE ${sameAddress(ct)}),0))`
export const doNotWriteSql=(ct:string)=>`${doNotWriteAtSql(ct)}>0`
/** The mark itself, as JSON text. */
export const doNotWriteMarkSql=(ct:string)=>`coalesce(${own(ct)},(SELECT ${own('marked')} FROM contacts marked WHERE ${sameAddress(ct)} AND ${own('marked')} IS NOT NULL ORDER BY ${own('marked','.at')} LIMIT 1))`
export const doNotWriteRefusal='This person asked not to be written to. Answer them on a conversation they wrote in, or take the mark back first.'

/** What an agent reads: what the mark rests on and when it was set. */
export const doNotWriteView=(mark:DoNotWrite|null)=>mark&&(mark.opt_out
 ?{at:mark.at,source:{tool:mark.tool,reference:mark.reference,asked_at:new Date(mark.asked_at!).toISOString()}}
 :{message_id:mark.message_id,conversation_id:mark.conversation_id,at:mark.at})

export async function readDoNotWrite(env:Env,projectId:string,contactId:string):Promise<DoNotWrite|null>{
 const row=await env.DB.prepare(`SELECT ${doNotWriteMarkSql('ct')} mark FROM contacts ct WHERE ct.project_id=? AND ct.id=?`).bind(projectId,contactId).first<{mark:string|null}>()
 return row?.mark?JSON.parse(row.mark):null
}

type Guard={sql:string;params:unknown[]}
type Change={contactId:string;messageId:string|null;by:DoNotWrite['by'];source:AuditSource;guard:Guard;after?:(changed:Guard)=>D1PreparedStatement[]}
/** Set the mark from one of the person's own messages, or take it back with no message. The guard
 * is the caller's current authority, checked in the same write. */
export async function changeDoNotWrite(env:Env,actor:Actor,{contactId,messageId,by,source,guard,after}:Change):Promise<DoNotWrite|null>{
 const contact=await env.DB.prepare(`SELECT id FROM contacts WHERE project_id=? AND id=? AND ${contactWritable}`).bind(actor.projectId,contactId).first()
 if(!contact)throw new HTTPException(404,{message:'This person is unavailable'})
 const now=Date.now(),authority={sql:`EXISTS(${guard.sql})`,params:guard.params}
 let change:D1PreparedStatement,done:Guard,details:Record<string,string|number|undefined>[]
 if(messageId){
  // Only a readable message this person wrote can carry the mark.
  const message=await env.DB.prepare(`SELECT m.id,m.conversation_id FROM messages m JOIN conversations c ON c.id=m.conversation_id AND c.project_id=m.project_id
   JOIN contacts author ON author.id=m.actor_id AND author.project_id=m.project_id JOIN contacts ct ON ct.id=? AND ct.project_id=m.project_id
   WHERE m.project_id=? AND m.id=? AND m.actor_role='contact' AND m.erased_at IS NULL AND (author.id=ct.id OR lower(author.email)=lower(nullif(ct.email,'')))
   AND ${ticketScopeSql('?')}`).bind(contactId,actor.projectId,messageId,actor.id).first<{id:string;conversation_id:string}>()
  if(!message)throw new HTTPException(400,{message:'Choose a message this person wrote'})
  details=[{message_id:message.id,conversation_id:message.conversation_id}]
  const mark:DoNotWrite={message_id:message.id,conversation_id:message.conversation_id,at:now,by}
  // An earlier mark keeps its message and time.
  change=env.DB.prepare(`UPDATE contacts SET metadata_json=json_set(coalesce(metadata_json,'{}'),'$.do_not_write',json(?))
   WHERE project_id=? AND id=? AND ${contactWritable} AND NOT ${doNotWriteSql('contacts')} AND ${authority.sql}`).bind(JSON.stringify(mark),actor.projectId,contactId,...authority.params)
  done={sql:`EXISTS(SELECT 1 FROM contacts ct WHERE ct.project_id=? AND ct.id=? AND ${doNotWriteSql('ct')})`,params:[actor.projectId,contactId]}
 }else{
  // The mark follows the person, so taking it back clears every contact with their address. The log
  // names each mark that goes, so another tool can match it to the one it was told, and no other goes.
  const theirs=`id IN (SELECT ? UNION SELECT marked.id FROM contacts marked JOIN contacts ct ON ct.id=? AND ct.project_id=? WHERE ${sameAddress('ct')})`
  const marks=(await env.DB.prepare(`SELECT DISTINCT ${own('contacts')} mark FROM contacts WHERE project_id=? AND ${own('contacts')} IS NOT NULL AND ${theirs}`)
   .bind(actor.projectId,contactId,contactId,actor.projectId).all<{mark:string}>()).results.map(row=>row.mark)
  details=marks.map(text=>JSON.parse(text) as DoNotWrite).map(mark=>mark.opt_out?{opt_out:mark.opt_out,tool:mark.tool}:{message_id:mark.message_id,conversation_id:mark.conversation_id,marked_at:mark.at})
  change=env.DB.prepare(`UPDATE contacts SET metadata_json=json_remove(metadata_json,'$.do_not_write') WHERE project_id=? AND ${own('contacts')} IN (SELECT value FROM json_each(?))
   AND ${theirs} AND ${authority.sql}`).bind(actor.projectId,JSON.stringify(marks),contactId,contactId,actor.projectId,...authority.params)
  done={sql:`EXISTS(SELECT 1 FROM contacts ct WHERE ct.project_id=? AND ct.id=? AND NOT ${doNotWriteSql('ct')})`,params:[actor.projectId,contactId]}
 }
 // Audited only when this write changed something, and each entry lets the next one in; the receipt is written either way.
 const [result]=await env.DB.batch([change,
  ...details.map(detail=>auditStatement(env.DB,{projectId:actor.projectId,category:'data',action:messageId?'contact.do_not_write_set':'contact.do_not_write_removed',actor:{type:'user',id:actor.id},
   source,target:{type:'contact',id:contactId},detail:{...detail,by:by.type}},now,{sql:'changes()>0',params:[]})),
  ...(after?.({sql:`${done.sql} AND ${authority.sql}`,params:[...done.params,...authority.params]})??[]),
 ])
 const mark=await readDoNotWrite(env,actor.projectId,contactId)
 if(!result.meta.changes&&Boolean(mark)!==Boolean(messageId))throw new HTTPException(409,{message:'This person or your access changed. Reload before trying again.'})
 return mark
}

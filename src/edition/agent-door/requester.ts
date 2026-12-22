import {contactWritableSql} from '../../platform/contact-state'
import type {Env} from '../../platform/env'
import {protectedText,readable,redacted,type Who} from './read'

type Caller={clientId?:string|null;scopes:readonly string[]}

/** Names and addresses follow happytohelp.people.read: its grant, a staff or Business
 * caller (never a connected application) and the same contacts. */
export const seesPeople=(who:Caller)=>!who.clientId?.startsWith('edition:')&&who.scopes.includes('happytohelp.people.read')
/** Message text follows happytohelp.conversations.read. */
export const seesMessages=(who:Caller)=>who.scopes.includes('happytohelp.conversations.read')

/** The current requester. `ticket` is a SQL expression for the ticket id. */
export const requesterSql=(ticket:string)=>`(SELECT json_object('id',ct.id,'name',ct.name,'email',ct.email) FROM conversations asked
 JOIN contacts ct ON ct.id=asked.requester_id AND ct.project_id=asked.project_id WHERE asked.id=${ticket} AND ${contactWritableSql('ct')})`

/** Automatic mail is nobody's turn, whether the mail said so or an agent did. */
export const humanTurn=`NOT EXISTS(SELECT 1 FROM inbound_emails ie WHERE ie.project_id=c.project_id
  AND ie.conversation_id=c.id AND ie.automatic=1 AND (ie.message_id=m.id OR ie.local_id=m.local_id))`

/** The latest message a customer wrote, never automatic mail. An erased one never uncovers an earlier one. */
export const latestCustomerSql=`(SELECT CASE WHEN m.erased_at IS NULL THEN json_object('id',m.id,'content',m.content) END FROM messages m
 WHERE m.project_id=c.project_id AND m.conversation_id=c.id AND m.actor_role='contact' AND ${humanTurn} ORDER BY m.revision DESC LIMIT 1)`

const excerptLength=200
/** Turn quoted articles into the words this sponsor may read, then redact and check the
 * whole message, and only then cut it. A cut never leaves part of a reference, or hides
 * what a full read would hold back or classify. */
export async function excerptOf(env:Env,who:Who,json:string|null){
 const message=json?JSON.parse(json) as {id:string;content:string|null}:null
 if(!message)return {excerpt:null,excerpt_message_id:null}
 const text=redacted((await readable(env,who,{content:message.content??''})).content),line=text.replace(/\s+/g,' ').trim(),characters=[...line]
 return {excerpt_message_id:message.id,excerpt:!line||protectedText(text)||protectedText(line)?null
  :characters.length>excerptLength?characters.slice(0,excerptLength-1).join('').trimEnd()+'…':line}
}

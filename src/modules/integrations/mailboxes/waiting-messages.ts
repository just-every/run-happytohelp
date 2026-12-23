import type {Env} from '../../../platform/env'
import {hashToken} from '../../../platform/auth'
import {refusedReceiptId} from '../refused-email'
import type {MailPlace} from './types'

/** A listed message the provider did not hand over. The sync goes on without it and asks for it again with growing
 * pauses, for as long as it takes. It is kept in the `reason` of its attempts row; `attempts` counts only mail that
 * was received and could not be read. `live` tells mail that is new from mail a first sync found. `held` marks a
 * message of which an earlier version kept only an empty copy in Suspended. `place` marks sent mail. */
export interface Waiting {since:number;next:number;tries:number;live:0|1;held?:1;place?:MailPlace}
export interface WaitingMessage extends Waiting {id:string}

const MINUTE=60000
const pause=(tries:number)=>Math.min(60,5*2**(tries-1))*MINUTE
/** Mail a customer or anybody else wrote to the mailbox, not what lies among its sent mail. */
export const waitingSql=(alias:string,field:'since'|'next')=>`CASE WHEN ${alias}.reason LIKE '{%' AND ${alias}.reason NOT LIKE '%"place"%' THEN json_extract(${alias}.reason,'$.${field}') END`

export async function postpone(env:Env,mailboxId:string,id:string,prior:Waiting|undefined,live:boolean,place?:MailPlace){
 const now=Date.now(),tries=(prior?.tries??0)+1
 const waiting:Waiting={since:prior?.since??now,next:now+pause(tries),tries,live:(prior?prior.live:live)?1:0,...(prior?.held?{held:1}:{}),...(place?{place}:{})}
 await env.DB.prepare('INSERT INTO mailbox_message_attempts VALUES(?,?,0,?) ON CONFLICT(mailbox_id,provider_message_id) DO UPDATE SET reason=excluded.reason').bind(mailboxId,id,JSON.stringify(waiting)).run()
}
/** Whether mail to this mailbox still waits, which an answer without a ticket may belong to. */
export async function mailWaits(env:Env,mailboxId:string){
 return Boolean(await env.DB.prepare(`SELECT 1 FROM mailbox_message_attempts a WHERE a.mailbox_id=? AND ${waitingSql('a','since')} IS NOT NULL LIMIT 1`).bind(mailboxId).first())
}
/** Forget a message that has arrived, was refused, or that nobody needs any more. */
export async function stopWaiting(env:Env,mailboxId:string,id:string){
 await env.DB.prepare("DELETE FROM mailbox_message_attempts WHERE mailbox_id=? AND provider_message_id=? AND reason LIKE '{%'").bind(mailboxId,id).run()
}
/** What to ask for now: what is longest due, in the order it was listed. A person who presses Sync now does not wait
 * for the pause. */
export async function dueMessages(env:Env,projectId:string,mailboxId:string,all:boolean):Promise<WaitingMessage[]>{
 const {results}=await env.DB.prepare("SELECT provider_message_id id,reason FROM mailbox_message_attempts WHERE mailbox_id=? AND (reason LIKE '{%' OR attempts>=3 AND reason='message_unprocessable') LIMIT 500").bind(mailboxId).all<{id:string;reason:string}>()
 const waiting:WaitingMessage[]=[]
 for(const row of results){
  const message=row.reason.startsWith('{')?JSON.parse(row.reason) as Waiting:await reopenEmptyCopy(env,projectId,mailboxId,row.id)
  if(message)waiting.push({...message,id:row.id})
 }
 const listed=(a:WaitingMessage,b:WaitingMessage)=>a.since-b.since
 const due=waiting.filter(message=>all||message.next<=Date.now()).sort((a,b)=>a.next-b.next).slice(0,all?20:5).sort(listed)
 // An answer from the sent mail finds its ticket only after the question. Ask for older mail that still waits first.
 const answer=due.findLast(message=>message.place)
 const older=answer?waiting.filter(message=>!message.place&&message.since<=answer.since&&!due.includes(message)).sort(listed).slice(0,5):[]
 return [...older,...due].sort(listed)
}
const heldReceipt=async(projectId:string,mailboxId:string,id:string)=>{const identity=await hashToken(mailboxId+':'+id);return refusedReceiptId(projectId,identity,identity)}
/** An earlier version gave up after three failed downloads and kept an empty copy. Ask for the mail itself again, as
 * history: its sender wrote long ago. Mail whose bytes were kept, or that somebody has dealt with, stays as it is.
 * After the retention time nothing tells an empty copy from a full one, and then the mail is asked for too. */
async function reopenEmptyCopy(env:Env,projectId:string,mailboxId:string,id:string):Promise<Waiting|null>{
 const copy=await env.DB.prepare(`SELECT e.state,s.reason,json_array_length(s.input_json,'$.attachments') files FROM inbound_emails e
  LEFT JOIN suspended_emails s ON s.project_id=e.project_id AND s.receipt_id=e.id WHERE e.project_id=? AND e.id=?`)
  .bind(projectId,await heldReceipt(projectId,mailboxId,id)).first<{state:string;reason:string|null;files:number|null}>()
 const lost=copy?.state==='expired'||copy?.state==='suspended'&&copy.reason==='message_unprocessable'&&!copy.files
 const now=Date.now(),waiting:Waiting={since:now,next:now,tries:0,live:0,held:1}
 await env.DB.batch([
  env.DB.prepare('UPDATE mailbox_message_attempts SET attempts=?,reason=? WHERE mailbox_id=? AND provider_message_id=?').bind(lost?0:3,lost?JSON.stringify(waiting):'message_held',mailboxId,id),
  ...(lost?[env.DB.prepare('DELETE FROM mailbox_sync_receipts WHERE mailbox_id=? AND provider_message_id=?').bind(mailboxId,id)]:[]),
 ])
 return lost?waiting:null
}
/** The mail itself is here: its empty copy leaves Suspended. */
export async function dropEmptyCopy(env:Env,projectId:string,mailboxId:string,id:string){
 const receipt=await heldReceipt(projectId,mailboxId,id)
 await env.DB.batch([
  env.DB.prepare("DELETE FROM suspended_emails WHERE project_id=? AND receipt_id=? AND reason='message_unprocessable'").bind(projectId,receipt),
  env.DB.prepare("DELETE FROM inbound_emails WHERE project_id=? AND id=? AND state IN ('suspended','expired')").bind(projectId,receipt),
 ])
}

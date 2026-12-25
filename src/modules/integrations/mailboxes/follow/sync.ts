import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../../../platform/env'
import {auditStatement} from '../../../audit/record'
import {nativeId} from '../../../move-in/readers/common'
import {mailboxSession} from '../../../move-in/mailbox-follow-authority'
import {admitExport} from '../../../move-in/routes'
import {approve,enqueue,getRun} from '../../../move-in/service'
import {MailboxProviderError} from '../http'
import {ImapRejection} from '../socket'
import {getMailbox,readCredential} from '../store'
import type {ImapCredential,MailboxRow} from '../types'
import {sharedMailbox} from '../mode'
import {gmailReader} from './gmail'
import {graphReader} from './graph'
import {imapReader} from './imap'
import {newsOf,oldestOpen} from './records'
import {LOOK_DAYS,type MailboxReader} from './reader'

const DAY=86400000,LEASE=5*60000,STUCK=5*60000,LONGEST=120,REFUSED=500,LONGEST_PAUSE=60*60000
/** A mailbox that was read to the end is looked at again after this long. */
export const LOOK_AGAIN_MS=5*60000
/** What the connection remembers between looks: the folder of sent mail, whether the mailbox is a shared one, until when
 * its provider asked not to be asked, whether answered mail comes in too, what it saw last, and the import under way. */
export interface FollowCursor {mode:'history';follow:1;sent?:string;shared?:1;pause?:number;answered?:1;seen?:string;whole?:boolean;cut?:1;left_out?:number;refused?:string[];batch?:{run:string;seen?:string;keys:string[];more:boolean;left_out:number}}

export async function readerOf(env:Env,row:MailboxRow,cursor:FollowCursor):Promise<MailboxReader>{
 const own=new Set([row.address,...(await env.DB.prepare('SELECT address FROM mailbox_addresses WHERE mailbox_id=?').bind(row.id).all<{address:string}>()).results.map(entry=>entry.address)].map(address=>address.toLowerCase()))
 if(row.provider==='gmail')return gmailReader(env,row,own,cursor.answered===1)
 if(row.provider==='microsoft')return graphReader(env,row,own,sharedMailbox(row))
 if(row.provider==='imap'&&cursor.sent)return imapReader(env,await readCredential<ImapCredential>(env,row),cursor.sent,own)
 throw new HTTPException(409,{message:'This mailbox cannot be read this way'})
}

/** The oldest day a look goes back to. */
export async function lookSince(env:Env,row:MailboxRow,now:number){
 const oldest=await oldestOpen(env,row),today=now-now%DAY
 return Math.max(today-LONGEST*DAY,Math.min(today-LOOK_DAYS*DAY,oldest===null?Infinity:oldest-oldest%DAY-DAY))
}

/** One look at a followed mailbox: what is new there goes through Move in as one inert import, and the next look waits
 * until it is applied. Nothing is written to the mailbox and nothing is sent. */
export async function followMailbox(env:Env,projectId:string,mailboxId:string):Promise<{state:'reading'|'up_to_date'|'importing'}>{
 const row=await getMailbox(env,projectId,mailboxId),lease=crypto.randomUUID(),now=Date.now()
 if(JSON.parse(row.cursor_json??'{}').pause>now)throw new HTTPException(503,{message:'The mail provider asked HappyToHelp to wait before it reads this mailbox again. It goes on by itself.'})
 const claim=await env.DB.prepare("UPDATE mailbox_connections SET sync_lock=?,sync_lock_until=? WHERE id=? AND project_id=? AND status='connected' AND json_extract(cursor_json,'$.follow')=1 AND (sync_lock_until IS NULL OR sync_lock_until<?)").bind(lease,now+LEASE,mailboxId,projectId,now).run()
 if(!claim.meta.changes)throw new HTTPException(409,{message:'This mailbox is being read already, or its connection changed'})
 const {pause:_,...known}=JSON.parse(row.cursor_json!) as FollowCursor;let cursor:FollowCursor=known
 const save=async(next:FollowCursor)=>{await env.DB.prepare('UPDATE mailbox_connections SET cursor_json=?,last_sync_at=?,error_code=NULL,updated_at=? WHERE id=? AND sync_lock=?').bind(JSON.stringify(next),Date.now(),Date.now(),mailboxId,lease).run()}
 try{
  // Each import stands on whoever connected the mailbox. Once they no longer run the workspace, somebody who does connects it again.
  if(!await env.DB.prepare("SELECT 1 FROM memberships WHERE project_id=? AND user_id=? AND role IN ('owner','admin')").bind(projectId,row.connected_by).first())throw new ConnectAgain()
  if(cursor.batch){
   const {batch,...rest}=cursor,run=await getRun(env,batch.run)
   // Somebody else connected it since, so that import cannot go on. What it had not brought is read again.
   if(run&&run.state!=='completed'&&run.actor_id!==row.connected_by)cursor=rest
   else{
    if(run?.state==='ready'&&run.total&&!run.error){await approve(env,run,run.review_fingerprint!);return {state:'importing'}}
    if(run&&['uploading','uploaded','parsing','planning','applying','undoing'].includes(run.state)){
     if(!run.error&&now-run.updated_at<STUCK)return {state:'importing'}
     // A step that stopped or was lost goes on from its checkpoint.
     if(run.state!=='undoing'&&now-run.updated_at>=STUCK){await env.DB.prepare('UPDATE move_in_runs SET error=NULL,updated_at=? WHERE id=? AND state=?').bind(now,run.id,run.state).run();await enqueue(env,run)}
     if(run.error)throw new ImportStopped()
     return {state:'importing'}
    }
    const missing=run?.state==='completed'?await notHere(env,projectId,batch.keys):[]
    cursor={...rest,...(batch.seen?{seen:batch.seen}:{}),whole:!batch.more,left_out:batch.left_out,refused:[...(rest.refused??[]),...missing].slice(-REFUSED)}
    await save(cursor);if(!batch.more)return {state:'up_to_date'}
   }
  }
  const reader=await readerOf(env,row,cursor),since=await lookSince(env,row,now),look=await reader.look(cursor.seen,since)
  if(!look){await save(cursor);return {state:'up_to_date'}}
  const news=await newsOf(env,row,reader,look.threads,{whole:!!look.whole,since,refused:new Set(cursor.refused),answered:cursor.answered===1}),left_out=look.whole||look.cut?look.leftOut:(cursor.left_out??0)+look.leftOut
  // A page that did not fit is looked at again. What it brought is here by then and is passed over.
  const {cut:_,...known}=cursor,kept={...known,...(look.cut?{cut:1 as const}:{})}
  const seen=news.more?cursor.seen:look.seen,more=news.more||!!look.more
  if(!news.bytes){await save({...kept,...(seen?{seen}:{}),left_out,whole:!more});return {state:more?'reading':'up_to_date'}}
  const result=await admitExport(env,{project_id:projectId,actor_id:row.connected_by,session_hash:mailboxSession(row.id)},'mailbox',`${row.address.replace(/[^a-z0-9.@_-]/gi,'_').slice(0,120)}-${new Date(now).toISOString().slice(0,16).replace(':','')}.jsonl`,news.bytes)
  if(!result.body.data?.id)throw new ImportStopped()
  await save({...kept,batch:{run:result.body.data.id,...(seen?{seen}:{}),keys:news.keys,more,left_out}})
  await auditStatement(env.DB,{projectId,category:'integration',action:'mailbox.read',actor:{type:'system'},source:'system',target:{type:'mailbox',id:mailboxId},detail:{tickets:news.tickets,messages:news.messages,statuses:news.statuses}}).run()
  return {state:'reading'}
 }catch(error){
  const auth=error instanceof ConnectAgain||error instanceof MailboxProviderError&&[401,403].includes(error.status)||error instanceof ImapRejection&&/AUTHENTICATIONFAILED|invalid credentials|login failed/i.test(error.answer)
   // A sign-in that could not be renewed has ended the connection already.
   ||error instanceof MailboxProviderError&&(await getMailbox(env,projectId,mailboxId)).status==='reconnect_required'
  const pause=error instanceof MailboxProviderError&&error.retryAfter?Date.now()+Math.min(error.retryAfter*1000,LONGEST_PAUSE):null
  await env.DB.prepare(`UPDATE mailbox_connections SET cursor_json=CASE WHEN ?1 IS NULL THEN cursor_json ELSE json_set(cursor_json,'$.pause',?1) END,error_code=?2,status=CASE WHEN status='connected' THEN ?3 ELSE status END,updated_at=?4 WHERE id=?5 AND sync_lock=?6`).bind(pause,auth?'provider_authorization_rejected':error instanceof ImportStopped?'import_stopped':'sync_failed',auth?'reconnect_required':'connected',Date.now(),mailboxId,lease).run()
  if(error instanceof HTTPException)throw error
  throw new HTTPException(502,{message:auth?'The mailbox no longer accepts the sign-in. Connect it again.':'The mailbox could not be read just now. Nothing in it was changed.'})
 }finally{await env.DB.prepare('UPDATE mailbox_connections SET sync_lock=NULL,sync_lock_until=NULL WHERE id=? AND sync_lock=?').bind(mailboxId,lease).run()}
}
class ImportStopped extends Error{}
class ConnectAgain extends Error{}
/** What an import was given and does not hold was refused, and is not offered again. */
async function notHere(env:Env,project:string,keys:string[]){
 const targets=new Map(keys.flatMap(key=>(['message','conversation'] as const).map(kind=>[nativeId(project,'mailbox',kind,key),key] as const))),here=new Set((await env.DB.prepare('SELECT m.id FROM json_each(?2) w CROSS JOIN messages m ON m.id=w.value AND m.project_id=?1 UNION SELECT c.id FROM json_each(?2) w CROSS JOIN conversations c ON c.id=w.value AND c.project_id=?1').bind(project,JSON.stringify([...targets.keys()])).all<{id:string}>()).results.map(row=>targets.get(row.id)!))
 return keys.filter(key=>!here.has(key))
}

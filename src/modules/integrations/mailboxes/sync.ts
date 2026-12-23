import {requireLiveMailbox} from './mode'
import {cronRoom,CronDeferred} from '../../../platform/cron-budget'
import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../../platform/env'
import {getMailbox,mailboxForDelivery} from './store'
import {MailboxProviderError,MailboxResponseTooLarge} from './http'
import {gmailPage,graphPage,imapPage,openMessages,BackfillRequired,NotInInbox,type Cursor} from './sync-providers'
import {dropEmptyCopy,dueMessages,mailWaits,postpone,stopWaiting,type Waiting} from './waiting-messages'
import {ImapRejection,signInRefused} from './socket'
import type {MailboxReceiver,MailboxSyncOptions,MailPlace} from './types'
import {auditStatement} from '../../audit/record'
import {LOOK_AGAIN_MS,followMailbox} from './follow/sync'
import {LOOK_DAYS} from './follow/reader'
import {followedSql} from './mode'

const FAILURE_BACKOFF_MS=5*60000
const SIGN_IN_REFUSED='sign_in_refused'
const positionExpired=(error:unknown)=>error instanceof BackfillRequired||error instanceof MailboxProviderError&&error.status===410
const permanentMessageError=(error:unknown):error is HTTPException=>error instanceof HTTPException&&[400,409,413,422].includes(error.status)

/** A mailbox whose last sync failed is tried again after five minutes, and the longer it lasts the rarer, up to half
 * an hour. Reading a mailbox that is only followed keeps its five minutes. */
const retryPauseSql=(m:string)=>`CASE WHEN ${followedSql(m)} THEN ${FAILURE_BACKOFF_MS} ELSE max(${FAILURE_BACKOFF_MS},min(1800000,(${m}.updated_at-coalesce(${m}.last_sync_at,${m}.created_at))/4)) END`

/** One durable cursor page per invocation. A message the provider does not hand over waits and is asked for again
 * (waiting-messages.ts). Mail that was received and cannot be read gets bounded retries, then a durable Suspended
 * hold. Provider-page and connection failures retry. */
export async function syncMailbox(env:Env,projectId:string,mailboxId:string,receive:MailboxReceiver,options:MailboxSyncOptions={}){
 const row=await getMailbox(env,projectId,mailboxId)
 requireLiveMailbox(row)
 if(row.provider==='forwarding')throw new HTTPException(409,{message:'Forwarding mailbox receives through the email gateway'})
 if(row.status!=='connected'&&!(options.backfill&&row.status==='needs_backfill'))throw new HTTPException(409,{message:'Mailbox must be reconnected before syncing'})
 const lease=crypto.randomUUID(),now=Date.now()
 const auditActor=options.actorId?{type:'user' as const,id:options.actorId}:{type:'system' as const},auditSource=options.actorId?'dashboard' as const:'system' as const
 // A live poll only takes the lease. Backfill alone can restore a mailbox to connected.
 const claimStatus=options.backfill?",status='connected'":""
 const eligibleStatus=options.backfill?"status IN ('connected','needs_backfill')":"status='connected'"
 const claim=await env.DB.prepare(`UPDATE mailbox_connections SET sync_lock=?,sync_lock_until=?${claimStatus} WHERE id=? AND project_id=? AND credential_version=? AND (sync_lock_until IS NULL OR sync_lock_until<?) AND ${eligibleStatus}
 AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=? AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)`)
 .bind(lease,now+15*60000,mailboxId,projectId,row.credential_version,now,projectId).run()
 if(!claim.meta.changes)throw new HTTPException(409,{message:'Mailbox sync is already running or connection changed'})
 let received=0,failed=0
 const assertLive=async()=>{
  const live=await mailboxForDelivery(env,projectId,mailboxId)
  const held=await env.DB.prepare('SELECT 1 FROM mailbox_connections WHERE id=? AND sync_lock=? AND sync_lock_until>?').bind(mailboxId,lease,Date.now()).first()
  if(!live||!held||live.credential_version!==row.credential_version)throw new HTTPException(409,{message:'Mailbox disconnected or sync lease expired'})
 }
 // Tries count only mail that was received and could not be read.
 const attempt=async(id:string)=>(await env.DB.prepare(`INSERT INTO mailbox_message_attempts VALUES(?,?,1,'message_unprocessable')
   ON CONFLICT(mailbox_id,provider_message_id) DO UPDATE SET attempts=attempts+1 RETURNING attempts`).bind(mailboxId,id).first<{attempts:number}>())!.attempts
 const refuse=async(id:string,error:HTTPException)=>{
  // Persist the failure and replay fence together. Never turn a rejected message
  // into a ticket or expose its contents, sender, or exception text in the audit.
  await env.DB.batch([auditStatement(env.DB,{projectId,category:'integration',action:'mailbox.message_failed',outcome:'failed',actor:auditActor,source:auditSource,target:{type:'mailbox',id:mailboxId},detail:{providerMessageId:id,status:error.status}}),env.DB.prepare('INSERT OR IGNORE INTO mailbox_sync_receipts VALUES(?,?,?)').bind(mailboxId,id,Date.now())])
  failed++
 }
 // Initial inbox walks and explicit backfills can contain old mail. Only
 // a completed baseline can establish subsequent incremental delivery.
 let incremental=false,refusedInARow=0
 const admit=async(id:string,load:()=>Promise<Uint8Array>,place?:MailPlace,waited?:Waiting)=>{
  if(!cronRoom(env,180))throw new CronDeferred()
  if(await env.DB.prepare(`SELECT 1 FROM mailbox_sync_receipts WHERE mailbox_id=?1 AND provider_message_id=?2${waited?'':" UNION ALL SELECT 1 FROM mailbox_message_attempts WHERE mailbox_id=?1 AND provider_message_id=?2 AND reason LIKE '{%'"}`).bind(mailboxId,id).first())return
  const hold=async(raw:Uint8Array,reason:'message_too_large'|'message_unprocessable')=>{
   await assertLive()
   // Sent mail can be private, so none of it is kept in Suspended.
   if(!place)await receive({projectId,mailboxId,address:row.address,provider:row.provider,providerMessageId:id,raw,unavailableReason:reason})
   await refuse(id,new HTTPException(reason==='message_too_large'?413:422))
  }
  let raw:Uint8Array
  try{raw=await load()}catch(error){
   if(error instanceof NotInInbox)return
   // The provider can delete a message after listing it. There is no content to
   // admit and the provider's stable id can be safely recorded as observed.
   if(error instanceof MailboxProviderError&&error.status===404){await env.DB.prepare('INSERT OR IGNORE INTO mailbox_sync_receipts VALUES(?,?,?)').bind(mailboxId,id,Date.now()).run();return}
   // Reconnect/backfill errors concern the connection, not an individual mail.
   if(error instanceof MailboxProviderError&&[401,403,410].includes(error.status))throw error
   if(error instanceof MailboxResponseTooLarge){await hold(new Uint8Array(),'message_too_large');return}
   // The provider did not hand this one over. It waits, and the mail after it goes on.
   await postpone(env,mailboxId,id,waited,incremental,place);refusedInARow++
   // Asked to slow down, no answer in time, or a mail server that went away: ask for nothing more now. Three
   // failures in a row say the same. The page keeps its cursor, and the next run goes on behind what waits.
   if(error instanceof MailboxProviderError&&error.status===429||error instanceof Error&&error.name==='TimeoutError'||row.provider==='imap'&&!(error instanceof ImapRejection)||!waited&&refusedInARow>=3)throw error
   return
  }
  refusedInARow=0
  await assertLive()
  if(waited?.held)await dropEmptyCopy(env,projectId,mailboxId,id)
  const prior=await env.DB.prepare('SELECT attempts FROM mailbox_message_attempts WHERE mailbox_id=? AND provider_message_id=?').bind(mailboxId,id).first<{attempts:number}>()
  if(prior&&prior.attempts>=3){await hold(raw,'message_unprocessable');return}
  let kept:boolean
  try{kept=await receive({projectId,mailboxId,address:row.address,provider:row.provider,providerMessageId:id,raw,incremental:waited?Boolean(waited.live):incremental,place})}catch(error){
   if(error instanceof CronDeferred)throw error
   // This catch excludes connection/lease checks and provider requests: a changed
   // mailbox or rejected credential is never mistaken for a bad message.
   const attempts=await attempt(id)
   if(permanentMessageError(error)){await refuse(id,error);return}
   if(attempts>=3){await hold(raw,'message_unprocessable');return}
   if(waited){await postpone(env,mailboxId,id,waited,incremental,place);return}
   throw error
  }
  // The question it answers may be among the mail that still waits.
  if(!kept&&place&&await mailWaits(env,mailboxId)){await postpone(env,mailboxId,id,waited,incremental,place);return}
  await env.DB.prepare('INSERT OR IGNORE INTO mailbox_sync_receipts VALUES(?,?,?)').bind(mailboxId,id,Date.now()).run();if(kept)received++
 }
 /** Mail the provider did not hand over before. The page is read next, whatever becomes of these. */
 const fetchWaiting=async()=>{
  const due=await dueMessages(env,projectId,mailboxId,Boolean(options.actorId))
  if(!due.length)return
  const source=await openMessages(env,row)
  try{
   for(const {id,...waited} of due){
    await admit(id,()=>source.load(id),waited.place,waited)
    if(await env.DB.prepare('SELECT 1 FROM mailbox_sync_receipts WHERE mailbox_id=? AND provider_message_id=?').bind(mailboxId,id).first())await stopWaiting(env,mailboxId,id)
    // An IMAP message that is too large leaves unread bytes on this connection.
    if(refusedInARow>=3||row.provider==='imap'&&failed)break
   }
  }finally{await source.close()}
  refusedInARow=0
 }
 try{
  // `away` marks a mailbox that was connected again (store.ts): until its saved position has caught up, what
  // came in meanwhile is history. People answered it in the mailbox itself.
  const {away,...cursor}:Partial<Cursor>&{baselineComplete?:boolean;away?:1}=options.backfill?{}:JSON.parse(row.cursor_json||'{}')
  let baseline=cursor.kind==='gmail-history'||cursor.baselineComplete===true
  incremental=baseline&&!away
  if(away)await env.DB.prepare("UPDATE mailbox_message_attempts SET reason=json_set(reason,'$.live',0) WHERE mailbox_id=? AND reason LIKE '{%'").bind(mailboxId).run()
  await fetchWaiting()
  const read=(at:Cursor|null)=>(row.provider==='gmail'?gmailPage:row.provider==='microsoft'?graphPage:imapPage)(env,row,at,admit,{inboxOnly:Boolean(away),since:baseline&&row.last_sync_at?row.last_sync_at:now-LOOK_DAYS*86400000})
  const page=await read(cursor.kind?cursor as Cursor:null).catch(error=>{
   // A position the provider has forgotten in the meantime needs nobody's decision: this is a first sync again.
   if(!away||!positionExpired(error))throw error
   baseline=false;return read(null)
  })
  const saved={...page.cursor,...(baseline||page.caughtUp?{baselineComplete:true}:{}),...(away&&baseline&&!page.caughtUp?{away:1}:{})}
  const results=await env.DB.batch([env.DB.prepare(`UPDATE mailbox_connections SET cursor_json=?,last_sync_at=?,error_code=NULL,updated_at=? WHERE id=? AND sync_lock=? AND status='connected' AND credential_version=?`)
  .bind(JSON.stringify(saved),Date.now(),Date.now(),mailboxId,lease,row.credential_version),auditStatement(env.DB,{projectId,category:'integration',action:options.backfill?'mailbox.backfilled':'mailbox.polled',actor:auditActor,source:auditSource,target:{type:'mailbox',id:mailboxId},detail:{received,failed,more:page.more}})])
  const result=results[0]
  if(!result.meta.changes)throw new HTTPException(409,{message:'Mailbox connection changed during sync'})
  return {received,failed,cursor:page.cursor,more:page.more}
 }catch(error){
  // A partially read page keeps its cursor and per-message receipts. No failure
  // attempt or provider claim is charged for work that did not fit this tick.
  if(error instanceof CronDeferred)return {received,failed,deferred:true,more:true}
  const expired=positionExpired(error)
  // A mail server can refuse a good password for a moment. The second refusal in a row is believed.
  const refused=signInRefused(error)
  const auth=error instanceof MailboxProviderError&&[401,403].includes(error.status)||refused&&row.error_code===SIGN_IN_REFUSED
  await env.DB.batch([env.DB.prepare(`UPDATE mailbox_connections SET error_code=?,status=CASE WHEN status IN ('disconnected','reconnect_required') THEN status ELSE ? END,updated_at=? WHERE id=? AND sync_lock=?`)
  .bind(expired?'cursor_expired':auth?'provider_authorization_rejected':refused?SIGN_IN_REFUSED:'sync_failed',expired?'needs_backfill':auth?'reconnect_required':'connected',Date.now(),mailboxId,lease),auditStatement(env.DB,{projectId,category:'integration',action:options.backfill?'mailbox.backfill_failed':'mailbox.poll_failed',outcome:'failed',actor:auditActor,source:auditSource,target:{type:'mailbox',id:mailboxId},detail:{reason:expired?'cursor_expired':auth?'authorization_rejected':'sync_failed'}})])
  if(error instanceof HTTPException)throw error
  throw new HTTPException(502,{message:expired?'The mailbox no longer remembers how far HappyToHelp had read. Use Backfill history.':auth?'The mailbox no longer lets HappyToHelp in. Reconnect it.':refused?'The mail server refused the sign-in. HappyToHelp tries once more; if the password has changed, reconnect the mailbox.':'The mail provider did not hand over new mail. HappyToHelp tries again by itself, and the mail stays safe in the mailbox.'})
 }finally{await env.DB.prepare('UPDATE mailbox_connections SET sync_lock=NULL,sync_lock_until=NULL WHERE id=? AND sync_lock=?').bind(mailboxId,lease).run()}
}
export async function syncConnectedMailboxes(env:Env,receive:MailboxReceiver,options:{limit?:number}={}){
 const limit=Math.max(1,Math.min(20,Math.floor(options.limit||4)))
 const eligible=`FROM mailbox_connections m WHERE m.status='connected' AND m.provider<>'forwarding' AND (coalesce(json_extract(m.cursor_json,'$.mode'),'live')='live' OR ${followedSql('m')} AND (coalesce(m.last_sync_at,0)<=? OR json_extract(m.cursor_json,'$.whole') IS NOT 1 OR json_extract(m.cursor_json,'$.batch') IS NOT NULL)) AND max(coalesce(m.sync_lock_until,0),coalesce(json_extract(m.cursor_json,'$.pause'),0))<?
 AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=m.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)`
 const now=Date.now(),looked=now-LOOK_AGAIN_MS
 if(!await env.DB.prepare('SELECT 1 '+eligible+' LIMIT 1').bind(looked,now).first())return []
 const [healthy,retries]=await env.DB.batch<{project_id:string;id:string;follow:number|null}>([
  env.DB.prepare(`SELECT m.project_id,m.id,${followedSql('m')} follow ${eligible} AND m.error_code IS NULL ORDER BY coalesce(m.last_sync_at,0),m.id LIMIT ?`).bind(looked,now,limit),
  env.DB.prepare(`SELECT m.project_id,m.id,${followedSql('m')} follow ${eligible} AND m.error_code IS NOT NULL AND m.updated_at+${retryPauseSql('m')}<=? ORDER BY m.updated_at,m.id LIMIT ?`).bind(looked,now,now,limit),
 ])
 // Reserve a slot for the oldest due retry. Healthy inboxes keep the other slots;
 // unused healthy slots go to due retries. Neither group can starve the other.
 const rows=healthy.results.slice(0,retries.results.length?limit-1:limit)
 rows.push(...retries.results.slice(0,limit-rows.length))
 const results=[]
 for(const row of rows)try{if(!cronRoom(env,row.follow?60:25))break;results.push({mailboxId:row.id,...await (row.follow?followMailbox(env,row.project_id,row.id):syncMailbox(env,row.project_id,row.id,receive))})}catch{results.push({mailboxId:row.id,error:'sync_failed'})}
 return results
}

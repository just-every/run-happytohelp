import type {Env} from '../../../platform/env'
import {cronRoom} from '../../../platform/cron-budget'
import {emailMode} from '../email-provider'
import {sendEmail} from '../email'
import {waitingSql} from './waiting-messages'

const LONG_MS=4*60*60000
type Notice={id:string;project_id:string;address:string;kind:'reconnect_required'|'needs_backfill'|'failing'|'waiting';since:number;n:number|null;email:string}
const day=(at:number)=>new Date(at).toISOString().slice(0,16).replace('T',' at ')+' UTC'

/** Mail that does not come in shows only on the mailbox's own settings page. Tell each workspace owner through the
 * installation's sender, since a stopped mailbox cannot send: once for each stop that waits for a person, once when
 * the provider has not answered for hours, and once a day at most for messages it does not hand over. A stop is known
 * by the connection and the last sync before it, so a later stop is told again. */
export async function noticeStoppedMailboxes(env:Env){
 if(emailMode(env)!=='remote'||!cronRoom(env,20))return
 const late=Date.now()-LONG_MS
 const {results}=await env.DB.prepare(`WITH late AS (SELECT a.mailbox_id,count(*) n,min(${waitingSql('a','since')}) since FROM mailbox_message_attempts a WHERE ${waitingSql('a','since')}<=?1 GROUP BY a.mailbox_id),
  stops AS (SELECT m.id mailbox,m.project_id,m.address,m.credential_version,coalesce(m.last_sync_at,0) synced,late.n,
   CASE WHEN m.status<>'connected' THEN m.status WHEN m.error_code IS NOT NULL AND coalesce(m.last_sync_at,m.created_at)<=?1 THEN 'failing' WHEN late.n>0 THEN 'waiting' END kind,
   CASE WHEN m.error_code IS NOT NULL AND coalesce(m.last_sync_at,m.created_at)<=?1 THEN coalesce(m.last_sync_at,m.created_at) ELSE late.since END since
   FROM mailbox_connections m LEFT JOIN late ON late.mailbox_id=m.id
   WHERE m.status IN ('connected','reconnect_required','needs_backfill') AND m.provider<>'forwarding' AND coalesce(json_extract(m.cursor_json,'$.mode'),'live')='live'
   AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=m.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)),
  notices AS (SELECT CASE s.kind WHEN 'waiting' THEN 'mailbox-waiting:'||s.mailbox||':'||(s.since/86400000) WHEN 'failing' THEN 'mailbox-failing:'||s.mailbox||':'||s.synced
   ELSE 'mailbox-stopped:'||s.mailbox||':'||s.credential_version||':'||s.synced END||':'||u.id id,s.project_id,s.address,s.kind,s.since,s.n,u.email
   FROM stops s JOIN memberships k ON k.project_id=s.project_id AND k.role='owner' JOIN users u ON u.id=k.user_id WHERE s.kind IS NOT NULL)
  SELECT * FROM notices WHERE NOT EXISTS(SELECT 1 FROM email_deliveries d WHERE d.id=notices.id) LIMIT 4`).bind(late).all<Notice>()
 for(const row of results){
  const [subject,...text]=words(row)
  await sendEmail(env,{projectId:row.project_id,to:row.email,subject,text:[...text,...(env.APP_ORIGIN?[String(env.APP_ORIGIN)]:[])].join('\n\n'),
   idempotencyKey:row.id,headers:{'Auto-Submitted':'auto-generated','X-Auto-Response-Suppress':'All'}}).catch(()=>{})
 }
}
function words({kind,address,since,n}:Notice):string[]{
 const stopped=`${address} has stopped bringing mail into HappyToHelp`,shut=`HappyToHelp can no longer read ${address}. New customer mail stays safe in that mailbox but does not reach HappyToHelp, and replies cannot be sent from that address.`
 if(kind==='needs_backfill')return [stopped,shut,'The mailbox no longer remembers how far HappyToHelp had read. In HappyToHelp open Settings, Email, choose the mailbox and press "Backfill history".']
 if(kind==='reconnect_required')return [stopped,shut,'This happens when the password of the mailbox changes or somebody takes the permission back. In HappyToHelp open Settings, Email, choose the mailbox and press "Reconnect". Mail that arrived in the meantime then comes in.']
 if(kind==='failing')return [`No mail from ${address} has reached HappyToHelp for hours`,`The mail provider of ${address} has not let HappyToHelp read the mailbox since ${day(since)}. New customer mail stays safe in that mailbox.`,
  'You need not do anything in HappyToHelp: it keeps trying, and takes in everything that arrived meanwhile. Until then, read urgent mail in the mailbox itself.']
 return [n===1?`A message in ${address} has not reached HappyToHelp`:`${n} messages in ${address} have not reached HappyToHelp`,`The mail provider of ${address} lists ${n===1?'a message':n+' messages'} but does not hand ${n===1?'it':'them'} over. HappyToHelp has been asking since ${day(since)} and keeps trying. All other mail comes in.`,
  'Please look in the Inbox of that mailbox for mail from about that time, in case it is urgent.']
}

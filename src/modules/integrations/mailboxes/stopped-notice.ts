import type {Env} from '../../../platform/env'
import {cronRoom} from '../../../platform/cron-budget'
import {emailMode} from '../email-provider'
import {sendEmail} from '../email'

/** A mailbox that waits for a person brings no mail in, and only its own settings page shows it. Tell each
 * workspace owner once for each stop, through the installation's sender: the stopped mailbox cannot send.
 * A stop is known by the connection and the last sync before it, so a later stop is told again. */
export async function noticeStoppedMailboxes(env:Env){
 if(emailMode(env)!=='remote'||!cronRoom(env,20))return
 const notice="'mailbox-stopped:'||m.id||':'||m.credential_version||':'||coalesce(m.last_sync_at,0)||':'||u.id"
 const {results}=await env.DB.prepare(`SELECT ${notice} notice,m.project_id,m.address,m.status,u.email
  FROM mailbox_connections m JOIN memberships k ON k.project_id=m.project_id AND k.role='owner' JOIN users u ON u.id=k.user_id
  WHERE m.status IN ('reconnect_required','needs_backfill') AND m.provider<>'forwarding' AND coalesce(json_extract(m.cursor_json,'$.mode'),'live')='live'
  AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=m.project_id AND json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL)
  AND NOT EXISTS(SELECT 1 FROM email_deliveries d WHERE d.id=${notice}) LIMIT 4`)
  .all<{notice:string;project_id:string;address:string;status:string;email:string}>()
 for(const row of results)await sendEmail(env,{projectId:row.project_id,to:row.email,subject:`${row.address} has stopped bringing mail into HappyToHelp`,
  text:[`HappyToHelp can no longer read ${row.address}. New customer mail stays safe in that mailbox but does not reach HappyToHelp, and replies cannot be sent from that address.`,
   row.status==='needs_backfill'?'The mailbox no longer remembers how far HappyToHelp had read. In HappyToHelp open Settings, Email, choose the mailbox and press "Backfill history".'
    :'This happens when the password of the mailbox changes or somebody takes the permission back. In HappyToHelp open Settings, Email, choose the mailbox and press "Reconnect". Mail that arrived in the meantime then comes in.',
   ...(env.APP_ORIGIN?[String(env.APP_ORIGIN)]:[])].join('\n\n'),
  idempotencyKey:row.notice,headers:{'Auto-Submitted':'auto-generated','X-Auto-Response-Suppress':'All'}}).catch(()=>{})
}

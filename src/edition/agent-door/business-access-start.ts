import type {Env} from '../../platform/env'
import {asksOnly} from '../../platform/business-ask'
import {revokedDeviceJobs} from '../../modules/local-computer/revocation'
import {beginAsking,endAsking,type Ending} from '../../vendor/agent-base/modules/business-access/begin'

// Every handler of the Worker starts here, so this takes nothing of the agent door along (business-access.ts does).

/** Whatever opened this workspace before the owner turned the setting on: every sign-in of its people, every link and invitation that
 * would make one, every connected app, and every paired computer with the work it holds. A phone ends with its sign-in (migration 385).
 * Whoever read the chat widget's secret on its settings page can sign in as any customer, so each workspace gets a new one, and the visits
 * of customers who proved who they are end. Visitors who only chat keep theirs. A reply that waits for its time may be the Business's own words, so it is
 * taken back. */
const ends=(env:Env):Ending=>only=>{
 const now=Date.now(),stamp=new Date(now).toISOString(),end=(sql:string)=>env.DB.prepare(`${sql} AND ${only.sql}`).bind(now,...only.values)
 const run=(sql:string,...values:string[])=>env.DB.prepare(`${sql} AND ${only.sql}`).bind(...values,...only.values)
 return [run("UPDATE project_settings SET settings_json=json_remove(settings_json,'$.reply_money') WHERE json_type(settings_json,'$.reply_money') IS NOT NULL"),
  end("UPDATE sessions SET revoked_at=? WHERE revoked_at IS NULL AND role<>'contact'"),
  end('UPDATE magic_signins SET consumed_at=? WHERE consumed_at IS NULL'),end('UPDATE identity_tokens SET consumed_at=? WHERE consumed_at IS NULL'),
  end('UPDATE oa_tokens SET consumed_at=? WHERE consumed_at IS NULL'),end('UPDATE oa_owner_signins SET consumed_at=? WHERE consumed_at IS NULL'),
  end('UPDATE oa_business_opens SET consumed_at=? WHERE consumed_at IS NULL'),end('UPDATE edition_grants SET revoked_at=? WHERE revoked_at IS NULL'),
  end('UPDATE edition_codes SET consumed_at=? WHERE consumed_at IS NULL'),
  ...revokedDeviceJobs(env.DB,`SELECT id FROM local_devices WHERE ${only.sql}`,only.values),
  run('UPDATE local_devices SET revoked_at=?,worker_ready_at=NULL WHERE revoked_at IS NULL',stamp),run('UPDATE local_grants SET revoked_at=? WHERE revoked_at IS NULL',stamp),
  run('UPDATE local_pairings SET redeemed_at=? WHERE redeemed_at IS NULL',stamp),run("UPDATE local_authorizations SET status='denied' WHERE status IN ('pending','approved')"),
  run("UPDATE identity_recovery_requests SET state='cancelled',pending_secret=NULL,pending_passkey=NULL,passkey_challenge=NULL WHERE state IN ('pending','authorized')"),
  run('DELETE FROM preview_grants WHERE public_demo=0'),env.DB.prepare(`UPDATE projects SET verification_secret=lower(hex(randomblob(32))) WHERE ${only.sql}`).bind(...only.values),
  end(`UPDATE sessions SET revoked_at=? WHERE revoked_at IS NULL AND role='contact'
   AND (contact_id IN (SELECT id FROM contacts WHERE is_verified=1) OR token_hash IN (SELECT token_hash FROM portal_session_proofs))`),
  end("UPDATE workflow_schedules SET state='cancelled',reason='Taken back when your Business could no longer enter. Schedule it again',version=version+1,updated_at=? WHERE kind='reply' AND state='pending'"),
  end('UPDATE portal_links SET consumed_at=? WHERE consumed_at IS NULL'),
  env.DB.prepare(`DELETE FROM agent_door_effect_head WHERE ${only.sql}`).bind(...only.values)]
}
/** Before anything else a request, a queue or the clock does here, while the Business may only ask. Without that choice it reads nothing. */
export async function startBusinessAccess(env:Env):Promise<void>{
 const ask=env.RER_DEMO==='1'?null:asksOnly(env)
 if(ask)await beginAsking({db:env.DB,ask,now:Date.now,ends:ends(env)})
}
/** After the owner let the Business enter again. The clock does this, so that no request waits for it or fails with it: until then the pause
 * of the Business stays on. What a busy database refused is done a minute later. */
export async function clearBusinessAccess(env:Env):Promise<void>{
 if(env.RER_DEMO==='1'||asksOnly(env))return
 await endAsking(env.DB).catch(error=>console.warn('After business access: not cleared yet',error instanceof Error?error.name:'error'))
}

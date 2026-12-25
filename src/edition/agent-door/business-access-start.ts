import type {Env} from '../../platform/env'
import {asksOnly} from '../../platform/business-ask'
import {beginAsking,endAsking,type Ending} from '../../vendor/agent-base/modules/business-access/begin'

// Every handler of the Worker starts here, so this takes nothing of the agent door along (business-access.ts does).

/** Whatever opened this workspace before the owner turned the setting on: every sign-in of its people, every link and invitation that
 * would make one, and every connected app. Visitors keep theirs. */
const ends=(env:Env):Ending=>only=>{
 const now=Date.now(),end=(sql:string)=>env.DB.prepare(`${sql} AND ${only.sql}`).bind(now,...only.values)
 return [end("UPDATE sessions SET revoked_at=? WHERE revoked_at IS NULL AND role<>'contact'"),
  end('UPDATE magic_signins SET consumed_at=? WHERE consumed_at IS NULL'),end('UPDATE identity_tokens SET consumed_at=? WHERE consumed_at IS NULL'),
  end('UPDATE oa_tokens SET consumed_at=? WHERE consumed_at IS NULL'),end('UPDATE oa_owner_signins SET consumed_at=? WHERE consumed_at IS NULL'),
  end('UPDATE oa_business_opens SET consumed_at=? WHERE consumed_at IS NULL'),end('UPDATE edition_grants SET revoked_at=? WHERE revoked_at IS NULL'),
  end('UPDATE edition_codes SET consumed_at=? WHERE consumed_at IS NULL'),
  env.DB.prepare(`DELETE FROM agent_door_effect_head WHERE ${only.sql}`).bind(...only.values)]
}
/** Before anything else a request, a queue or the clock does here. */
export async function startBusinessAccess(env:Env):Promise<void>{
 if(env.RER_DEMO==='1')return
 const ask=asksOnly(env)
 await(ask?beginAsking({db:env.DB,ask,now:Date.now,ends:ends(env)}):endAsking(env.DB))
}

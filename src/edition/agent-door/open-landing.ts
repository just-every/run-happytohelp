import type {Env} from '../../platform/env'
import {canReadApproval,type ApprovalRecord} from '../../vendor/agent-base/modules/agent-door/approvals'
import {settled} from '../../vendor/agent-base/modules/agent-door/interrupted'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {happyDoorOptions} from './index'

/** Where an Open that names a request takes this owner: to the request while it waits here for him, else to the list of
 * what waits. The id is only a place to go. Whether he may answer is decided at the answer, as always. */
export async function requestLanding(env:Env,ownerId:string,id:string):Promise<string>{
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))return '/agents'
 const row=await env.DB.prepare(`SELECT * FROM agent_door_approvals WHERE id=? AND state IN ('pending','executing') AND json_extract(saved,'$.expires_at')>?
  AND json_extract(saved,'$.tombstone') IS NULL`).bind(id,new Date().toISOString()).first<ApprovalRecord>()
 if(!row)return '/agents'
 const options=happyDoorOptions(env,String(env.APP_ORIGIN)),person=await options.people.person(ownerId)
 const rt:Runtime={options:options as Runtime['options'],tools:options.tools,now:Date.now}
 // A yes that was interrupted before it did anything waits for him again.
 if((await settled(rt,row)).state!=='pending')return '/agents'
 return person&&await canReadApproval(rt,person,JSON.parse(row.saved))?'/agents/approvals/'+id:'/agents'
}

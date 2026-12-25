import type {Env} from '../../platform/env'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {retire} from '../../vendor/agent-base/modules/agent-door/retired-refs'

/** The owner's note beside a no that his own computer brought. The agent reads it with its refused call and in the lists of what
 * he answered, as it does beside a no he gave on Today (owner-decision.ts). */
export async function noteDecline(env:Env,id:string,answer:Request){
 const {reason}=await answer.json() as {reason?:string}
 if(!reason)return
 const saved=await env.DB.prepare('SELECT saved FROM agent_door_approvals WHERE id=?').bind(id).first<string>('saved')
 if(!saved)return
 const result=await retire(env.DB,{...(JSON.parse(saved) as SavedApproval).result,outcome:'refused',code:'approval_rejected',fields:{owner_note:reason}})
 await env.DB.prepare(`UPDATE agent_door_approvals SET result=${result.sql} WHERE id=? AND state='rejected' AND result IS NULL`).bind(result.value,id).run()
}

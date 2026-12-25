import type {Env} from '../../platform/env'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {retire} from '../../vendor/agent-base/modules/agent-door/retired-refs'

/** The reason beside a no, from the page of the request or from the owner's own computer, and whether it is for this customer alone. The
 * agent reads it with its refused call, in the lists of what he answered and among the corrections, as it does beside a no he gave on
 * Today (owner-decision.ts). */
export async function noteDecline(env:Env,id:string,answer:Request){
 const body=await answer.json().catch(()=>null) as {reason?:unknown;only_this_customer?:unknown}|null
 const reason=typeof body?.reason==='string'?body.reason.trim().slice(0,1000):'',only=body?.only_this_customer===true
 if(!reason&&!only)return
 const saved=await env.DB.prepare('SELECT saved FROM agent_door_approvals WHERE id=?').bind(id).first<string>('saved')
 if(!saved)return
 const result=await retire(env.DB,{...(JSON.parse(saved) as SavedApproval).result,outcome:'refused',code:'approval_rejected',fields:{...(reason?{owner_note:reason}:{}),...(only?{only_this_customer:true}:{})}})
 await env.DB.prepare(`UPDATE agent_door_approvals SET result=${result.sql} WHERE id=? AND state='rejected' AND result IS NULL`).bind(result.value,id).run()
}

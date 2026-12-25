import type {Env} from '../../platform/env'
import {ASKS_PATH} from '../../vendor/agent-base/modules/business-access/asks'
import {nativeSession,provesPerson} from './people'
import {runsOutAt} from './runs-out'

/** A reader that knows the field asks for it. The Business and rer refuse an answer with a field they do not know. */
export const OPENED_HEADER='Rer-Native-Approval-Opened'
const ACTION='approval.opened'

/** The owner read a request that waits, on its page here, in a session that shows it is them. Only the last time is kept. Nobody
 * else's reading counts: no agent's, no teammate's, and not that of whoever merely holds the deployment. */
export async function noteOpened(env:Env,request:Request,approval:string){
 if(request.headers.has('authorization')||request.headers.has('sec-purpose'))return
 const actor=await nativeSession(env,request)
 if(actor?.role!=='owner'||!await provesPerson(env,request))return
 await env.DB.prepare(`INSERT INTO management_audit(id,project_id,actor_id,action,subject_id,created_at)
  SELECT ?1||':'||waiting.id,owner.project_id,owner.id,?1,waiting.id,?2 FROM agent_door_approvals waiting JOIN h2h_first_owner owner ON owner.id=?3 AND owner.project_id=?4
  WHERE waiting.id=?5 AND waiting.state='pending' ON CONFLICT(id) DO UPDATE SET actor_id=excluded.actor_id,created_at=excluded.created_at`)
  .bind(ACTION,Date.now(),actor.id,actor.projectId,approval).run()
}

type Read={approval?:string;opened_at?:string}
/** Adds `opened_at` to each request the reader is told of, where the owner of now has opened it. Left out where they never did. */
export async function withOpened(env:Env,request:Request,response:Response){
 if(!response.ok||request.headers.get(OPENED_HEADER)!=='v1')return response
 const body=await response.clone().json() as Read&{asks?:Read[]},reads=new URL(request.url).pathname===ASKS_PATH?body.asks??[]:[body]
 const rows=(await env.DB.prepare(`SELECT opened.subject_id approval,opened.created_at at FROM json_each(?) asked JOIN management_audit opened ON opened.id='${ACTION}:'||asked.value
  JOIN h2h_first_owner owner ON owner.id=opened.actor_id`).bind(JSON.stringify(reads.map(read=>read.approval))).all<{approval:string;at:number}>()).results
 const opened=new Map(rows.map(row=>[row.approval,new Date(row.at).toISOString()]))
 for(const read of reads){const at=opened.get(read.approval??'');if(at)read.opened_at=at}
 const headers=new Headers(response.headers);headers.delete('content-length');headers.set(OPENED_HEADER,'v1')
 return new Response(JSON.stringify(body),{status:response.status,headers})
}

/** Asked for in the same way: until when the owner's yes still comes in time for the customer, as the agent said it. */
export const RUNS_OUT_HEADER='Rer-Native-Approval-Runs-Out'
export async function withRunsOut(env:Env,request:Request,response:Response){
 if(!response.ok||request.headers.get(RUNS_OUT_HEADER)!=='v1')return response
 const body=await response.clone().json() as {approval?:string;runs_out_at?:string}
 const said=await env.DB.prepare("SELECT json_extract(saved,'$.args.runs_out_at') runs_out_at FROM agent_door_approvals WHERE id=?").bind(body.approval??'').first<{runs_out_at:unknown}>(),at=said&&runsOutAt({...said})
 if(typeof at==='number')body.runs_out_at=new Date(at).toISOString()
 const headers=new Headers(response.headers);headers.delete('content-length');headers.set(RUNS_OUT_HEADER,'v1')
 return new Response(JSON.stringify(body),{status:response.status,headers})
}

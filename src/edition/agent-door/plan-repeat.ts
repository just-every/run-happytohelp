/** A preview writes nothing to the workspace, and the same file finds the review it already has. So a preview that
 * failed, or that stopped without an answer, can run again under its own key. The door keeps such a key for good,
 * because another action may have taken effect before it failed. */
export const PLAN_TOOL='happytohelp.import.plan'
/** Longer than a preview takes. One that is still running can meet its repeat: only one of them is saved. */
const STOPPED_MS=2*60_000

export const planStillRunning={reason:'A preview with this idempotency_key started less than two minutes ago and has not answered. Send the same call again, with the same key, in two minutes. A finished preview then answers, and one that stopped runs again.'}

/** Whether this answer only repeats a preview that ended without a result, whose key is now free again. */
export async function planMayRunAgain(db:D1Database,request:Request,response:Response,now=Date.now()){
 if(response.status!==200||response.headers.get('Content-Type')?.split(';')[0]!=='application/json')return false
 const {params}=await request.json().catch(()=>({})) as {params?:{name?:unknown;arguments?:{idempotency_key?:unknown}}}
 const key=params?.arguments?.idempotency_key
 if(params?.name!==PLAN_TOOL||typeof key!=='string')return false
 const {result}=await response.clone().json() as {result?:{_meta?:Record<string,{code?:string}|null>}}
 const code=result?._meta?.['com.runeditrun/error']?.code
 // The first failure answers 500. Only its repeat arrives here as execution_failed.
 if(code!=='call_in_progress'&&code!=='execution_failed')return false
 const freed=await db.prepare(`DELETE FROM agent_door_calls WHERE agent IN (SELECT id FROM agent_door_agents) AND key=?1
  AND CASE WHEN outcome IS NULL THEN created_at<=?2 ELSE state<>'done' AND json_extract(outcome,'$.code')='execution_failed' END
  AND EXISTS(SELECT 1 FROM agent_door_audit a WHERE a.id=agent_door_calls.decision_id AND json_extract(a.row,'$.tool')=?3)`)
  .bind(key,now-STOPPED_MS,PLAN_TOOL).run()
 return freed.meta.changes>0
}

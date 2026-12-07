import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {guarded} from './context'
import type {Run} from './types'

/** Prepares and commits statements under the discarding person's authority:
 * every batch is guarded, and returns only its own statements' results. */
export interface DiscardWriter {prepare(sql:string):{bind(...params:unknown[]):unknown};batch(statements:any[]):Promise<{meta:{changes?:number}}[]>}
/** The owner's signed-in session guards an owner-route discard. */
export const sessionWriter=(env:Env,run:Run):DiscardWriter=>({prepare:sql=>env.DB.prepare(sql),batch:async statements=>(await guarded(env,run,statements)).slice(1,-2)})
export const discardableUpload=`source='upload' AND identity_audited=1 AND kit_job_id IS NULL
 AND NOT EXISTS(SELECT 1 FROM move_in_batches WHERE run_id=move_in_runs.id)
 AND NOT EXISTS(SELECT 1 FROM move_in_zendesk_pull_runs WHERE run_id=move_in_runs.id)`

/** A reviewed upload nobody approved is discarded whole: its private files, staged
 * records, identity index and run go, so the same file can be uploaded and
 * reviewed afresh. Nothing reaches the workspace: a Ready run has no batches, no
 * kit job and no native effect. The run is marked first and removed last, so an
 * interrupted discard stays listed as Discarding, is retried by discarding again,
 * and is still found by a contact erasure meanwhile. A pulled batch belongs to
 * its pull and is not discarded here. */
export async function discardReview(env:Env,run:Run,db:DiscardWriter,beforeFiles?:()=>Promise<void>):Promise<void>{
 if(run.source==='zendesk-pull')throw new HTTPException(409,{message:'A pulled batch is managed by its Zendesk pull'})
 if(!['ready','discarding'].includes(run.state))throw new HTTPException(409,{message:'Only a review that was never approved can be discarded'})
 if(run.identity_audited!==1)throw new HTTPException(409,{message:'This older review needs a complete identity audit before it can be discarded'})
 const changed=()=>new HTTPException(409,{message:'This import changed while it was being discarded'})
 const [marked]=await db.batch([db.prepare(`UPDATE move_in_runs SET state='discarding',updated_at=MAX(updated_at+1,?2) WHERE id=?1 AND state IN ('ready','discarding') AND ${discardableUpload}`).bind(run.id,Date.now())])
 if(!marked.meta.changes)throw changed()
 const prefix=`move-in/${run.project_id}/${run.id}/`
 let cursor:string|undefined
 do{const listed=await env.FILES.list({prefix,cursor,limit:100});if(listed.objects.length){await beforeFiles?.();await env.FILES.delete(listed.objects.map(object=>object.key))};cursor=listed.truncated?listed.cursor:undefined}while(cursor)
 const held=`EXISTS(SELECT 1 FROM move_in_runs WHERE id=?1 AND state='discarding' AND ${discardableUpload})`
 const [,,removed]=await db.batch([
  db.prepare(`DELETE FROM move_in_records WHERE run_id=?1 AND ${held}`).bind(run.id),
  db.prepare(`DELETE FROM move_in_identity_links WHERE run_id=?1 AND ${held}`).bind(run.id),
  db.prepare(`DELETE FROM move_in_runs WHERE id=?1 AND state='discarding' AND ${discardableUpload}`).bind(run.id)])
 if(!removed.meta.changes)throw changed()
}

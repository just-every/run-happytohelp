import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {sha256} from '../import-kit/src/d1/index'
import {objectKey} from './run-store'
import {readReview} from './review-custody'
import {LIMITS,type Run} from './types'

/** The original unique (workspace, vendor, artifact_hash) key is review 1. Only
 * an explicit new review gets a numbered suffix. The digest, bytes, plans,
 * jobs and erasure index of every previous review stay intact. Two requests
 * from the same review compete for the same next key. */
export const uploadDigest=(run:Pick<Run,'artifact_hash'>)=>run.artifact_hash.split(':')[0]
export const reviewNumber=(run:Pick<Run,'artifact_hash'>)=>Number(run.artifact_hash.split(':')[1]??1)
export const uploadKey=(digest:string,number:number)=>number===1?digest:`${digest}:${number}`
export const zendeskUpload=(run:Run)=>run.vendor==='zendesk'&&run.source==='upload'
export const canReviewAgain=(run:Run)=>zendeskUpload(run)&&['completed','undone'].includes(run.state)&&!!run.review_fingerprint&&!!run.plan_json

/** A normal repeat always opens the latest surviving review. An erased
 * original takes precedence over every review, even an older one. */
export async function latestUpload(env:Env,project:string,digest:string){
 return env.DB.prepare(`SELECT * FROM move_in_runs WHERE id=(SELECT id FROM move_in_runs
  WHERE project_id=? AND vendor='zendesk' AND artifact_hash GLOB ?
  ORDER BY state='erased' DESC,length(artifact_hash) DESC,artifact_hash DESC LIMIT 1)`)
  .bind(project,digest+'*').first<Run>()
}

export async function reviewOriginal(env:Env,run:Run,fingerprint:unknown){
 if(run.state==='erased')throw new HTTPException(410,{message:'This export contains erased data and cannot be replayed'})
 if(!canReviewAgain(run)||typeof fingerprint!=='string'||fingerprint!==run.review_fingerprint||fingerprint!==JSON.parse(run.plan_json!).fingerprint)
  throw new HTTPException(409,{message:'Open the completed or undone Zendesk upload before starting another review.'})
 const unavailable=()=>new HTTPException(409,{message:'The original file could not be verified. No new review was started.'})
 const review=await readReview(env,run,fingerprint).catch(error=>{
  if(error instanceof Error&&['reviewed_plan_missing','reviewed_plan_changed'].includes(error.message))throw unavailable()
  throw error
 })
 const {original}=review
 if(run.object_key!==objectKey(run,'original')||original.key!==run.object_key||original.size!==run.bytes||
    run.bytes>LIMITS.inputBytes||uploadKey(original.sha256,review.reviewNumber??1)!==run.artifact_hash)throw unavailable()
 const object=await env.FILES.get(run.object_key)
 if(!object||object.size!==run.bytes)throw unavailable()
 const bytes=new Uint8Array(await object.arrayBuffer())
 if(sha256(bytes)!==original.sha256)throw unavailable()
 return bytes
}

/** Checked in the same transaction as a new upload and its identity fences. */
export function previousReviewGuard(env:Env,run:Run){
 return env.DB.prepare(`INSERT INTO ik_d1_assertions(ok) SELECT CASE WHEN EXISTS(
  SELECT 1 FROM move_in_runs WHERE id=? AND project_id=? AND actor_id=? AND vendor='zendesk' AND source='upload'
   AND artifact_hash=? AND state=? AND review_fingerprint=? AND identity_audited=1
 ) THEN 1 ELSE 0 END`).bind(run.id,run.project_id,run.actor_id,run.artifact_hash,run.state,run.review_fingerprint)
}

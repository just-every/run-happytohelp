import {Buffer} from 'node:buffer'
import {createHash} from 'node:crypto'
import type {Env} from '../../../../platform/env'
import {ToolRefusal,type ToolContext} from '../../../../vendor/agent-base/modules/agent-door/index'
import type {EffectPlan} from '../../../../vendor/agent-base/modules/agent-door/effect-types'
import {archive,restoreCheck} from '../../../import-kit/src/door/archive'
import {CHUNK_BYTES,uploads} from '../../../import-kit/src/door/uploads'
import {sql} from '../../../import-kit/src/door/store'
import {sha256} from '../../../import-kit/src/provenance/identity'
import {uploadDigest} from '../../upload-history'
import {discardableUpload} from '../../discard'
import {type Run,LIMITS} from '../../types'
import {catchupAccess,catchupRequest} from './access'

type Review=Pick<Run,'id'|'filename'|'artifact_hash'|'bytes'|'object_key'|'created_at'|'state'>
export interface Retention {review:Review;upload:string;bytes?:Uint8Array;archiveId?:string}
const held=():never=>{throw new ToolRefusal('effect_evidence_unavailable')}

async function verifiedArchive(env:Env,id:string,run:Review){
 const digest=createHash('sha256')
 let ordinal=0,size=0
 while(size<run.bytes){
  const page=await env.DB.prepare('SELECT ordinal,base64,size,sha256 FROM ik_door_archive_chunks WHERE archive_id=? AND ordinal>=? ORDER BY ordinal LIMIT 12')
   .bind(id,ordinal).all<{ordinal:number;base64:string;size:number;sha256:string}>()
  if(!page.results.length)return held()
  for(const chunk of page.results){
   const data=Buffer.from(chunk.base64,'base64')
   if(chunk.ordinal!==ordinal++||data.length!==Math.min(CHUNK_BYTES,run.bytes-size)||data.length!==chunk.size||sha256(data)!==chunk.sha256)return held()
   size+=data.length
   digest.update(data)
  }
 }
 if(size!==run.bytes||digest.digest('hex')!==run.artifact_hash)return held()
}

export async function reviewRetention(env:Env,ctx:ToolContext,label:string,preserve=false){
 const {order}=await catchupAccess(env,ctx)
 const ledger=await env.DB.prepare('SELECT run_id,reviewer_id,fingerprint,discarded_at FROM h2h_import_order_reviews WHERE order_digest=? AND label=?')
  .bind(order.digest,label).first<{run_id:string;reviewer_id:string;fingerprint:string;discarded_at:number|null}>()
 if(!ledger||ledger.reviewer_id!==ctx.person.id)return held()
 const evidence={order:order.digest,review:ledger.run_id,fingerprint:ledger.fingerprint}
 const effects:EffectPlan['effects']=[]
 if(preserve&&ledger.discarded_at!==null)return held()
 if(ledger.discarded_at!==null)return {effects:[{kind:'internal',write:'read-discard-receipt'}],evidence}
 const stored=await env.DB.prepare(`SELECT id,filename,artifact_hash,bytes,object_key,created_at,state FROM move_in_runs
  WHERE id=? AND project_id=? AND actor_id=? AND vendor='zendesk' AND review_fingerprint=?
   AND state IN ('ready','discarding') AND ${discardableUpload}`).bind(ledger.run_id,order.project_id,ledger.reviewer_id,ledger.fingerprint).first<Review>()
 if(!stored)return held()
 // Archives verify the exact file bytes. The database guard still names this particular review.
 const run={...stored,artifact_hash:uploadDigest(stored)}
 if(run.object_key!==`move-in/${order.project_id}/${run.id}/original`||run.bytes<1||run.bytes>LIMITS.inputBytes)return held()
 const guard=preserve?[sql(`EXISTS(SELECT 1 FROM move_in_runs WHERE id=? AND project_id=? AND actor_id=? AND vendor='zendesk'
  AND review_fingerprint=? AND artifact_hash=? AND bytes=? AND state IN ('ready','discarding') AND ${discardableUpload})`,
  run.id,order.project_id,ledger.reviewer_id,ledger.fingerprint,stored.artifact_hash,run.bytes)]:[]
 const upload='review-original-'+sha256(JSON.stringify([order.digest,run.id,run.artifact_hash]))
 const retention:Retention={review:run,upload}
 const saved=await env.DB.prepare(`SELECT id FROM ik_door_archives WHERE installation_id=? AND namespace='zendesk' AND upload_id=? AND bundle_sha256=?
  AND total_chunks=(SELECT count(*) FROM ik_door_archive_chunks c WHERE c.archive_id=ik_door_archives.id)`)
  .bind(order.installation_id,upload,run.artifact_hash).first<{id:string}>()
 if(saved){
  await verifiedArchive(env,saved.id,run)
  retention.archiveId=saved.id
  if(preserve)effects.push({kind:'internal',write:'verify-reviewed-original'})
  else effects.push({kind:'remove',retention:'replicated',removingResource:run.object_key,survivingResource:'archive/'+saved.id,
   removingDigest:run.artifact_hash,survivingDigest:run.artifact_hash})
  return {effects,evidence:{...evidence,archive:saved.id},retention,guard}
 }
 if(!preserve)return {effects:[{kind:'remove',retention:'sole-copy',removingResource:run.object_key}],evidence}
 const object=await env.FILES.get(run.object_key)
 if(!object||object.size!==run.bytes)return held()
 const bytes=new Uint8Array(await object.arrayBuffer())
 if(sha256(bytes)!==run.artifact_hash)return held()
 retention.bytes=bytes
 return {effects:[{kind:'internal',write:'preserve-reviewed-original'}],evidence:{...evidence,original:run.artifact_hash},retention,guard}

}

/** The existing Import Kit archive keeps exactly the removed pack and registers
 * its erasure identities. Verify the archived bytes before releasing R2 custody.
 * A cut-off attempt can resume using the already-committed archive. */
export async function preserveReview(env:Env,ctx:ToolContext,retention:Retention,tool:string){
 const {review,upload,bytes}=retention
 let archiveId=retention.archiveId
 if(!archiveId){
  if(!bytes)return held()
  const {request}=await catchupRequest(env,ctx,'uploads',tool,'signed-business')
  const totalChunks=Math.ceil(bytes.length/CHUNK_BYTES)
  for(let index=0;index<totalChunks;index++){
   const part=Buffer.from(bytes.subarray(index*CHUNK_BYTES,(index+1)*CHUNK_BYTES))
   await uploads(request,{uploadId:upload,name:review.filename,bundleSha256:review.artifact_hash,totalBytes:bytes.length,
    totalChunks,index,chunkSha256:sha256(part),base64:part.toString('base64')})
  }
  const create=await catchupRequest(env,ctx,'archive',tool,'signed-business')
  archiveId=(await archive(create.request,{uploadId:upload,tool:'zendesk',takenAt:new Date(review.created_at).toISOString()})).archiveId
 }
 const check=await catchupRequest(env,ctx,'restore-check',tool,'signed-business')
 const result=await restoreCheck(check.request,{archiveId})
 if(result.bundleSha256!==review.artifact_hash||result.bytes!==review.bytes)return held()
 const guard=sql(`EXISTS(SELECT 1 FROM ik_door_archives a WHERE a.id=? AND a.upload_id=? AND a.bundle_sha256=?
  AND a.total_chunks=(SELECT count(*) FROM ik_door_archive_chunks c WHERE c.archive_id=a.id))`,archiveId,upload,review.artifact_hash)
 return {guard,archiveId,bytes:result.bytes,sha256:result.bundleSha256}
}

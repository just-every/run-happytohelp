import type {Env} from '../../platform/env'
import type {SourceRecord} from '../import-kit/src/types'
import {canonicalJson,sha256,sourceIdentity} from '../import-kit/src/provenance/identity'
import {recordKey,type Run,type SourceClaim} from './types'

/** A deployed pack may already hold an ID under its pre-normalization hash.
 * Read only the packing fields from the upload that owns that claim. Rebuild
 * the old hash from today's payload so even a change outside native fields
 * still conflicts. The original claim and its kit journals remain intact. */
export async function legacyPackingMatches(env:Env,run:Run,records:SourceRecord[],claims:Map<string,SourceClaim>){
 const matches=new Map<string,SourceClaim>()
 if(run.vendor!=='zendesk')return matches
 const candidates=new Map<string,{record:SourceRecord;claim:SourceClaim}>()
 for(const record of records){
  const claim=claims.get(sourceIdentity(run.project_id,run.vendor,record.kind,record.sourceId))
  if(claim&&claim.source_hash!==record.payloadHash)candidates.set(recordKey(record),{record,claim})
 }
 if(!candidates.size)return matches
 const wanted=[...candidates].map(([key,{claim}])=>[key,claim.job_id,claim.source_hash])
 const {results}=await env.DB.prepare(`WITH wanted AS MATERIALIZED (
   SELECT value->>0 key,value->>1 job,value->>2 hash FROM json_each(?1)
  ), owners AS MATERIALIZED (
   SELECT DISTINCT r.id,w.job FROM wanted w JOIN move_in_batches b ON b.kit_job_id=w.job
   JOIN move_in_runs r ON r.id=b.run_id WHERE r.project_id=?2 AND r.vendor='zendesk' AND r.state<>'erased'
   UNION SELECT r.id,w.job FROM wanted w JOIN move_in_runs r ON r.kit_job_id=w.job
   WHERE r.project_id=?2 AND r.vendor='zendesk' AND r.state<>'erased'
  )
  SELECT DISTINCT w.key,stored.record_json->'$.payload._offline_provenance' provenance,
   stored.record_json->'$.payload._offline.provenance' ticket_provenance,
   stored.record_json->'$.payload._offline.redacted_urls' redacted
  FROM owners o JOIN move_in_records stored ON stored.run_id=o.id
  JOIN wanted w ON w.job=o.job AND w.hash=stored.record_json->>'$.payloadHash'
   AND w.key=(stored.record_json->>'$.kind')||'/'||(stored.record_json->>'$.sourceId')
  WHERE provenance IS NOT NULL OR ticket_provenance IS NOT NULL OR redacted IS NOT NULL`)
  .bind(JSON.stringify(wanted),run.project_id)
  .all<{key:string;provenance:string|null;ticket_provenance:string|null;redacted:string|null}>()
 for(const row of results){
  const {record,claim}=candidates.get(row.key)!
  const payload={...record.payload as Record<string,unknown>}
  if(row.provenance!==null)payload._offline_provenance=JSON.parse(row.provenance)
  if(record.kind==='ticket'&&(row.ticket_provenance!==null||row.redacted!==null)){
   const offline={...payload._offline as Record<string,unknown>}
   if(row.ticket_provenance!==null)offline.provenance=JSON.parse(row.ticket_provenance)
   if(row.redacted!==null)offline.redacted_urls=JSON.parse(row.redacted)
   payload._offline=offline
  }
  if(sha256(canonicalJson(payload))===claim.source_hash)matches.set(row.key,claim)
 }
 return matches
}

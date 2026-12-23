import type {Env} from '../../../platform/env'
import type {SourceBundle,SourceRecord,MappingResult} from '../../import-kit/src/types'
import type {ImportDoorRawSource} from '../../import-kit/src/door/types'
import {sha256} from '../../import-kit/src/provenance/identity'
import {AdmissionError} from '../readers/admission-error'
import {archiveChunk} from '../readers/archive'
import {parseFile,indexFile} from '../readers/records'
import {prepareBundle} from '../preparation'
import {readHeldTickets} from '../held-ticket'
import {readHeldConversations} from '../held-conversation'
import {uploadIdentities,erasedUpload} from '../identities'
import type {EarlierFiles} from './earlier-files'
import {LIMITS,MAPPING_VERSION,recordKey,type PreparedMapping,type Run,type Vendor} from '../types'

/** The products whose files a Business agent can bring in. */
export const DOOR_VENDORS=['zendesk','helpscout','intercom','freshdesk'] as const satisfies readonly Vendor[]
export type DoorVendor=typeof DOOR_VENDORS[number]
export const doorVendor=(namespace:string):namespace is DoorVendor=>(DOOR_VENDORS as readonly string[]).includes(namespace)

/** Whole-bundle mapping is prepared asynchronously once, before Base calls the
 * synchronous mapper. No provider, timer or second HTML converter is involved. */
export function importDoorSource(env:Env,projectId:string,ownerId:string,vendor:DoorVendor,onPrepared:(hash:string)=>void=()=>{},grantor=ownerId,earlierFiles:()=>Promise<EarlierFiles|undefined>=async()=>undefined){
 let prepared:PreparedMapping|undefined,refusal:string|undefined,location:{artifact?:string;row?:number;pointer?:string}|undefined
 const source:ImportDoorRawSource={format:'raw',mapping:{version:MAPPING_VERSION,map(record){
  if(!prepared)throw new Error('move_in_mapping_not_prepared')
  const key=recordKey(record),rejection=prepared.rejections.get(key)
  const result:MappingResult={effects:rejection||prepared.known.has(key)?[]:prepared.effects.get(key)??[],unmapped:(prepared.omissions.get(key)??[]).map(reason=>({reason})),...(rejection?{rejection}:{})}
  return result
 }},async readRaw(upload,limits){
  try{
   const indexed=await uploadIdentities(projectId,vendor,upload.name,upload.bytes)
   if(await erasedUpload(env,projectId,indexed.links)||!indexed.complete&&await env.DB.prepare('SELECT 1 FROM move_in_erased_identities WHERE project_id=? LIMIT 1').bind(projectId).first())throw new Error('source_erased')
   if(await env.DB.prepare("SELECT 1 FROM move_in_runs WHERE project_id=? AND vendor=? AND state='erased' AND identity_audited<>1 LIMIT 1").bind(projectId,vendor).first())throw new Error('source_erased')
   // This reader runs only after Base consumes the valid grant. Reconcile a
   // bounded contact-key page here, never from the pre-nonce source resolver.
   const stale=(await env.DB.prepare('SELECT k.contact_id,c.email FROM move_in_contact_keys k JOIN contacts c ON c.id=k.contact_id AND c.project_id=k.project_id WHERE k.project_id=? AND k.email_digest IS NULL ORDER BY k.contact_id LIMIT 101').bind(projectId).all<{contact_id:string;email:string}>()).results
   if(stale.length){const {emailKey}=await import('../contact-keys');await env.DB.batch(stale.slice(0,100).map(row=>env.DB.prepare('UPDATE move_in_contact_keys SET email_digest=? WHERE project_id=? AND contact_id=? AND EXISTS(SELECT 1 FROM contacts WHERE id=? AND project_id=? AND email IS ?)').bind(emailKey(projectId,row.email),projectId,row.contact_id,row.contact_id,projectId,row.email)))}
   if(stale.length>100)throw new Error('move_in_contact_index_retry')
   // Only hashes enter this private admission journal. Native erasure follows
   // these aliases even for rejected records or a pre-existing native contact.
   for(let start=0;start<indexed.links.length;start+=500){
    const data=JSON.stringify(indexed.links.slice(start,start+500)),guard=()=>env.DB.prepare(`INSERT INTO ik_d1_assertions(ok) SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM json_each(?2) x JOIN move_in_erased_identities e ON e.project_id=?1 AND e.digest=json_extract(x.value,'$.digest'))
     AND EXISTS(SELECT 1 FROM ik_door_uploads u JOIN h2h_import_door_claim c ON c.installation_id=u.installation_id WHERE c.project_id=?1 AND u.namespace=?3 AND u.bundle_sha256=?4)
     THEN 1 ELSE 0 END`).bind(projectId,data,vendor,upload.sha256)
    try{await env.DB.batch([guard(),env.DB.prepare(`INSERT OR IGNORE INTO h2h_import_door_identities(project_id,bundle_sha256,digest,source_digest) SELECT ?1,?2,json_extract(value,'$.digest'),json_extract(value,'$.source') FROM json_each(?3)`).bind(projectId,upload.sha256,data),guard(),env.DB.prepare('DELETE FROM ik_d1_assertions')])}catch{if(await erasedUpload(env,projectId,indexed.links))throw new Error('source_erased');throw new Error('move_in_identity_index_retry')}
   }
   const bundle:SourceBundle={records:[],artifacts:[],diagnostics:[]};let cursor=0,positions=0,bytes=0
   do{const chunk=await archiveChunk(upload.name,upload.bytes,cursor)
    for(const file of chunk.files){bytes+=file.bytes.length;if(bytes>Math.min(LIMITS.expandedBytes,limits.maxBytes))throw new Error('source_byte_limit')
     const index=indexFile(file,vendor,Math.min(LIMITS.records,limits.maxRecords)-positions);positions+=index.length
     if(positions>Math.min(LIMITS.records,limits.maxRecords))throw new Error('source_record_limit')
     for(const item of parseFile(file,vendor,0,LIMITS.records,index)){
      if(item.diagnostic&&!item.record)throw Object.assign(new Error(item.diagnostic.code),{at:item.diagnostic.location})
      if(item.record)bundle.records.push(item.record)
      if(item.diagnostic)bundle.diagnostics.push(item.diagnostic)
     }
     bundle.artifacts.push({name:file.name,sha256:sha256(file.bytes),size:file.bytes.length,original:{status:'unavailable',reason:'not-supplied'}})
    }
    if(chunk.done)break;cursor=chunk.next
   }while(true)
   // Shared collision and ownership passes use only the server-bound workspace.
   const run={project_id:projectId,actor_id:ownerId,vendor} as Run
   // The kit counts repeats. Map one representative per ID so an identical
   // repeated user cannot look like two owners of the same mailbox.
   const unique=new Map<string,SourceRecord>(),duplicates:SourceRecord[]=[],conflicts=new Set<string>()
   for(const record of bundle.records){
    const key=recordKey(record),prior=unique.get(key)
    if(!prior){unique.set(key,record);continue}
    duplicates.push(record)
    if(prior.payloadHash!==record.payloadHash)conflicts.add(key)
   }
   const earlier=await earlierFiles(),given=[...unique.values()],{records,deleted=[],same=[]}:{records:SourceRecord[];deleted?:SourceRecord[];same?:SourceRecord[]}=vendor==='zendesk'?await readHeldTickets(env,projectId,given,conflicts,earlier)
    :vendor==='intercom'||vendor==='freshdesk'?await readHeldConversations(env,projectId,vendor,given,conflicts,earlier):{records:given}
   const result=await prepareBundle(env,run,{...bundle,records},conflicts,statements=>env.DB.batch(statements),grantor,earlier)
   result.source.records.push(...duplicates)
   if(earlier)result.source.records=earlier.settle(result.source.records,result.prepared)
   for(const note of deleted){result.source.records.push(note);result.prepared.omissions.set(recordKey(note),['ticket_deleted_there'])}
   for(const note of same){result.source.records.push(note);result.prepared.omissions.set(recordKey(note),['nothing_new_since_import'])}
   prepared=result.prepared;onPrepared(upload.sha256)
   if(result.source.records.length>Math.min(LIMITS.records,limits.maxRecords))throw new Error('source_record_limit')
   return result.source.records.map(record=>({kind:record.kind,sourceId:record.sourceId,payload:record.payload,...(record.location.pointer!==undefined?{pointer:record.location.pointer}:{})}))
  }catch(error){refusal=error instanceof Error?error.message:'move_in_source_refused';location=error instanceof AdmissionError?error.diagnostic.location:(error as {at?:typeof location}|null)?.at;throw error}
 }}
 return {source,get refusal(){return refusal},
  /** Why the reader refused the upload and where: a fixed code and a place in the file, never a source value. */
  get problem(){return refusal&&/^[a-z][a-z0-9_]*$/.test(refusal)?{problem:refusal,...(location?.artifact!==undefined?{file:location.artifact}:{}),...(location?.row!==undefined?{line:location.row}:{}),...(location?.pointer?{pointer:location.pointer}:{})}:{}}}
}

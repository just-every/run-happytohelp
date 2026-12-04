import type {Env} from '../../platform/env'
import type {Diagnostic} from '../import-kit/src/types'
import {LIMITS,recordKey,type MoveInSourceRecord,type Run} from './types'
import {canonicalJson,sha256} from '../import-kit/src/provenance/identity'
import {packingLocations,withoutPackingProvenance} from './readers/zendesk-offline'

/** Only one page of raw D1 strings overlaps the parsed records. Duplicate
 * comparison finishes here, so neither its strings nor the result pages stay
 * live while mapping effects and writing the reviewed children. */
export async function reviewRecords(env:Env,run:Run){
 const records:MoveInSourceRecord[]=[],diagnostics:Diagnostic[]=JSON.parse(run.diagnostics_json),seen=new Map<string,string>(),conflicts=new Set<string>()
 let ordinal=-1,total=0
 while(true){
  const rows=(await env.DB.prepare('SELECT ordinal,record_json,serialized FROM move_in_records WHERE run_id=? AND ordinal>? ORDER BY ordinal LIMIT ?').bind(run.id,ordinal,LIMITS.parseBatch).all<{ordinal:number;record_json:string;serialized:string}>()).results
  for(const row of rows){
   const record:MoveInSourceRecord=JSON.parse(row.record_json),key=recordKey(record)
   if(run.vendor==='zendesk'){
    const payload=withoutPackingProvenance(record.kind,record.payload)
    if(payload!==record.payload){
     const locations=packingLocations(record.kind,record.payload)
     if(locations!==undefined)record.packingLocations=locations
     record.payload=payload;record.payloadHash=sha256(canonicalJson(payload))
    }
   }
   const signature=run.vendor==='zendesk'?record.payloadHash:row.serialized
   if(seen.has(key)&&(run.vendor==='intercom'||seen.get(key)!==signature)){
    conflicts.add(key)
    diagnostics.push({severity:'error',code:'conflicting_duplicate_id',message:`Conflicting ${record.kind} ID ${record.sourceId}`,kind:record.kind,sourceId:record.sourceId,location:record.location})
   }else if(!seen.has(key)){seen.set(key,signature);records.push(record)}
  }
  total+=rows.length
  if(rows.length<LIMITS.parseBatch)break
  ordinal=rows[rows.length-1].ordinal
 }
 return {records,diagnostics,conflicts,duplicates:total-records.length}
}

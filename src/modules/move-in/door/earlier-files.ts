import {canonicalJson,sha256} from '../../import-kit/src/provenance/identity'
import type {DoorSnapshot} from '../../import-kit/src/door/types'
import type {Json,SourceRecord} from '../../import-kit/src/types'
import {KEPT_AS_IMPORTED,keepsChanged} from '../preparation'
import {sourceRecord} from '../readers/common'
import {STAFF_REQUESTER} from '../readers/staff-requesters'
import {MAPPING_VERSION,recordKey,type PreparedMapping,type SourceClaim} from '../types'

/** What the kit remembers of the files before this one, asked as an agent that imports every hour needs it. The kit
 * compares a record by its bytes alone: the same bytes are never read twice, and changed bytes are a new version. */
export interface EarlierFiles {
 /** The claim an earlier file holds on this record, under the hash of the bytes as they arrive now. */
 claim(record:SourceRecord):SourceClaim|undefined
 /** The records to hand to the kit, once they have been prepared. */
 settle(records:SourceRecord[],prepared:PreparedMapping):SourceRecord[]
 /** When a ticket nobody has here was deleted in Zendesk, in Unix milliseconds. */
 deletedAt(ticket:string):number|undefined
}

const CHANGED='_changed_there',DELETED='deleted_ticket'
/** The same record in different bytes, for one the kit already remembers as refused. */
const again=(record:SourceRecord)=>{const payload={...record.payload as Record<string,Json>,_sent_again:true};return {...record,payload,payloadHash:sha256(canonicalJson(payload))}}

export function earlierFiles(snapshot:DoorSnapshot,jobId:string):EarlierFiles{
 const held=new Map<string,string>(),refused=new Map<string,string>(),deleted=new Map<string,number>()
 for(const record of snapshot.records){
  const key=`${record.kind}/${record.sourceId}`
  if(record.targets.length)held.set(key,record.sourceHash)
  else if(record.kind===DELETED){const [ticket,at]=record.sourceId.split('@');deleted.set(ticket,Math.max(Number(at),deleted.get(ticket)??0))}
  else refused.set(key,record.sourceHash)
 }
 // Only an object can carry the mark, and only a record the kit knows under other bytes needs the comparison.
 const sentAgain=(record:SourceRecord,hash:string|undefined)=>hash!==undefined&&hash!==record.payloadHash&&record.payload!==null&&typeof record.payload==='object'&&again(record).payloadHash===hash
 return {
  claim(record){
   const hash=held.get(recordKey(record));if(hash===undefined)return
   return {identity:'',source_hash:sentAgain(record,hash)?record.payloadHash:hash,mapping_version:MAPPING_VERSION,effects_hash:'',job_id:jobId}
  },
  settle(records,prepared){return records.flatMap(record=>{
   const key=recordKey(record),hash=held.get(key)
   if(hash!==undefined){
    if(sentAgain(record,hash))return [again(record)]
    if(hash===record.payloadHash||!prepared.known.has(key)||!keepsChanged(record.kind)&&record.kind!=='ticket_comment')return [record]
    // The person, company or field stays as imported, and so does a comment written the same with other details. The
    // kit hears only that it changed, never the new value.
    if(record.kind===STAFF_REQUESTER)return []
    const kind=record.kind+CHANGED
    prepared.omissions.set(`${kind}/${record.sourceId}`,[KEPT_AS_IMPORTED])
    return [{...record,kind,payload:{id:record.sourceId,changed:record.payloadHash}}]
   }
   // The kit never reads refused bytes again. What stood in the way may have come since, so a record that can come
   // in now is given to it once more. Access for staff is never granted by a repeat.
   const before=refused.get(key);if(before===undefined)return [record]
   const effects=prepared.effects.get(key)??[],ready=effects.length>0&&!prepared.rejections.has(key)&&!prepared.known.has(key)&&!effects.some(effect=>effect.targetKind==='staff')
   if(before===record.payloadHash)return [ready?again(record):record]
   return [sentAgain(record,before)&&!ready?again(record):record]
  })},
  deletedAt:ticket=>deleted.get(ticket)
 }
}

/** Zendesk's exports go on naming a deleted ticket. One that never came here leaves only this note, so an older file
 * that still holds the ticket does not bring it back as somebody who waits. */
export function noteDeleted(record:SourceRecord,at:number):SourceRecord{
 return sourceRecord('zendesk',DELETED,`${record.sourceId}@${at}`,{id:record.sourceId,at},record.location.artifact,record.artifactHash,record.location.row??1,record.location.pointer)
}

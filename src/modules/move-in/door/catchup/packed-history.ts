import type {SourceRecord} from '../../../import-kit/src/types'
import {safeValue} from '../../../import-kit/src/readers/records'
import {parseFile} from '../../readers/records'
import {LIMITS} from '../../types'
import {ToolRefusal} from '../../../../vendor/agent-base/modules/agent-door/index'

/** A signed source can describe an attachment. Only its metadata is within
 * the closed-history order; the importer must never fetch or publish a file. */
export function historySource(source:SourceRecord):boolean{
 const p=source.payload as Record<string,any>
 if(!p||typeof p!=='object')return false
 if(source.kind==='user')return p.role==='end-user'
 if(source.kind!=='ticket'||p.status!=='closed'||p._offline?.attachments?.length||!Array.isArray(p.comments))return false
 const containsFile=(entry:unknown):boolean=>{
  if(!entry||typeof entry!=='object')return false
  return Object.entries(entry).some(([key,value])=>['base64','bytes','data','body','content'].includes(key)||
   typeof value==='string'&&value.startsWith('data:')||containsFile(value))
 }
 return !containsFile(p.attachments)&&p.comments.every((comment:any)=>!containsFile(comment?.attachments))
}

/** The order issuer signs the documented offline pack. Binary files, live
 * sources and Help Center/configuration records are outside this receiver. */
export function packedHistory(name:string,bytes:Uint8Array){
 if(bytes.length>LIMITS.inputBytes||!/(?:\.ndjson|\.jsonl|\.json)$/i.test(name))throw new ToolRefusal('order_source_mismatch')
 const records:SourceRecord[]=[]
 for(const item of parseFile({name,bytes},'zendesk',0,LIMITS.records)){
  const source=item.record,p=source?.payload as Record<string,any>|undefined
  if(!source||!p||item.diagnostic||!historySource(source))throw new ToolRefusal('order_source_mismatch')
  safeValue(p)
  records.push(source)
 }
 if(!records.length)throw new ToolRefusal('order_source_mismatch')
 return records
}

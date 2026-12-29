import {reviewRanges} from './review-ranges'
import {publicationCategory,type PublicationCategory} from './category-publication'
import {putPrivateAll} from './private-custody'
import {Buffer} from 'node:buffer'
import {reviewNumber,uploadDigest} from './upload-history'
import type {Env} from '../../platform/env'
import {canonicalJson,sha256,type SourceBundle} from '../import-kit/src/d1/index'
import {buildImportPlan} from '../import-kit/src/plan/index'
import {importContext} from './context'
import {nativeStatementCount} from './targets'
import {peopleGiven,publicationContact,type PublicationContact} from './publication'
import {custodyVersions,type CustodyFile} from './review-custody'
import {objectKey,updateRun} from './run-store'
import {STAFF_EVIDENCE_CARRIED} from './staff-review'
import {LIMITS,MAPPING_REVISION,MAPPING_VERSION,recordKey,RECORD_LIMITS,type Run,type PreparedMapping,type SourceClaim} from './types'
/** The words a report link shows for an imported record: its subject, name or title. */
function targetLabel(value:any){const t=value?.tables??{},label=t.companies?.[0]?.name||t.move_in_conversations?.[0]?.subject||t.contacts?.[0]?.name||t.contacts?.[0]?.email||t.knowledge_articles?.[0]?.title||t.macros?.[0]?.title||t.knowledge_categories?.[0]?.name||t.workspace_tags?.[0]?.name||t.workflow_rules?.[0]?.name||t.sla_policies?.[0]?.name||t.workflow_calendars?.[0]?.name||t.ticket_groups?.[0]?.name||t.ticket_views?.[0]?.name||t.ticket_fields?.[0]?.name||(t.request_forms?.[0]?JSON.parse(t.request_forms[0].config_json).title:null);return typeof label==='string'&&label.trim()?label.trim().slice(0,120):undefined}
/** When the newest message or note in a Zendesk file was written: whoever compares it with the old desk must know where the file ends. */
function newestMessageAt(run:Run,source:SourceBundle){
 if(run.vendor!=='zendesk')return
 let newest=-Infinity
 for(const {kind,payload} of source.records){
  const p=payload as any,times=kind==='ticket'?[p.created_at,...(Array.isArray(p.comments)?p.comments.map((comment:any)=>comment?.created_at):[])]:kind==='ticket_comment'?[p.created_at]:[]
  for(const time of times){const at=typeof time==='string'?Date.parse(time):NaN;if(at>newest)newest=at}
 }
 return Number.isFinite(newest)?newest:undefined
}
export interface ChildPlan {ordinal:number;key:string;fingerprint:string;total:number;bytes:number}
export interface ReviewManifest {version:1;projectId:string;actorId:string;vendor:string;mappingVersion:string;mappingRevision?:number;batches:ChildPlan[];contacts?:PublicationContact[];people?:string[];retainedSources?:SourceClaim[];categories?:PublicationCategory[];staffRole?:'admin'|'operator';reviewNumber?:number;original:CustodyFile;artifacts:CustodyFile[];diagnostics:any[];fingerprint:string}
export function reviewFingerprint(manifest:Omit<ReviewManifest,'fingerprint'>|ReviewManifest){const {fingerprint:_,...content}=manifest as ReviewManifest;return sha256(canonicalJson(content))}
/** One review binds all ordered child plans. A child owns a bounded set of
 * source decisions; exact original file custody remains in the reviewed group R2 manifest.
 * Children are planned twice: first for their keys, then for their bodies, written under
 * one authority window, so planning reads do not grow with the number of children. */
export async function retainReview(env:Env,run:Run,source:SourceBundle,prepared:PreparedMapping,duplicates:number){
 const batches:ChildPlan[]=[],contacts:PublicationContact[]=[],people=new Set<string>(),categories:PublicationCategory[]=[...(prepared.retainedCategories??[])],decisions:any[]=[],diagnostics=[...source.diagnostics],counts:any={input:0,unique:0,duplicates:0,mapped:0,unmapped:0,rejected:0,effects:0,byKind:{}}
 let staffRole:ReviewManifest['staffRole']
 // Rejected, retained and already-held records stay out of the kit's journals: a rejection claims
 // no source ID, so a corrected copy of the record can be uploaded and imported later.
 const held=(key:string)=>prepared.rejections.has(key)||prepared.heldBack?.has(key)||prepared.known.has(key)||!!prepared.retained?.has(key)
 const records=source.records.filter(record=>!held(recordKey(record)))
 for(const record of source.records){
  const key=recordKey(record);if(!held(key))continue
  const omissions=(prepared.omissions.get(key)??[]).map(reason=>({reason})),rejection=prepared.rejections.get(key)
  counts.input++;counts.unique++;counts.byKind[record.kind]=(counts.byKind[record.kind]??0)+1
  const carriedWith=prepared.carriedWith?.get(key)
  if(carriedWith&&!rejection){decisions.push({kind:record.kind,sourceId:record.sourceId,location:record.location,omissions:[],targets:[],carriedWith});continue}
  if(!rejection){counts.unmapped++;decisions.push({kind:record.kind,sourceId:record.sourceId,location:record.location,omissions:prepared.heldBack?.has(key)?omissions:[...omissions,{reason:'earlier_import_already_holds_record'}],targets:[]});continue}
  counts.rejected++;if(omissions.length)counts.unmapped++
  decisions.push({kind:record.kind,sourceId:record.sourceId,location:record.location,rejection,omissions:[...omissions,...(prepared.retained?.has(key)?[{reason:'previously_imported_source_retained_native_edit'}]:[])],targets:[]})
  diagnostics.push({severity:'error',code:'REJECTED',message:rejection,kind:record.kind,sourceId:record.sourceId,location:record.location})
 }
 const map=(record:any)=>{const key=recordKey(record);return {effects:prepared.rejections.has(key)?[]:prepared.effects.get(key)??[],...(prepared.rejections.has(key)?{rejection:prepared.rejections.get(key)}:{}),unmapped:(prepared.omissions.get(key)??[]).map(reason=>({reason}))}}
 const context=importContext(env,run),groups:[number,number][]=[],costs:number[]=[],limits=RECORD_LIMITS
 const childPlan=(records:typeof source.records)=>{const plan=buildImportPlan({records,artifacts:source.artifacts,diagnostics:[]},{version:MAPPING_VERSION,map},context),body=canonicalJson(plan),bytes=Buffer.byteLength(body);if(bytes>limits.planBytes)throw new Error('review_plan_size_limit');return {plan,body,bytes}}
 let cursor=0
 do{if(groups.length>=LIMITS.planChildren)throw new Error('review_partition_limit');const start=cursor;let size=0,nativeTotal=0,childWritesArticles=false,childWritesOther=false
  while(cursor<records.length&&cursor-start<limits.planBatch){
   const record=records[cursor],mapping=map(record)
   const nativeStatements=mapping.effects.reduce((n,effect)=>n+nativeStatementCount(effect.targetKind,effect.value as any),0)
   const cost=Buffer.byteLength(canonicalJson(record))*2+Buffer.byteLength(canonicalJson(mapping))+2048
   if(cost>limits.recordReviewBytes)throw new Error('record_review_size_limit')
   const writesArticles=mapping.effects.some(effect=>effect.targetKind==='article')
   const writesOtherNative=mapping.effects.some(effect=>effect.targetKind!=='article')
   // An article dirties the knowledge index inside its transaction. Other
   // native text writes need the updated index, which the queue refreshes
   // between child plans.
   const crossesKnowledgeBoundary=childWritesArticles&&writesOtherNative||childWritesOther&&writesArticles
   if(cursor>start&&(crossesKnowledgeBoundary||size+cost>LIMITS.planContentBytes||nativeTotal+nativeStatements>LIMITS.nativeStatements||nativeStatements>40))break
   costs.push(cost);size+=cost;nativeTotal+=nativeStatements;childWritesArticles||=writesArticles;childWritesOther||=writesOtherNative;cursor++
   if(nativeStatements>40)break
  }
  groups.push([start,cursor])
 }while(cursor<records.length)
 const ranges=reviewRanges(groups,costs)
 for(const [start,end] of ranges){
  const {plan,bytes}=childPlan(records.slice(start,end))
  batches.push({ordinal:batches.length,key:objectKey(run,`plans/${plan.fingerprint}`),fingerprint:plan.fingerprint,total:plan.entries.length,bytes})
  for(const key of Object.keys(counts).filter(key=>key!=='byKind'))counts[key]+=plan.counts[key as keyof typeof plan.counts] as number
  for(const [kind,n] of Object.entries(plan.counts.byKind))counts.byKind[kind]=(counts.byKind[kind]??0)+n
  diagnostics.push(...plan.diagnostics.filter(d=>d.code!=='ORIGINAL_UNAVAILABLE'&&!(d.code==='UNMAPPED'&&d.message===STAFF_EVIDENCE_CARRIED))); decisions.push(...plan.entries.map(e=>({kind:e.source.kind,sourceId:e.source.sourceId,location:e.source.location,rejection:e.rejection,omissions:e.unmapped,targets:e.effects.map(effect=>({kind:effect.targetKind,id:effect.targetId,label:targetLabel(effect.value),history:(effect.value as any).source?.history?{metrics:(effect.value as any).source.history.metrics,audits:(effect.value as any).source.history.audits,events:(effect.value as any).source.history.events.length}:undefined,transcript:effect.targetKind==='conversation'?{comments:(effect.value as any).tables.messages.length,notes:(effect.value as any).tables.move_in_notes.length,status:(effect.value as any).tables.move_in_conversations[0].source_state,fields:((effect.value as any).tables.ticket_field_values??[]).length,tags:((effect.value as any).tables.conversation_tags??[]).length}:undefined,attachments:((effect.value as any).tables.move_in_attachment_bytes??[]).map((a:any)=>({id:a.media_id,filename:(effect.value as any).tables.media.find((m:any)=>m.id===a.media_id)?.filename,sha256:a.sha256,visibility:a.note_id?'private note':'public message'})),status:(effect.value as any).tables.knowledge_articles?.[0]?.status??(effect.value as any).tables.workflow_rules?.[0]?.state??((effect.value as any).tables.sla_policies?.[0]?'inactive':undefined)??((effect.value as any).tables.request_forms?.[0]?'disabled':undefined)??((effect.value as any).tables.workflow_calendars?.[0]?((effect.value as any).tables.workflow_calendars[0].active?'active':'inactive'):undefined)??(effect.value as any).tables.ticket_views?.[0]?.visibility}))})))
  for(const id of peopleGiven(run.project_id,plan.entries.flatMap(entry=>entry.effects)))people.add(id)
  for(const entry of plan.entries)for(const effect of entry.effects){
   if(effect.targetKind==='contact')contacts.push(publicationContact(run.project_id,effect.targetId,effect.value))
   if(effect.targetKind==='category')categories.push(publicationCategory(effect.value))
   if(effect.targetKind==='staff'&&staffRole!=='admin')staffRole=(effect.value as any).tables.memberships[0].role
  }
 }
 // A malformed physical position is an input/rejection, but has no source ID,
 // kit journal entry or fabricated native effect. Keep unique as the number of
 // identified source decisions, including retained native edits. Only child
 // entries advance the resumable apply cursor; retained claims own no new writes.
 const invalid=source.diagnostics.filter(d=>d.kind==='invalid-record')
 counts.input+=invalid.length+duplicates;counts.duplicates+=duplicates;counts.rejected+=invalid.length
 if(invalid.length)counts.byKind['invalid-record']=invalid.length
 decisions.push(...invalid.map(d=>({kind:'invalid-record',location:d.location,rejection:d.code,omissions:[],targets:[]})))
 // Some API list rows are components of a native record. Distinguish these
 // from both standalone target writes and items kept only in source custody.
 if(run.vendor==='zendesk'){
  const byKey=new Map(source.records.map(record=>[recordKey(record),record]))
  for(const decision of decisions){
   const key=recordKey(decision),staff=prepared.carriedWith?.get(key)
   if(staff&&!decision.rejection&&!decision.carriedWith){
    decision.carriedWith=staff
    decision.omissions=[]
    counts.unmapped--
    continue
   }
   if(decision.rejection||!['translation','subscription','satisfaction_rating'].includes(decision.kind))continue
   const record=byKey.get(key)
   if(!record)continue
   const p=record.payload as any,translation=decision.kind==='translation'
   if(decision.kind==='satisfaction_rating'){
    const ticketKey='ticket/'+p.ticket_id
    const ticket=prepared.effects.get(ticketKey)?.[0]
    const rating=(ticket?.value as any)?.source?.history?.satisfaction
    if(ticket&&!held(ticketKey)&&!(prepared.omissions.get(ticketKey)??[]).some(reason=>reason.startsWith('satisfaction_supplement_'))&&rating?.id===record.sourceId&&rating.created_at===p.created_at&&rating.updated_at===p.updated_at){
     decision.carriedWith={kind:ticket.targetKind,id:ticket.targetId}
    }
    continue
   }
   const parentKey=translation?'article/'+p.source_id:'user/'+p.user_id
   const parent=prepared.effects.get(parentKey)?.[0]
   if(!parent||prepared.rejections.has(parentKey))continue
   const tables=(parent.value as any).tables
   const included=translation?String(p.source_type).toLowerCase()==='article'&&tables.knowledge_translations?.some((row:any)=>row.locale===p.locale):tables.contacts?.some((ct:any)=>Object.hasOwn(JSON.parse(ct.metadata_json).help_section_follows??{},decision.sourceId))
   if(included)decision.carriedWith={kind:parent.targetKind,id:parent.targetId}
  }
 }
 const [original,...artifacts]=await custodyVersions(env,run,[{key:run.object_key,sha256:uploadDigest(run),size:run.bytes},...JSON.parse(run.files_json).map((file:any)=>({key:file.key,sha256:file.sha256,size:file.size}))])
 const manifest:ReviewManifest={version:1,projectId:run.project_id,actorId:run.actor_id,vendor:run.vendor,mappingVersion:MAPPING_VERSION,mappingRevision:MAPPING_REVISION,batches,contacts,...(people.size?{people:[...people]}:{}),...(prepared.retained?.size?{retainedSources:[...prepared.retained.values()]}:{}),...(categories.length?{categories}:{}),...(staffRole?{staffRole}:{}),...(reviewNumber(run)>1?{reviewNumber:reviewNumber(run)}:{}),original,artifacts,diagnostics:source.diagnostics,fingerprint:''};manifest.fingerprint=reviewFingerprint(manifest)
 const byDecision=new Map(decisions.map(decision=>[`${decision.kind}/${decision.sourceId}`,decision]))
 const key=objectKey(run,`review/${manifest.fingerprint}`),staff=source.records.filter(r=>r.kind==='user'&&(run.vendor==='helpscout'||run.vendor==='zendesk'&&['agent','admin'].includes((r.payload as any).role))).map(r=>{
  const p=r.payload as any
  const decision=byDecision.get(recordKey(r)),role=p.role??'Unspecified',name=p.name??[p.firstName,p.lastName].filter(Boolean).join(' ')
  const state=p.suspended===true?'Suspended':p.active===false?'Inactive':p.verified===false?'Unverified':p.active===true&&p.suspended===false?'Active':'Unspecified'
  const reason=decision?.rejection??decision?.omissions.find((omission:{reason:string})=>/^(?:(?:zendesk|helpscout)_)?staff_/.test(omission.reason))?.reason
  return {id:r.sourceId,name,role,state,access:decision?.targets.some((target:{kind:string})=>target.kind==='staff')?'carry':'held',...(reason?{reason}:{})}
 }),report=JSON.stringify({diagnostics,decisions,...(staff.length?{staff}:{})}),reportRef={key:objectKey(run,`report/${manifest.fingerprint}`),sha256:sha256(report)}
 await putPrivateAll(env,run,[...batches.map(child=>child.key),key,reportRef.key],index=>{if(index===batches.length)return canonicalJson(manifest);if(index>batches.length)return report;const {plan,body}=childPlan(records.slice(...ranges[index]));if(plan.fingerprint!==batches[index].fingerprint)throw new Error('review_plan_changed');return body},{httpMetadata:{contentType:'application/json'}})
 await updateRun(env,run,{state:'ready',review_fingerprint:manifest.fingerprint,total:batches.reduce((n,batch)=>n+batch.total,0),plan_json:JSON.stringify({fingerprint:manifest.fingerprint,mappingRevision:MAPPING_REVISION,counts,duplicateRecords:duplicates,newestMessageAt:newestMessageAt(run,source),report:reportRef}),cursor:0})
}

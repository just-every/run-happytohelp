import type {ImportPlan,PlanEntry} from '../../import-kit/src/types'
import {nativeId,tagKey} from '../readers/common'
import type {NativeValue} from '../readers/normalise'

const entities = {
 contact:'customers',organization:'companies',staff:'staff',conversation:'conversations',
 collection:'collections',category:'categories',article:'articles','article-draft':'articleDraftVersions'
} as const
type RecordEntity = (entity:string,sourceId:string,reason?:string)=>void

function entryReason(entry:PlanEntry,mismatches:ReadonlySet<string>){
 if(mismatches.has(JSON.stringify([entry.source.kind,entry.source.sourceId])))return 'native_target_missing_or_changed'
 if(!entry.effects.length)return entry.rejection??entry.unmapped[0]?.reason??'no_native_mapping'
}

function countTags(entries:PlanEntry[],mismatches:ReadonlySet<string>,record:RecordEntity){
 const targets=new Map(entries.filter(entry=>entry.source.kind==='tag-name').map(entry=>[entry.source.sourceId,entry]))
 const tags=new Map<string,{name:unknown;rejection?:string}>()
 for(const {source,rejection} of entries){
  const p=source.payload as Record<string,any>
  if(source.kind==='tag')tags.set(source.sourceId,{name:p.name,rejection})
 }
 for(const {source} of entries){
  const p=source.payload as Record<string,any>
  if(source.kind!=='conversation'||!Array.isArray(p.tags))continue
  for(const [i,tag] of p.tags.entries()){
   const id=String(tag?.id??(typeof tag?.tag==='string'?tagKey(tag.tag):source.sourceId+':position-'+(i+1)))
   if(!tags.has(id))tags.set(id,{name:tag?.tag})
  }
 }
 const used=new Set<string>()
 for(const [id,{name,rejection}] of tags){
  const key=typeof name==='string'?tagKey(name):'',target=targets.get(key)
  const reason=rejection??(!target?'tag_name_has_no_native_mapping':entryReason(target,mismatches))
  const native=target?.effects[0]?.value as unknown as NativeValue|undefined
  const distinct=used.has(key)||native&&native.tables.workspace_tags[0].name!==String(name).trim()
  record('tags',id,reason??(distinct?'normalized_tag_name_collision':undefined))
  if(!reason&&!distinct)used.add(key)
 }
}

/** Count the union of embedded and paged history. Full endpoint pages establish
 * the native message and note mappings. An embedded excerpt can supply extra
 * IDs or attachment metadata even when its conversation could not be mapped. */
function countHistory(plan:ImportPlan,mismatches:ReadonlySet<string>,record:RecordEntity){
 const parents=new Map(plan.entries.filter(e=>e.source.kind==='conversation').map(entry=>{
  const effect=entry.effects[0]?.value as unknown as NativeValue|undefined
  return [entry.source.sourceId,{
   reason:entryReason(entry,mismatches),
   messages:new Set(effect?.tables.move_in_message_sources.map(row=>row.source_id)),
   notes:new Set(effect?.tables.move_in_notes.map(row=>row.id))
  }]
 }))
 const seen=new Set<string>(),attachments=new Set<string>()
 const pages=plan.entries.filter(e=>e.source.kind==='thread-page')
 const conversations=plan.entries.filter(e=>e.source.kind==='conversation')
 for(const {source} of [...pages,...conversations]){
  const threads=(source.payload as Record<string,any>)._embedded?.threads
  if(!Array.isArray(threads))continue
  const conversationId=source.kind==='conversation'?source.sourceId:source.sourceId.split(':')[0]
  const parent=parents.get(conversationId)
  for(const [index,thread] of threads.entries()){
   const threadId=String(thread?.id??(source.kind+'-'+source.sourceId+'-position-'+(index+1)))
   const id=conversationId+':'+threadId
   if(!seen.has(id)){
    seen.add(id)
    const privateNote=thread?.type==='note',state=thread?.state
    const event=thread?.type==='lineitem'
    const entity=state!=='published'||event?'otherThreads':privateNote?'privateNotes':'publicThreads'
    const mapped=privateNote?parent?.notes.has(nativeId(plan.destination,'helpscout','message',id)):parent?.messages.has(threadId)
    const reason=!parent?'conversation_missing_from_export':parent.reason
    record(entity,id,reason??(mapped?undefined:state!=='published'?'unpublished_thread:'+String(state):event?'event_kept_in_source_only':'thread_has_no_native_mapping'))
   }
   if(!Array.isArray(thread?._embedded?.attachments))continue
   for(const [position,attachment] of thread._embedded.attachments.entries()){
    const attachmentId=id+':'+String(attachment?.id??'position-'+(position+1))
    if(attachments.has(attachmentId))continue
    attachments.add(attachmentId)
    record('attachments',attachmentId,'attachment_bytes_not_in_export')
   }
  }
 }
}

export function helpScoutReceipt(plan:ImportPlan,mismatches:ReadonlySet<string>){
 const counts:Record<string,{in:number;carried:number;reportedNotCarried:number}>={}
 for(const entity of [...Object.values(entities),'tags','publicThreads','privateNotes','otherThreads','attachments']){
  counts[entity]={in:0,carried:0,reportedNotCarried:0}
 }
 const omissions:{entity:string;sourceId:string;reason:string}[]=[]
 const record:RecordEntity=(entity,sourceId,reason)=>{
  counts[entity].in++
  if(reason){counts[entity].reportedNotCarried++;omissions.push({entity,sourceId,reason})}
  else counts[entity].carried++
 }
 const articles=new Set(plan.entries.filter(entry=>entry.source.kind==='article').map(entry=>entry.source.sourceId))
 for(const entry of plan.entries){
  const {kind,sourceId}=entry.source,entity=entities[kind as keyof typeof entities]
  if(entity)record(entity,sourceId,entryReason(entry,mismatches))
  if(kind==='article-ref'&&!articles.has(sourceId))record('articles',sourceId,entry.rejection??'article_detail_not_in_export')
 }
 countTags(plan.entries,mismatches,record)
 countHistory(plan,mismatches,record)
 return {counts,omissions}
}

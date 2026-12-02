import type {ImportPlan} from '../../import-kit/src/types'
import {nativeId} from '../readers/common'
import type {NativeValue} from '../readers/normalise'

const entities = {
 contact:'customers', organization:'companies', staff:'staff', conversation:'conversations', 'tag-name':'tags',
 collection:'collections', category:'categories', article:'articles', 'article-draft':'articleDraftVersions'
} as const

/** Counts data objects once; HAL and Docs receipt pages have their own plan
 * inventory. Public threads, notes and attachments live inside those pages. */
export function helpScoutReceipt(plan:ImportPlan, mismatches:ReadonlySet<string>){
 const counts:Record<string,{in:number;carried:number;reportedNotCarried:number}> = {}
 for(const entity of [...Object.values(entities),'publicThreads','privateNotes','otherThreads','attachments']){
  counts[entity]={in:0,carried:0,reportedNotCarried:0}
 }
 const omissions:{entity:string;sourceId:string;reason:string}[]=[]
 const record=(entity:string,sourceId:string,reason?:string)=>{
  const count=counts[entity];count.in++
  if(reason){count.reportedNotCarried++;omissions.push({entity,sourceId,reason})}
  else count.carried++
 }
 const articleBodies=new Set(plan.entries.filter(entry=>entry.source.kind==='article').map(entry=>entry.source.sourceId))
 const conversations=new Map<string,{reason?:string;messages:Set<string>;notes:Set<string>}>()
 for(const entry of plan.entries){
  const {kind,sourceId}=entry.source
  const key=JSON.stringify([kind,sourceId])
  const effect=entry.effects[0]?.value as unknown as NativeValue|undefined
  const reason=mismatches.has(key)?'native_target_missing_or_changed':effect?undefined:entry.rejection??entry.unmapped[0]?.reason??'no_native_mapping'
  const entity=entities[kind as keyof typeof entities]
  if(entity)record(entity,sourceId,reason)
  if(kind==='article-ref'&&!articleBodies.has(sourceId))record('articles',sourceId,entry.rejection??'article_detail_not_in_export')
  if(kind==='conversation'){
   conversations.set(sourceId,{reason,messages:new Set(effect?.tables.move_in_message_sources.map(row=>row.source_id)),notes:new Set(effect?.tables.move_in_notes.map(row=>row.id))})
  }
 }
 for(const entry of plan.entries){
  if(entry.source.kind!=='thread-page')continue
  const conversationId=entry.source.sourceId.split(':')[0]
  const parent=conversations.get(conversationId)
  const page=entry.source.payload as {_embedded?:{threads?:Record<string,any>[]}}
  for(const [index,thread] of (page._embedded?.threads??[]).entries()){
   const threadId=String(thread?.id??'position-'+(index+1))
   const id=conversationId+':'+threadId
   const state=thread?.state
   const privateNote=thread?.type==='note'
   const entity=state!=='published'||thread?.type==='lineitem'?'otherThreads':privateNote?'privateNotes':'publicThreads'
   const mapped=privateNote?parent?.notes.has(nativeId(plan.destination,'helpscout','message',id)):parent?.messages.has(threadId)
   const reason=parent?.reason??(!parent?'conversation_missing_from_export':undefined)
   record(entity,id,reason??(mapped?undefined:state!=='published'?'unpublished_thread:'+String(state):thread?.type==='lineitem'?'event_kept_in_source_only':'thread_has_no_native_mapping'))
   if(Array.isArray(thread?._embedded?.attachments))thread._embedded.attachments.forEach((attachment:any,position:number)=>{
    record('attachments',id+':'+String(attachment?.id??'position-'+(position+1)),'attachment_bytes_not_in_export')
   })
  }
 }
 return {counts,omissions}
}

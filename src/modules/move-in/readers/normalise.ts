import {intercomChannel,intercomContactMetadata,intercomPartId,intercomPartReason,intercomParts} from './intercom-mapping'
import {prepareMailbox} from './mailbox-mapping'
import {noRequesterId} from '../../customers/no-requester'
import {importedPriority,importedAssignee} from '../ticket-import'
import {zendeskOffline} from './zendesk-offline'
import {sourceOwnership} from '../source-ownership'
import {mapCompanies} from './companies'
import {zendeskFields,zendeskTicketFields} from './zendesk-fields'
import {zendeskConfiguration,configurationTags} from './zendesk-configuration'
import {zendeskMacroBody,zendeskMacroActions} from './zendesk-macro'
import {importedEmailThreadKeys} from '../email-threading'
import type { SourceBundle, SourceRecord } from '../../import-kit/src/types'
import type { MappingInput, PreparedMapping, Vendor } from '../types'
import { recordKey,LIMITS } from '../types'
import { completeNativeValue,nativeStatementCount } from '../targets'
import {prepareHelpScout,helpScoutTags} from './helpscout-mapping'
import {prepareFreshdesk,freshdeskTags} from './freshdesk-mapping'
import {closedAt} from './closed-state'
import {auditShape,shapeReason,systemAuthor} from './shapes'
import {STAFF_REQUESTER,staffRequesters,staffRequesterContact,staffRole} from './staff-requesters'
import {htmlToMarkdown} from '../../knowledge/importers'
import { nativeId, object, sourceId, sourceRecord, tagKey, text, time } from './common'
export interface NativeValue { tables:Record<string,Record<string,any>[]>; source:Record<string,any> }
const email=(value:unknown)=>typeof value==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)?value:null
const array=(value:unknown):any[]=>Array.isArray(value)?value:[]
const tags=(record:SourceRecord):string[]=>record.namespace==='helpscout'?helpScoutTags(record):record.namespace==='freshdesk'||record.namespace==='mailbox'?freshdeskTags(record):record.namespace==='zendesk'?array((record.payload as any)?.tags).filter(v=>typeof v==='string'&&v.trim()):array((record.payload as any)?.tags?.tags ?? (record.payload as any)?.tags?.data).filter(v=>object(v)&&typeof v.name==='string'&&v.name.trim()).map(v=>v.name)
/** Records the mapping derives from the export: tag names, and for Zendesk each staff requester's inert contact. */
export function withDerivedRecords(source:SourceBundle,vendor:Vendor):SourceBundle {
 const seen=new Set<string>(),added:SourceRecord[]=[]
 for(const record of source.records.filter(r=>['ticket','conversation'].includes(r.kind)||vendor==='helpscout'&&r.kind==='tag'||vendor==='zendesk'&&['macro','trigger','automation'].includes(r.kind)))for(const name of vendor==='zendesk'&&['macro','trigger','automation'].includes(record.kind)?configurationTags(record):tags(record)){if(name.trim().length>80){source.diagnostics.push({severity:'error',code:'tag_name_limit',message:'Tag names longer than 80 characters are not imported',location:record.location});continue}const key=tagKey(name);if(seen.has(key))continue;if(source.records.length+added.length>=LIMITS.records)throw new Error('export_record_limit');seen.add(key);added.push(sourceRecord(vendor,'tag-name',key,{name:name.trim()},record.location.artifact,record.artifactHash,record.location.row??1,`${record.location.pointer??''}/tags`))}
 if(vendor==='zendesk')added.push(...staffRequesters(source.records,source.records.length+added.length))
 return {...source,records:[...added,...source.records].sort((a,b)=>rank(a.kind)-rank(b.kind))}
}
const rank=(kind:string)=>kind==='tag-name'?0:['company','organization'].includes(kind)?0.5:['group','schedule','ticket_field'].includes(kind)?1:kind==='user'||kind==='contact'||kind==='agent'||kind===STAFF_REQUESTER?1:kind==='collection'?2:kind==='category'?3:4
export async function prepareMapping(input:MappingInput):Promise<PreparedMapping> {
 const result=await (input.vendor==='mailbox'?prepareMailbox(input):input.vendor==='helpscout'?prepareHelpScout(input):input.vendor==='freshdesk'?prepareFreshdesk(input):prepareStandard(input))
 mapCompanies(input,result);return result
}
async function prepareStandard(input:MappingInput):Promise<PreparedMapping> {
 const {projectId,actorId,vendor,source,tagIds}=input,result:PreparedMapping={known:new Set(),effects:new Map(),rejections:new Map(),omissions:new Map()}
 const records=new Map(source.records.map(r=>[recordKey(r),r])),id=(kind:string,source:string)=>nativeId(projectId,vendor,kind,source)
 const author=(value:any)=>{if(vendor==='zendesk'){if(systemAuthor(value))return {id:String(value),name:null,role:'system'};const sid=sourceId(value,vendor),user=records.get(`user/${sid}`)?.payload as any;if(!user||!['end-user','agent','admin'].includes(user.role))throw new Error('comment_author_role_missing');return {id:sid,name:typeof user.name==='string'?user.name:null,role:user.role==='end-user'?'contact':'operator'}}
  if(!object(value))throw new Error('author_missing');const sid=sourceId(value.id,vendor),kind=value.type
  const role=['contact','user','lead'].includes(kind)?'contact':['admin','teammate','team'].includes(kind)?'operator':['bot','campaign','system'].includes(kind)?'system':null
  if(!role)throw new Error('author_role_unsupported');return {id:sid,name:typeof value.name==='string'?value.name:null,role}}
 for(const record of source.records){const key=recordKey(record),p=record.payload as any,issues=auditShape(vendor,record.kind,p).issues.filter(issue=>issue.reason!=='record_kind_not_understood'),omissions:string[]=issues.map(shapeReason)
  for(const issue of issues)source.diagnostics.push({severity:'warning',code:issue.code,message:shapeReason(issue),kind:record.kind,sourceId:record.sourceId,location:{...record.location,pointer:`${record.location.pointer??''}${vendor==='zendesk'?((record as SourceRecord&{payloadPrefix?:string}).payloadPrefix??`/${record.kind}`):''}${issue.path}`}})
  try{if(tags(record).some(name=>name.trim().length>80))throw new Error('tag_name_limit');let kind:string,tables:NativeValue['tables']={},target:string
   const configuration=vendor==='zendesk'?zendeskFields(record,projectId,records,omissions)??zendeskConfiguration(record,projectId,actorId,records,tagIds,omissions):null
   if(configuration){kind=configuration.kind;target=configuration.target;Object.assign(tables,configuration.tables)}
   else if(record.kind==='tag-name'){kind='tag';target=tagIds.get(record.sourceId)??id('tag',record.sourceId);if(tagIds.has(record.sourceId)){result.omissions.set(key,['existing_workspace_tag_reused']);result.effects.set(key,[]);continue}tables.workspace_tags=[{id:target,project_id:projectId,name:p.name,normalized_name:record.sourceId}]}
   else if(vendor==='zendesk'&&record.kind==='user'||vendor==='intercom'&&record.kind==='contact'){
    if(vendor==='zendesk'){text(p.name,'contact_name_required',500);time(p.created_at,'iso')}
    if(vendor==='intercom'&&p.name!=null&&typeof p.name!=='string')throw new Error('contact_name_invalid')
    if(vendor==='zendesk'&&p.role!=='end-user'){if(!['agent','admin'].includes(p.role))throw new Error('user_role_unsupported');result.effects.set(key,[]);result.omissions.set(key,[...omissions,'historical_staff_retained_as_authors_no_access_created']);continue}
    const address=email(p.email)
    if(vendor==='intercom'&&p.email!=null&&!address)throw new Error('contact_email_missing_or_invalid')
    if(!address)omissions.push(typeof p.email==='string'&&p.email.trim()?'contact_email_invalid_imported_without_email':'contact_imported_without_email')
    const metadata=vendor==='intercom'?intercomContactMetadata(p,omissions):typeof p.phone==='string'&&p.phone.trim()&&p.phone.length<=320?{phone:p.phone}:{}
    const created=time(p.created_at,vendor==='zendesk'?'iso':'unix')
    kind='contact';target=id(kind,record.sourceId);tables.contacts=[{id:target,project_id:projectId,name:vendor==='zendesk'?text(p.name,'contact_name_required',500):typeof p.name==='string'?p.name:address,email:address,external_id:`import:${vendor}:${record.sourceId}`,created_at:created,is_verified:0,metadata_json:JSON.stringify({imported_tags:[...new Set(tags(record))],...metadata})}]
    if('portal_notification_emails' in metadata && metadata.portal_notification_emails===0){
     // The portal and both delivery paths must agree on the imported suppression.
     tables.portal_preferences=[{project_id:projectId,contact_id:target,locale:'en',update_emails:0,updated_at:created}]
     tables.csat_optouts=[{project_id:projectId,contact_id:target,created_at:created}]
    }
    tables.context_subjects=[{project_id:projectId,subject_id:target,consent:0,revision:0,help_types:'[]',bot_enabled:0}]
    if(p.custom_attributes||p.user_fields)omissions.push('custom_fields_retained_in_original_only')
    if(p.external_id!=null)omissions.push('external_identity_retained_in_original_only')
   }else if(vendor==='zendesk'&&record.kind===STAFF_REQUESTER){
    kind='contact';target=id(kind,record.sourceId);Object.assign(tables,staffRequesterContact(projectId,record,target))
    omissions.push('staff_requester_imported_as_inert_contact')
   }else if(vendor==='zendesk'&&record.kind==='ticket'||vendor==='intercom'&&record.kind==='conversation'){
    kind='conversation';target=id(kind,record.sourceId)
    const created=time(p.created_at,vendor==='zendesk'?'iso':'unix'),updated=time(p.updated_at,vendor==='zendesk'?'iso':'unix')
    const missingRequester=vendor==='zendesk'&&p.requester_id==null
    const contactSource=vendor==='zendesk'?(missingRequester?null:sourceId(p.requester_id,vendor)):(()=>{if(p.contacts?.type!=='contact.list'||!Array.isArray(p.contacts.contacts)||p.contacts.contacts.length!==1)throw new Error('exactly_one_conversation_contact_required');return sourceId(p.contacts.contacts[0]?.id,vendor)})()
    const contact=records.get(`${vendor==='zendesk'?'user':'contact'}/${contactSource}`)
    // A Zendesk staff requester comes across as an inert contact of their own.
    const requesterRole=(contact?.payload as any)?.role
    if(!missingRequester&&(!contact||(vendor==='zendesk'?requesterRole!=='end-user'&&!staffRole(requesterRole):(contact.payload as any)?.email!=null&&!email((contact.payload as any).email))))throw new Error('conversation_contact_unavailable')
    if(missingRequester)omissions.push('requester_absent_system_contact')
    if(vendor==='zendesk'&&staffRole(requesterRole))omissions.push('staff_requester_imported_as_inert_contact')
    const state=vendor==='zendesk'?p.status:p.state;if(!(vendor==='zendesk'?['new','open','pending','hold','solved','closed']:['open','closed','snoozed']).includes(state))throw new Error('conversation_state_unsupported')
    const channel=vendor==='intercom'?intercomChannel(p,omissions):p.via?.channel??'unknown'
    const rows:Record<string,any>[]=[],notes:Record<string,any>[]=[],sources:Record<string,any>[]=[],seen=new Set<string>()
    const add=async(part:any,sid:string,content:unknown,visible:boolean,when:number,person:any,original:unknown,provenance:string)=>{
     if(seen.has(sid))throw new Error('duplicate_message_id');seen.add(sid);const rawBody=text(content,'message_body_missing'),body=vendor==='intercom'&&/<[a-z][^>]*>/i.test(rawBody)?await htmlToMarkdown(rawBody):rawBody,messageId=id('message',`${record.sourceId}:${sid}`)
     if(!visible){notes.push({id:messageId,project_id:projectId,conversation_id:target,author_json:JSON.stringify(person),content:body,created_at:when,source_time:JSON.stringify(original)});return}
     rows.push({id:messageId,project_id:projectId,conversation_id:target,local_id:`import:${sid}`,actor_id:person.role==='contact'?id('contact',person.id):`import:${vendor}:${person.id}`,actor_role:person.role,content:body,revision:rows.length+1,created_at:when,intent_hash:null,bucket_id:null,erased_at:null,citations_json:'[]'})
     sources.push({message_id:messageId,project_id:projectId,author_json:JSON.stringify(person),source_id:sid,source_time:original===null?null:JSON.stringify(original),time_provenance:provenance})
    }
    if(vendor==='zendesk'){
     if(p.via?.channel!=null&&typeof p.via.channel!=='string')throw new Error('conversation_source_channel_invalid')
     if(!Array.isArray(p.comments)||!p.comments.length)throw new Error('ticket_comments_required')
     for(const part of p.comments){if(!object(part)||typeof part.public!=='boolean')throw new Error('comment_visibility_required');await add(part,sourceId(part.id,vendor),part.plain_body??part.body,part.public,time(part.created_at,'iso'),author(part.author_id),part.created_at,'source')}

    }else{
     if(!object(p.source))throw new Error('conversation_source_required')
     if(p.conversation_parts?.type!=='conversation_part.list'||!Array.isArray(p.conversation_parts.conversation_parts))throw new Error('conversation_parts_required')
     if(Object.hasOwn(p.conversation_parts,'total_count')&&(!Number.isSafeInteger(p.conversation_parts.total_count)||p.conversation_parts.total_count<0||p.conversation_parts.total_count!==p.conversation_parts.conversation_parts.length))throw new Error('conversation_parts_count_invalid_or_incomplete')
     if(p.conversation_parts.conversation_parts.some((part:unknown)=>!object(part)))throw new Error('conversation_part_invalid')
     for(const {part,initial,pointer} of intercomParts(p)){
      const reason=intercomPartReason(part,initial)
      if(reason){omissions.push(`${reason}:${pointer}`);continue}
      await add(part,intercomPartId(part,initial),part.body,initial||part.part_type==='comment',initial?created:time(part.created_at,'unix'),author(part.author),initial?null:part.created_at,initial?'conversation-created-context':'source')
      if(initial)omissions.push('initial_message_time_unavailable_conversation_created_context_shown')
     }
     if(p.snoozed_until!=null)omissions.push('intercom_snooze_wake_not_scheduled')
     if(array(p.source.attachments).length||p.conversation_parts.conversation_parts.some((v:any)=>array(v.attachments).length))omissions.push('attachments_metadata_retained_bytes_not_imported')
    }
    rows.sort((a,b)=>a.created_at-b.created_at||a.local_id.localeCompare(b.local_id));rows.forEach((row,index)=>{row.revision=index+1})
    const resolved=['closed','solved'].includes(state)?closedAt(vendor==='intercom'?[p.statistics?.last_close_at]:[],p.updated_at,omissions,vendor==='zendesk'?'iso':'unix'):null
    tables.conversations=[{id:target,project_id:projectId,contact_id:missingRequester?noRequesterId(projectId):id('contact',contactSource!),...(missingRequester?{submitter_id:'system',submitter_type:'system'}:{}),revision:rows.length,last_message_id:rows.at(-1)?.id??null,assigned_to:vendor==='zendesk'?importedAssignee(p.assignee_id,input.agentIds,omissions,p._assignee_refusal):null,...(vendor==='zendesk'?{priority:importedPriority(p.priority,omissions)}:{}),resolved_at:resolved,created_at:created,updated_at:updated}]
    tables.move_in_conversations=[{conversation_id:target,project_id:projectId,vendor,source_id:record.sourceId,subject:typeof p.subject==='string'?p.subject:typeof p.title==='string'?p.title:typeof p.source?.subject==='string'?p.source.subject:'',source_state:state,source_channel:channel}]
    tables.messages=rows;tables.move_in_message_sources=sources;tables.move_in_notes=notes
    tables.conversation_tags=[...new Set(tags(record).map(tagKey))].map(name=>({project_id:projectId,conversation_id:target,tag_id:tagIds.get(name)??id('tag',name)}))
    if(vendor==='zendesk'){tables.ticket_field_values=zendeskTicketFields(record,projectId,target,records,omissions);if(p.custom_status_id!=null)omissions.push('zendesk_custom_status_not_mapped:'+p.custom_status_id)}
    if(vendor!=='zendesk'&&(p.assignee_id||p.admin_assignee_id||p.team_assignee_id))omissions.push('historical_assignment_not_activated')
   }else if(vendor==='zendesk'&&record.kind==='ticket_comment'){
    // One reply on a conversation an earlier import holds. Its native message (or
    // private note) has the ID the ticket's own comments use, so a comment is
    // never imported twice; the conversation itself is left as imported.
    const ticket=sourceId(p.ticket_id,vendor),conversation=id('conversation',ticket),person=author(p.author_id)
    if(typeof p.public!=='boolean')throw new Error('comment_visibility_required')
    const body=text(p.plain_body??p.body,'message_body_missing'),when=time(p.created_at,'iso')
    kind='reply';target=id('message',`${ticket}:${record.sourceId}`)
    if(p.public){
     tables.messages=[{id:target,project_id:projectId,conversation_id:conversation,local_id:`import:${record.sourceId}`,actor_id:person.role==='contact'?id('contact',person.id):`import:${vendor}:${person.id}`,actor_role:person.role,content:body,created_at:when,intent_hash:null,bucket_id:null,erased_at:null,citations_json:'[]'}]
     tables.move_in_message_sources=[{message_id:target,project_id:projectId,author_json:JSON.stringify(person),source_id:record.sourceId,source_time:JSON.stringify(p.created_at),time_provenance:'source'}]
    }else tables.move_in_notes=[{id:target,project_id:projectId,conversation_id:conversation,author_json:JSON.stringify(person),content:body,created_at:when,source_time:JSON.stringify(p.created_at)}]
    if(array(p.attachments).length)omissions.push('attachments_metadata_retained_bytes_not_imported')
   }else if(record.kind==='macro'){
    kind='macro';target=id(kind,record.sourceId);let body:string,title:string,created:number,updated:number
    if(vendor==='zendesk'){
     if(p.restriction!=null)throw new Error('restricted_macro_not_imported')
     if(!Array.isArray(p.actions))throw new Error('macro_actions_required')
     const replies=p.actions.filter((a:any)=>['comment_value','comment_value_html'].includes(a.field));if(replies.length!==1)throw new Error('one_macro_reply_required')
     // A private macro becomes an explicit native note, never a public reply.
     body=text(replies[0].value,'macro_body_required');title=text(p.title,'macro_title_required');created=time(p.created_at,'iso');updated=time(p.updated_at,'iso');
    }else{
     if(p.visible_to!=='everyone')throw new Error('restricted_macro_not_imported')
     if(!Array.isArray(p.available_on)||!p.available_on.includes('inbox'))throw new Error('macro_channel_unsupported')
     body=text(p.body??p.body_text,'macro_body_required');title=text(p.name,'macro_title_required');created=time(p.created_at,'iso');updated=time(p.updated_at,'iso')
    }
    // Inspect every supported original representation before markup conversion
    // can discard dynamic attributes or the plain-text fallback expression.
    const representations=vendor==='intercom'?[p.body,p.body_text]:p.actions.filter((a:any)=>['comment_value','comment_value_html'].includes(a.field)).map((a:any)=>a.value)
    if(vendor!=='zendesk'&&representations.some((value:unknown)=>typeof value==='string'&&/\{\{|\{%|<\s*attribute\b/i.test(value)))throw new Error('macro_placeholders_not_supported')
    if(vendor==='zendesk'){body=zendeskMacroBody(body,omissions);if(/<[^>]*\{\{/.test(body))throw new Error('macro_attribute_placeholders_not_supported')}
    if(/<[a-z][^>]*>/i.test(body))body=await htmlToMarkdown(body)
    if(vendor!=='zendesk'&&/\{\{|\{%/.test(body))throw new Error('macro_placeholders_not_supported')
    tables.macros=[{id:target,project_id:projectId,title,content:body,created_by:actorId,created_at:created,updated_at:updated}]
    if(vendor==='zendesk')tables.macro_versions=[{macro_id:target,project_id:projectId,version:1,title,content:body,actions_json:JSON.stringify(zendeskMacroActions(p.actions,new Map([...array(source.records).filter(r=>r.kind==='tag-name').map(r=>[r.sourceId,id('tag',r.sourceId)] as [string,string]),...tagIds]),omissions)),scope_json:JSON.stringify({visibility:'shared',roles:[],groups:[],brands:[]}),created_by:actorId,created_at:updated}]
   }else if(vendor==='intercom'&&record.kind==='admin'){
    result.effects.set(key,[]);result.omissions.set(key,[...omissions,'intercom_teammate_export_does_not_establish_native_access']);continue
   }else if(record.kind==='article'){
    kind='article';target=id(kind,record.sourceId);let status:string
    if(vendor==='zendesk'){
     if(typeof p.draft!=='boolean')throw new Error('article_publication_required')
     if(!Object.hasOwn(p,'user_segment_id')&&!Object.hasOwn(p,'user_segment_ids'))throw new Error('article_audience_unknown')
     if(Object.hasOwn(p,'user_segment_ids')&&!Array.isArray(p.user_segment_ids))throw new Error('article_audience_unknown')
     if(p.user_segment_id!=null)sourceId(p.user_segment_id,'zendesk')
     if(Array.isArray(p.user_segment_ids))for(const segment of p.user_segment_ids)sourceId(segment,'zendesk')
     if(p.user_segment_id!=null||array(p.user_segment_ids).length){
      // Validate the article before withholding it; malformed content stays a rejection.
      time(p.created_at,'iso');time(p.updated_at,'iso');text(p.title,'article_title_required');text(p.body,'article_body_required')
      ;(result.heldBack??=new Map()).set(key,'restricted_article_held_back');result.effects.set(key,[]);result.omissions.set(key,[...omissions,'restricted_article_held_back']);continue
     }status=p.draft?'draft':'published'
    }else{
     if(!['draft','published'].includes(p.state))throw new Error('article_publication_required')
     if(p.audience!=null||p.audience_rules!=null)throw new Error('restricted_article_not_imported')
     status=p.state
     if(status==='published'&&(p.help_center_audience!=='everyone'||Array.isArray(p.parent_ids)&&p.parent_ids.length===0)){
      status='draft'
      omissions.push(p.help_center_audience!=='everyone'?'intercom_article_public_audience_unconfirmed_kept_as_draft':'intercom_article_without_collection_kept_as_draft')
     }
    }
    time(p.created_at,vendor==='zendesk'?'iso':'unix');const updated=time(p.updated_at,vendor==='zendesk'?'iso':'unix')
    tables.knowledge_articles=[{id:target,project_id:projectId,category_id:null,slug:`import-${vendor}-${record.sourceId.replace(/[^a-zA-Z0-9-]/g,'-')}-${target.slice(-8)}`,title:text(p.title,'article_title_required'),content:vendor==='intercom'&&typeof p.body_markdown==='string'?text(p.body_markdown,'article_body_required'):await htmlToMarkdown(text(p.body,'article_body_required')),summary:vendor==='intercom'&&typeof p.description==='string'?p.description:'',status,updated_at:updated,position:0,source_revision:1,source_incarnation:crypto.randomUUID()}]
    if(p.translated_content||p.section_id||p.parent_id||p.parent_ids?.length||p.tags||p.scheduled_publish_at||p.scheduled_unpublish_at||p.ai_agent_availability)omissions.push('article_structure_or_translations_retained_in_original_only')
   }else{result.effects.set(key,[]);result.omissions.set(key,[`unsupported_record_kind:${record.kind}`]);continue}
   if(kind==='conversation')tables.email_threading_keys=importedEmailThreadKeys(projectId,target,vendor,record,tables.conversations[0].created_at)
   const history=vendor==='zendesk'&&kind==='conversation'?zendeskOffline(p,projectId,target,tables,omissions):undefined
   const value:NativeValue={tables,source:{vendor,kind:record.kind,id:record.sourceId,...(vendor==='zendesk'&&kind==='conversation'?{ticket_fields:1}:{}),...(kind==='reply'?{conversation:tables.messages?.[0]?.conversation_id??tables.move_in_notes[0].conversation_id}:{}),...(vendor==='zendesk'&&Array.isArray(p._offline_provenance)?{packedProvenance:p._offline_provenance}:{}),...(history?{history}:{}),...(kind==='conversation'?{ownership:sourceOwnership(vendor,p)}:{}),created_at:p.created_at??null,updated_at:p.updated_at??null}}
   if(nativeStatementCount(kind,value)>LIMITS.nativeStatements)throw new Error('native_record_statement_limit');result.effects.set(key,[{targetKind:kind,targetId:target,value:completeNativeValue(kind,value) as any}]);if(omissions.length)result.omissions.set(key,omissions)
  }catch(error){result.rejections.set(key,error instanceof Error?error.message:'record_mapping_failed');result.effects.set(key,[]);if(omissions.length)result.omissions.set(key,omissions)}
 }
 return result
}

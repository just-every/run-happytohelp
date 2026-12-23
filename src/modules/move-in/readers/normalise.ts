import {ticketRatings} from './zendesk-ratings'
import {articleTranslations} from './zendesk-translations'
import {zendeskHelp} from './zendesk-help'
import {emailKey} from '../contact-keys'
import {zendeskContactProfile,zendeskStaff,zendeskStaffEvidence} from './zendesk-people'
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
import type { MappingInput, MoveInSourceRecord, PreparedMapping, Vendor } from '../types'
import { recordKey,LIMITS } from '../types'
import { completeNativeValue,nativeStatementCount } from '../targets'
import {prepareHelpScout,helpScoutTags} from './helpscout-mapping'
import {prepareFreshdesk,freshdeskTags} from './freshdesk-mapping'
import {closedAt} from './closed-state'
import {auditShape,shapeReason,systemAuthor} from './shapes'
import {TICKET_STATUS} from '../ticket-status'
import {statusTarget} from '../status-order'
import {sourceCategory} from '../ticket-state'
import {leftBehind,replyTables,spoken,withoutWords,wordless} from './reply'
import {STAFF_REQUESTER,staffRequesters,staffRequesterContact,staffRole} from './staff-requesters'
import {htmlToMarkdown} from '../../knowledge/importers'
import { nativeId, object, sourceId, sourceRecord, tagKey, text, time } from './common'
export interface NativeValue { tables:Record<string,Record<string,any>[]>; source:Record<string,any> }
const email=(value:unknown)=>typeof value==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)?value:null
/** A ticket's own statuses, and two only an import gives one: gone from Zendesk, or no longer readable there. */
const STATUSES=['new','open','pending','hold','solved','closed','deleted','unavailable']
const array=(value:unknown):any[]=>Array.isArray(value)?value:[]
const tags=(record:SourceRecord):string[]=>record.namespace==='helpscout'?helpScoutTags(record):record.namespace==='freshdesk'||record.namespace==='mailbox'?freshdeskTags(record):record.namespace==='zendesk'?array((record.payload as any)?.tags).filter(v=>typeof v==='string'&&v.trim()):array((record.payload as any)?.tags?.tags ?? (record.payload as any)?.tags?.data).filter(v=>object(v)&&typeof v.name==='string'&&v.name.trim()).map(v=>v.name)
/** Records the mapping derives from the export: tag names, and for Zendesk each staff requester's inert contact. */
export function withDerivedRecords(source:SourceBundle,vendor:Vendor,conflicts:ReadonlySet<string>,unavailableGroupTickets:ReadonlySet<string>):SourceBundle {
 const seen=new Set<string>(),added:SourceRecord[]=[]
 const eligible=vendor==='zendesk'?source.records.filter(r=>!conflicts.has(recordKey(r))&&!unavailableGroupTickets.has(recordKey(r))):source.records
 for(const record of eligible.filter(r=>['ticket','conversation'].includes(r.kind)||vendor==='helpscout'&&r.kind==='tag'||vendor==='zendesk'&&['macro','trigger','automation'].includes(r.kind)))for(const name of vendor==='zendesk'&&['macro','trigger','automation'].includes(record.kind)?configurationTags(record):tags(record)){if(name.trim().length>80){source.diagnostics.push({severity:'error',code:'tag_name_limit',message:'Tag names longer than 80 characters are not imported',location:record.location});continue}const key=tagKey(name);if(seen.has(key))continue;if(source.records.length+added.length>=LIMITS.records)throw new Error('export_record_limit');seen.add(key);added.push(sourceRecord(vendor,'tag-name',key,{name:name.trim()},record.location.artifact,record.artifactHash,record.location.row??1,`${record.location.pointer??''}/tags`))}
 if(vendor==='zendesk')added.push(...staffRequesters(eligible,source.records.length+added.length))
 const sorted=[...added,...source.records].sort((a,b)=>rank(a.kind)-rank(b.kind))
 if(vendor==='zendesk'){
  const sections=sorted.filter(r=>r.kind==='section'),help=zendeskHelp(sorted,'')
  const depths=new Map(sections.map(r=>{try{return [r,help.path('section',r.payload as any).length] as const}catch{return [r,0] as const}}))
  const ordered=sections.sort((a,b)=>depths.get(a)!-depths.get(b)!)
  return {...source,records:[...sorted.filter(r=>rank(r.kind)<4),...ordered,...sorted.filter(r=>rank(r.kind)>=4&&r.kind!=='section')]}
 }
 return {...source,records:sorted}
}
const rank=(kind:string)=>kind==='tag-name'?0:['company','organization'].includes(kind)?0.5:['group','mailbox'].includes(kind)?0.75:['schedule','ticket_field'].includes(kind)?1:kind==='user'||kind==='contact'||kind==='agent'||kind===STAFF_REQUESTER?1:kind==='collection'?2:kind==='category'?3:kind===TICKET_STATUS?5:4
/** What an Intercom message says. Files stay in Intercom: a message that had one names it. */
const intercomWords=async(part:any)=>{
 const file=leftBehind('Intercom',part.attachments)
 if(wordless(part.body)&&(file||part.body!==undefined))return withoutWords(part.attachments,file)
 const raw=text(part.body,'message_body_missing'),words=/<[a-z][^>]*>/i.test(raw)?await htmlToMarkdown(raw):raw
 return !words.trim()?withoutWords(part.attachments,file):file?`${words}\n\n${file}`:words
}
/** What a Zendesk comment says. One without any text field, or whose markup shows words the text lacks, is not whole. */
const zendeskWords=(comment:any)=>{
 const said=[comment.plain_body,comment.body].find(value=>!wordless(value))
 if(said!==undefined||comment.plain_body===undefined&&comment.body===undefined||!wordless(String(comment.html_body??'').replace(/<[^>]*>|&nbsp;/gi,'')))return text(said,'message_body_missing')
 return withoutWords(comment.attachments)
}
export async function prepareMapping(input:MappingInput):Promise<PreparedMapping> {
 const result=await (input.vendor==='mailbox'?prepareMailbox(input):input.vendor==='helpscout'?prepareHelpScout(input):input.vendor==='freshdesk'?prepareFreshdesk(input):prepareStandard(input))
 mapCompanies(input,result);return result
}
async function prepareStandard(input:MappingInput):Promise<PreparedMapping> {
 const {projectId,actorId,vendor,source,tagIds}=input,result:PreparedMapping={known:new Set(),effects:new Map(),rejections:new Map(),omissions:new Map()}
 const records=new Map(source.records.map(r=>[recordKey(r),r])),id=(kind:string,source:string)=>nativeId(projectId,vendor,kind,source)
 const contactOf=(source:string)=>input.contacts?.get(source)??id('contact',source),conversationOf=(ticket:string)=>input.conversations?.get(ticket)??id('conversation',ticket)
 const staffEvidence=vendor==='zendesk'?zendeskStaffEvidence(records):undefined
 const help=vendor==='zendesk'?zendeskHelp(source.records,projectId):null
 const ratingFor=vendor==='zendesk'?ticketRatings(source.records,input.conflicts):null
 const translations=new Map<string,SourceRecord[]>()
 for(const row of source.records.filter(r=>r.kind==='translation'&&vendor==='zendesk')){
  const p=row.payload as any
  if(input.conflicts?.has(recordKey(row))||String(p.source_type).toLowerCase()!=='article')continue
  const key=String(p.source_id),list=translations.get(key)??[]
  list.push(row);translations.set(key,list)
 }
 const author=(value:any)=>{if(vendor==='zendesk'){if(systemAuthor(value))return {id:String(value),name:null,role:'system'};const sid=sourceId(value,vendor),user=records.get(`user/${sid}`)?.payload as any;if(!user||!['end-user','agent','admin'].includes(user.role))throw new Error('comment_author_role_missing');return {id:sid,name:typeof user.name==='string'?user.name:null,role:user.role==='end-user'?'contact':'operator'}}
  if(!object(value))throw new Error('author_missing');const sid=sourceId(value.id,vendor),kind=value.type
  const role=['contact','user','lead'].includes(kind)?'contact':['admin','teammate','team'].includes(kind)?'operator':['bot','campaign','system'].includes(kind)?'system':null
  if(!role)throw new Error('author_role_unsupported');return {id:sid,name:typeof value.name==='string'?value.name:null,role}}
 for(const record of source.records){const key=recordKey(record),p=record.payload as any,issues=auditShape(vendor,record.kind,p).issues.filter(issue=>issue.reason!=='record_kind_not_understood'),omissions:string[]=issues.map(shapeReason)
  for(const issue of issues)source.diagnostics.push({severity:'warning',code:issue.code,message:shapeReason(issue),kind:record.kind,sourceId:record.sourceId,location:{...record.location,pointer:`${record.location.pointer??''}${vendor==='zendesk'?((record as SourceRecord&{payloadPrefix?:string}).payloadPrefix??`/${record.kind}`):''}${issue.path}`}})
  try{if(tags(record).some(name=>name.trim().length>80))throw new Error('tag_name_limit');let kind:string,tables:NativeValue['tables']={},target:string,staffEvidenceKeys:string[]|undefined
   const configuration=vendor==='zendesk'?zendeskFields(record,projectId,records,omissions)??zendeskConfiguration(record,projectId,actorId,records,tagIds,omissions):null
   if(vendor==='zendesk'&&record.kind==='ticket-export-error'){
    result.effects.set(key,[])
    result.omissions.set(key,[...omissions,'zendesk_comments_omitted_over_export_limit'])
    continue
   }else if(help&&['category','section'].includes(record.kind)){
    if(record.kind==='section'&&!records.has('category/'+p.category_id)){
     result.effects.set(key,[]);result.omissions.set(key,[...omissions,'category_unavailable']);continue
    }
    const container=help.container(record);kind=container.kind;target=container.target;Object.assign(tables,container.tables)
   }else if(configuration){kind=configuration.kind;target=configuration.target;Object.assign(tables,configuration.tables)}
   else if(record.kind==='tag-name'){kind='tag';target=tagIds.get(record.sourceId)??id('tag',record.sourceId);if(tagIds.has(record.sourceId)){result.omissions.set(key,['existing_workspace_tag_reused']);result.effects.set(key,[]);continue}tables.workspace_tags=[{id:target,project_id:projectId,name:p.name,normalized_name:record.sourceId}]}
   else if(vendor==='zendesk'&&record.kind==='user'&&p.role!=='end-user'){
    if(!staffRole(p.role))throw new Error('user_role_unsupported')
    const member=zendeskStaff(record,projectId,records,input.conflicts,staffEvidence)
    if('held' in member){result.effects.set(key,[]);result.omissions.set(key,[...omissions,member.held]);continue}
    kind='staff';target=member.target;tables=member.tables;staffEvidenceKeys=member.evidenceKeys
   }else if(vendor==='zendesk'&&record.kind==='user'||vendor==='intercom'&&record.kind==='contact'){
    if(vendor==='zendesk'){text(p.name,'contact_name_required',500);time(p.created_at,'iso')}
    if(vendor==='intercom'&&p.name!=null&&typeof p.name!=='string')throw new Error('contact_name_invalid')
    // A customer with no usable email (a chat visitor, say) is a contact with no email, matched
    // by external id; it can never be mailed. The source value stays in custody.
    const address=email(p.email);if(!address&&vendor!=='zendesk'&&p.email!=null&&p.email!=='')throw new Error('contact_email_missing_or_invalid')
    if(!address)omissions.push(typeof p.email==='string'&&p.email.trim()?'contact_email_invalid_imported_without_email':'contact_imported_without_email')
    kind='contact';target=id(kind,record.sourceId);tables.contacts=[{id:target,project_id:projectId,name:vendor==='zendesk'?text(p.name,'contact_name_required',500):typeof p.name==='string'?p.name:address,email:address,external_id:`import:${vendor}:${record.sourceId}`,created_at:time(p.created_at,vendor==='zendesk'?'iso':'unix'),is_verified:0,metadata_json:JSON.stringify({imported_tags:[...new Set(tags(record))],...(vendor==='zendesk'?zendeskContactProfile(p,omissions):{})})}]
    tables.context_subjects=[{project_id:projectId,subject_id:target,consent:0,revision:0,help_types:'[]',bot_enabled:0}]
    if(p.custom_attributes||p.user_fields)omissions.push('custom_fields_retained_in_original_only')
    if(p.external_id!=null)omissions.push('external_identity_retained_in_original_only')
   }else if(vendor==='zendesk'&&record.kind===STAFF_REQUESTER){
    kind='contact';target=id(kind,record.sourceId);Object.assign(tables,staffRequesterContact(projectId,record,target))
    omissions.push('staff_requester_imported_as_inert_contact')
   }else if(vendor==='zendesk'&&record.kind==='ticket'||vendor==='intercom'&&record.kind==='conversation'){
    kind='conversation';target=id(kind,record.sourceId)
    if(input.unavailableGroupTickets?.has(key))throw new Error('ticket_group_access_unavailable')
    const created=time(p.created_at,vendor==='zendesk'?'iso':'unix'),updated=time(p.updated_at,vendor==='zendesk'?'iso':'unix')
    const missingRequester=vendor==='zendesk'&&p.requester_id==null
    const contactSource=vendor==='zendesk'?(missingRequester?null:sourceId(p.requester_id,vendor)):(()=>{if(p.contacts?.type!=='contact.list'||!Array.isArray(p.contacts.contacts)||p.contacts.contacts.length!==1)throw new Error('exactly_one_conversation_contact_required');return sourceId(p.contacts.contacts[0]?.id,vendor)})()
    const contact=records.get(`${vendor==='zendesk'?'user':'contact'}/${contactSource}`)
    // A Zendesk requester is a customer (with or without an email) or a staff member,
    // who comes across as an inert contact of their own. A rejected contact rejects its conversations.
    const requesterRole=(contact?.payload as any)?.role
    if(!missingRequester&&(!contact||vendor==='zendesk'&&requesterRole!=='end-user'&&!staffRole(requesterRole)))throw new Error('conversation_contact_unavailable')
    if(missingRequester)omissions.push('requester_absent_system_contact')
    if(vendor==='zendesk'&&staffRole(requesterRole))omissions.push('staff_requester_imported_as_inert_contact')
    const state=vendor==='zendesk'?p.status:p.state;if(!(vendor==='zendesk'?['new','open','pending','hold','solved','closed']:['open','closed','snoozed']).includes(state))throw new Error('conversation_state_unsupported')
    const rows:Record<string,any>[]=[],notes:Record<string,any>[]=[],sources:Record<string,any>[]=[],seen=new Set<string>()
    const add=async(part:any,sid:string,visible:boolean,when:number,person:any,original:unknown,provenance:string)=>{
     if(seen.has(sid))throw new Error('duplicate_message_id');seen.add(sid);const body=vendor==='intercom'?await intercomWords(part):zendeskWords(part),messageId=id('message',`${record.sourceId}:${sid}`)
     if(!visible){notes.push({id:messageId,project_id:projectId,conversation_id:target,author_json:JSON.stringify(person),content:body,created_at:when,source_time:JSON.stringify(original)});return}
     rows.push({id:messageId,project_id:projectId,conversation_id:target,local_id:`import:${sid}`,actor_id:person.role==='contact'?contactOf(person.id):`import:${vendor}:${person.id}`,actor_role:person.role,content:body,revision:rows.length+1,created_at:when,intent_hash:null,bucket_id:null,erased_at:null,citations_json:'[]'})
     sources.push({message_id:messageId,project_id:projectId,author_json:JSON.stringify(person),source_id:sid,source_time:original===null?null:JSON.stringify(original),time_provenance:provenance})
    }
    if(vendor==='zendesk'){
     if(p.via?.channel!=null&&typeof p.via.channel!=='string')throw new Error('conversation_source_channel_invalid')
     if(!Array.isArray(p.comments)||!p.comments.length)throw new Error('ticket_comments_required')
     for(const part of p.comments){if(!object(part)||typeof part.public!=='boolean')throw new Error('comment_visibility_required');await add(part,sourceId(part.id,vendor),part.public,time(part.created_at,'iso'),author(part.author_id),part.created_at,'source')}

    }else{
     if(!object(p.source)||!['email','messenger'].includes(p.channel?.initial))throw new Error('conversation_source_channel_unsupported')
     if(p.conversation_parts?.type!=='conversation_part.list'||!Array.isArray(p.conversation_parts.conversation_parts))throw new Error('conversation_parts_required')
     if(Object.hasOwn(p.conversation_parts,'total_count')&&(!Number.isSafeInteger(p.conversation_parts.total_count)||p.conversation_parts.total_count<0||p.conversation_parts.total_count!==p.conversation_parts.conversation_parts.length))throw new Error('conversation_parts_count_invalid_or_incomplete')
     await add(p.source,`source:${sourceId(p.source.id,vendor)}`,true,created,author(p.source.author),null,'conversation-created-context')
     omissions.push('initial_message_time_unavailable_conversation_created_context_shown')
     for(const part of p.conversation_parts.conversation_parts){if(!object(part))throw new Error('conversation_part_invalid');if(part.part_type!=='note'&&!spoken(part)){omissions.push(`unsupported_part_type:${typeof part.part_type==='string'?part.part_type:'malformed'}`);continue}await add(part,sourceId(part.id,vendor),part.part_type!=='note',time(part.created_at,'unix'),author(part.author),part.created_at,'source')}
     if(array(p.source.attachments).length||p.conversation_parts.conversation_parts.some((v:any)=>array(v.attachments).length))omissions.push('attachments_metadata_retained_bytes_not_imported')
    }
    rows.sort((a,b)=>a.created_at-b.created_at||(vendor==='zendesk'?0:a.local_id.localeCompare(b.local_id)));rows.forEach((row,index)=>{row.revision=index+1})
    const resolved=['closed','solved'].includes(state)?closedAt([],p.updated_at,omissions,vendor==='zendesk'?'iso':'unix'):null
    tables.conversations=[{id:target,project_id:projectId,contact_id:missingRequester?noRequesterId(projectId):contactOf(contactSource!),...(missingRequester?{submitter_id:'system',submitter_type:'system'}:{}),revision:rows.length,last_message_id:rows.at(-1)?.id??null,assigned_to:vendor==='zendesk'?importedAssignee(p.assignee_id,input.agentIds,omissions,p._assignee_refusal):null,...(vendor==='zendesk'?{priority:importedPriority(p.priority,omissions)}:{}),resolved_at:resolved,created_at:created,updated_at:updated}]
    tables.move_in_conversations=[{conversation_id:target,project_id:projectId,vendor,source_id:record.sourceId,subject:typeof p.subject==='string'?p.subject:typeof p.title==='string'?p.title:typeof p.source?.subject==='string'?p.source.subject:'',source_state:state,source_channel:vendor==='zendesk'?(p.via?.channel??'unknown'):p.channel.initial}]
    tables.messages=rows;tables.move_in_message_sources=sources;tables.move_in_notes=notes
    tables.conversation_tags=[...new Set(tags(record).map(tagKey))].map(name=>({project_id:projectId,conversation_id:target,tag_id:tagIds.get(name)??id('tag',name)}))
    if(vendor==='zendesk'&&p.external_id!=null)omissions.push('external_identity_retained_in_original_only')
    if(vendor==='zendesk'){tables.ticket_field_values=zendeskTicketFields(record,projectId,target,records,omissions);if(p.custom_status_id!=null)omissions.push('zendesk_custom_status_not_mapped:'+p.custom_status_id)}
    if(vendor!=='zendesk'&&(p.assignee_id||p.admin_assignee_id||p.team_assignee_id))omissions.push('historical_assignment_not_activated')
   }else if(vendor==='zendesk'&&record.kind==='ticket_comment'){
    // One reply on a conversation an earlier import holds. Its native message (or
    // private note) has the ID the ticket's own comments use, so a comment is
    // never imported twice; the conversation itself is left as imported.
    const ticket=sourceId(p.ticket_id,vendor),conversation=conversationOf(ticket),person=author(p.author_id)
    if(typeof p.public!=='boolean')throw new Error('comment_visibility_required')
    const body=zendeskWords(p),when=time(p.created_at,'iso')
    kind='reply';target=id('message',`${ticket}:${record.sourceId}`)
    Object.assign(tables,replyTables({projectId,conversation,target,sid:record.sourceId,visible:p.public,person,actor:person.role==='contact'?contactOf(person.id):`import:${vendor}:${person.id}`,content:body,when,original:p.created_at}))
    if(array(p.attachments).length)omissions.push('attachments_metadata_retained_bytes_not_imported')
   }else if(vendor==='intercom'&&record.kind==='ticket_comment'){
    // The same for a part of an Intercom conversation, which has the ID the conversation's own parts use.
    const ticket=sourceId(p.ticket_id,vendor),sid=sourceId(p.id,vendor),person=author(p.author)
    if(p.part_type!=='note'&&!spoken(p))throw new Error('conversation_part_invalid')
    kind='reply';target=id('message',`${ticket}:${sid}`)
    Object.assign(tables,replyTables({projectId,conversation:id('conversation',ticket),target,sid,visible:p.part_type!=='note',person,actor:person.role==='contact'?id('contact',person.id):`import:${vendor}:${person.id}`,content:await intercomWords(p),when:time(p.created_at,'unix'),original:p.created_at}))
    if(array(p.attachments).length)omissions.push('attachments_metadata_retained_bytes_not_imported')
   }else if(['zendesk','intercom'].includes(vendor)&&record.kind===TICKET_STATUS){
    // What a held ticket's status became there. Preparation settles it against the ticket as it stands.
    kind='status';target=statusTarget(conversationOf(sourceId(p.ticket_id,vendor)),record.sourceId)
    if(vendor==='zendesk'?!STATUSES.includes(p.status):!sourceCategory(vendor,p.status))throw new Error('conversation_state_unsupported')
   }else if(record.kind==='macro'){
    kind='macro';target=id(kind,record.sourceId);let body:string,title:string,created:number,updated:number
    if(vendor==='zendesk'){
     if(p.active!==undefined&&typeof p.active!=='boolean')throw new Error('macro_active_invalid')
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
    if(vendor==='zendesk'&&p.active===false)tables.macro_heads=[{macro_id:target,version:1,archived_at:updated,archived_by:null}]
    if(vendor==='zendesk')tables.macro_versions=[{macro_id:target,project_id:projectId,version:1,title,content:body,actions_json:JSON.stringify(zendeskMacroActions(p.actions,new Map([...array(source.records).filter(r=>r.kind==='tag-name').map(r=>[r.sourceId,id('tag',r.sourceId)] as [string,string]),...tagIds]),omissions)),scope_json:JSON.stringify({visibility:'shared',roles:[],groups:[],brands:[]}),created_by:actorId,created_at:updated}]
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
    }else{if(!['draft','published'].includes(p.state))throw new Error('article_publication_required');if(p.audience!=null||p.audience_rules!=null)throw new Error('restricted_article_not_imported');status=p.state}
    time(p.created_at,vendor==='zendesk'?'iso':'unix');const updated=time(p.updated_at,vendor==='zendesk'?'iso':'unix')
    tables.knowledge_articles=[{id:target,project_id:projectId,category_id:null,slug:`import-${vendor}-${record.sourceId.replace(/[^a-zA-Z0-9-]/g,'-')}-${target.slice(-8)}`,title:text(p.title,'article_title_required'),content:vendor==='intercom'&&typeof p.body_markdown==='string'?text(p.body_markdown,'article_body_required'):await htmlToMarkdown(text(p.body,'article_body_required')),summary:'',status,updated_at:updated,position:0,source_revision:1,source_incarnation:crypto.randomUUID()}]
    if(help){
     if(p.locale!=null&&p.source_locale!=null&&String(p.locale).toLowerCase()!==String(p.source_locale).toLowerCase())throw new Error('zendesk_guide_locale_mismatch')
     const row=tables.knowledge_articles[0];row.category_id=help.placement(p,omissions)
     const localized=translations.get(record.sourceId)
     if(localized){
      tables.knowledge_translations=await articleTranslations(localized,row,p.source_locale??p.locale,omissions)
      for(const tr of tables.knowledge_translations){tr.source_version=row.source_incarnation+':'+row.source_revision;tr.published_source_version=tr.published_json?tr.source_version:null}
     }
     if(row.category_id)tables.knowledge_article_categories=[{article_id:target,category_id:row.category_id}]
     if(p.position!=null){if(!Number.isSafeInteger(p.position)||p.position<0)throw new Error('help_position_invalid');row.position=p.position}
    }
    if(p.translated_content||p.parent_id||p.tags||p.scheduled_publish_at||p.scheduled_unpublish_at||p.ai_agent_availability)omissions.push('article_structure_or_translations_retained_in_original_only')
   }else if(vendor==='zendesk'&&record.kind==='satisfaction_rating'){
    result.effects.set(key,[]);result.omissions.set(key,[...omissions,'rating_requires_matching_ticket_and_requester']);continue
   }else if(help&&record.kind==='translation'){
    result.effects.set(key,[]);result.omissions.set(key,[...omissions,String(p.source_type).toLowerCase()==='article'&&records.has('article/'+p.source_id)?'translation_follows_parent_article_decision:'+p.source_id:'translation_parent_unsupported_or_missing']);continue
   }else{result.effects.set(key,[]);result.omissions.set(key,[`unsupported_record_kind:${record.kind}`]);continue}
   if(kind==='conversation')tables.email_threading_keys=importedEmailThreadKeys(projectId,target,vendor,record,tables.conversations[0].created_at)
   const packed=(record as MoveInSourceRecord).packingLocations
   const history=vendor==='zendesk'&&kind==='conversation'?zendeskOffline(p,projectId,target,tables,omissions,ratingFor!(p,omissions),packed):undefined
   const value:NativeValue={tables,source:{vendor,kind:record.kind,id:record.sourceId,...(vendor==='zendesk'&&record.kind==='user'&&kind==='contact'&&p.verified===true&&tables.contacts[0].email?{confirmedMailbox:emailKey(projectId,tables.contacts[0].email)}:{}),...(tables.knowledge_translations?.length?{translationLocales:tables.knowledge_translations.map(t=>t.locale).sort()}:{}),...(vendor==='zendesk'&&kind==='conversation'?{ticket_fields:1}:{}),...(kind==='status'?{conversation:conversationOf(sourceId(p.ticket_id,vendor)),status:p.status,at:time(p.updated_at,'iso'),...(p.customer_at?{asked:time(p.customer_at,'iso')}:{})}:{}),...(kind==='reply'?{conversation:tables.messages?.[0]?.conversation_id??tables.move_in_notes[0].conversation_id}:{}),...(vendor==='zendesk'&&record.kind!=='ticket'&&Array.isArray(packed)?{packedProvenance:packed}:{}),...(history?{history}:{}),...(kind==='conversation'?{ownership:sourceOwnership(vendor,p)}:{}),created_at:p.created_at??null,updated_at:p.updated_at??null}}
   if(nativeStatementCount(kind,value)>LIMITS.nativeStatements)throw new Error('native_record_statement_limit');result.effects.set(key,[{targetKind:kind,targetId:target,value:completeNativeValue(kind,value) as any}]);if(omissions.length)result.omissions.set(key,omissions)
   if(staffEvidenceKeys)(result.staffEvidence??=new Map()).set(key,staffEvidenceKeys)
  }catch(error){result.rejections.set(key,error instanceof Error?error.message:'record_mapping_failed');result.effects.set(key,[]);if(omissions.length)result.omissions.set(key,omissions)}
 }
 return result
}

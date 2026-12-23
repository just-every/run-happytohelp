import type { D1Sql, D1TargetAdapter, TargetRow, D1Database } from '../import-kit/src/d1/index'
import {LIMITS} from './types'
import type { NativeValue } from './readers/normalise'
import {completeImportedTicket} from './ticket-state'
import {emailKey} from './contact-keys'
import {removeUnusedImportedArticle} from '../knowledge/import-undo'
import {newStaffGuard} from './staff-target'
import {statusRemove,statusWrite} from './ticket-status'
interface Table {name:string;key:string;columns:string[];order:string;generated?:string[];nativeOnly?:boolean;direct?:boolean}
const table=(name:string,key:string,columns:string,order=key,generated?:string[]):Table=>({name,key,columns:columns.split(','),order,generated})
// A table read by its own key alone, whatever its name means for other kinds.
const direct=(t:Table,nativeOnly=false):Table=>({...t,direct:true,...(nativeOnly?{nativeOnly}:{})})
const entities:Record<string,Table[]>={
 company:[table('companies','id','id,project_id,name,attributes_json,portal_company_view,revision,created_at,updated_at,merged_into'),table('company_domains','company_id','project_id,company_id,domain','domain')],
 field:[table('ticket_fields','id','project_id,id,name,type,required,options_json,validation_json,read_roles_json,write_roles_json,updated_at')],
 form:[table('request_forms','id','project_id,id,config_json,enabled,updated_at')],
 group:[table('ticket_groups','id','project_id,id,name,updated_at'),table('ticket_group_members','group_id','project_id,group_id,user_id','user_id')],
 staff:[table('users','id','id,email,name,created_at'),table('memberships','user_id','project_id,user_id,role'),table('project_roles','id','id,project_id,name,base,permissions_json,created_at,updated_at,knowledge_article_ids,ticket_scope_json'),table('member_roles','user_id','project_id,user_id,role_key,assigned_at'),table('ticket_group_members','user_id','project_id,group_id,user_id','group_id')],
 sla_policy:[table('sla_policies','id','project_id,id,name,calendar_id,position,conditions_json,first_response_minutes,next_response_minutes,resolution_minutes,pause_on_hold,approaching_minutes,unattended_minutes,backup_user_ids_json,slack_destination_id,active,updated_at')],
 calendar:[table('workflow_calendars','id','project_id,id,name,timezone,weekly_json,holidays,closures_json,active,updated_at')],
 view:[table('ticket_views','id','id,project_id,owner_id,name,visibility,filters_json,sort_json,version,created_at,updated_at')],
 rule:[table('workflow_rules','id','id,project_id,name,kind,position,state,draft_json,published_version,owner_id,created_at,updated_at'),table('workflow_rule_versions','rule_id','rule_id,project_id,version,definition_json,published_by,published_at,event_after_id','version')],
 category:[table('knowledge_categories','id','id,project_id,parent_id,name,slug,summary,is_published,position')],
 tag:[table('workspace_tags','id','id,project_id,name,normalized_name')],
 contact:[table('contacts','id','id,project_id,name,email,external_id,created_at,is_verified,metadata_json'),table('context_subjects','subject_id','project_id,subject_id,consent,revision,help_types,bot_enabled'),table('contact_companies','contact_id','project_id,contact_id,company_id')],
 macro:[table('macros','id','id,project_id,title,content,created_by,created_at,updated_at'),table('macro_heads','macro_id','macro_id,version,archived_at,archived_by'),table('macro_versions','macro_id','macro_id,project_id,version,title,content,actions_json,scope_json,created_by,created_at','version')],
 article:[table('knowledge_articles','id','id,project_id,category_id,slug,title,content,summary,status,updated_at,position,source_revision,source_incarnation,publication_version','id',['publication_version']),table('knowledge_article_categories','article_id','article_id,category_id','category_id'),table('knowledge_translations','article_id','article_id,locale,title,content,summary,review_status,reviewed_by,reviewed_at,source_version,updated_at,published_json,published_source_version','locale')],
 // A reply imported onto a conversation an earlier import holds: its own message
 // (or private note) and source row. Its revision is the conversation's next one,
 // taken when it is written, so it is not part of its reviewed image. Files fetched
 // here onto it later (a message's media, a note's move_in_note_media links) are
 // native additions: they change its image, so undo keeps it as edited here.
 reply:[
  direct(table('messages','id','id,project_id,conversation_id,local_id,actor_id,actor_role,content,created_at,intent_hash,bucket_id,erased_at,citations_json')),
  direct(table('move_in_message_sources','message_id','message_id,project_id,author_json,source_id,source_time,time_provenance')),
  direct(table('move_in_notes','id','id,project_id,conversation_id,author_json,content,created_at,source_time')),
  direct(table('message_authorship','message_id','message_id,project_id,kind,source_kind,source_id,source_part,recorded_at'),true),
  direct(table('media','message_id','id,project_id,conversation_id,uploaded_by,object_key,filename,content_type,size,message_id,created_at','id'),true),
  {...table('move_in_note_media','note_id','note_id,media_id','media_id'),nativeOnly:true}
 ],
 // A ticket's status in the desk it came from. It owns no row: its origin keeps what the ticket was before.
 status:[],
 conversation:[
  table('conversations','id','id,project_id,contact_id,revision,last_message_id,assigned_to,resolved_at,created_at,updated_at,mailbox_id,subject,status_id,status_category,channel,group_id,priority,submitter_id,submitter_type'),
  table('move_in_conversations','conversation_id','conversation_id,project_id,vendor,source_id,subject,source_state,source_channel'),
  table('email_threading_keys','conversation_id','project_id,conversation_id,key_kind,key_value,source,source_ref,created_at',"key_kind||':'||key_value"),
  table('messages','conversation_id','id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at,intent_hash,bucket_id,erased_at,citations_json','id'),
  table('move_in_message_sources','message_id','message_id,project_id,author_json,source_id,source_time,time_provenance','message_id'),
  table('move_in_notes','conversation_id','id,project_id,conversation_id,author_json,content,created_at,source_time','id'),
  table('ticket_field_values','conversation_id','project_id,conversation_id,field_id,value_json','field_id'),
  table('conversation_tags','conversation_id','project_id,conversation_id,tag_id','tag_id'),
  table('media','conversation_id','id,project_id,conversation_id,uploaded_by,object_key,filename,content_type,size,message_id,created_at','id'),
  table('move_in_attachment_bytes','conversation_id','media_id,project_id,conversation_id,note_id,sha256,base64','media_id'),
  ...[
   table('message_authorship','message_id','message_id,project_id,kind,source_kind,source_id,source_part,recorded_at','message_id'),
   table('conversation_ratings','resolution_id','resolution_id,value,comment,updated_at,revision','resolution_id'),
   table('conversation_rating_history','resolution_id','id,resolution_id,value,comment,created_at,revision','id'),
   table('reporting_legacy_conversations','conversation_id','project_id,conversation_id,run_id'),
   table('conversation_tracking','conversation_id','conversation_id,project_id,initial_history_complete,cycle_history_complete,cycle_start_revision,cycle_start_at,cycle_epoch,first_resolved_at,transition_id'),
   table('ai_handoff_receipts','conversation_id','id,project_id,conversation_id,generation_id,agent_id,revision,created_at','id'),
   table('conversation_handoffs','conversation_id','id,project_id,conversation_id,agent_id,revision,created_at,cycle_epoch','id'),
   table('conversation_resolutions','conversation_id','id,project_id,conversation_id,contact_id,ordinal,resolved_at,resolved_revision,cycle_start_revision,outcome,evidence_json,reopened_at','id'),
   table('conversation_notes','conversation_id','id,conversation_id,user_id,content,created_at','id'),
   table('conversation_ai','conversation_id','conversation_id,ai_id'),
   table('conversation_participants','conversation_id','id,conversation_id,contact_id,created_at','id'),
   table('conversation_buckets','conversation_id','id,conversation_id,created_at,metadata_json','id')
  ].map(t=>({...t,nativeOnly:true}))]
}
/** A reply with no fetched files keeps the image it was applied with, so replies
 * applied before files could be fetched still undo as unchanged. */
function withoutEmptyFiles(tables:NativeValue['tables']){for(const name of ['media','move_in_note_media'])if(!tables[name]?.length)delete tables[name]}
function definitions(kind:string){const value=entities[kind];if(!value)throw new Error('unsupported_native_target');return value}
/** The SQL text selecting one key's rows of a table. A single read binds the
 * project and key in order (see params); a selected-key read refers to them by
 * expression, so both build the same predicate from one definition. */
interface Ref {project:string;id:string}
const bound:Ref={project:'?',id:'?'}
function staffOrigin(project:string,user:string){return `EXISTS(SELECT 1 FROM move_in_origins staff_origin WHERE staff_origin.project_id=${project} AND staff_origin.target_kind='staff' AND staff_origin.target_id=${user})`}
function groupOwnsMembership(alias:string){return `NOT ${staffOrigin(alias+'.project_id',alias+'.user_id')}`}
function where(t:Table,{project,id}:Ref=bound){
 if(t.name==='users')return `${staffOrigin(project,'users.id')} AND id=${id}`
 if(t.name==='ticket_group_members'&&t.key==='group_id')return `project_id=${project} AND group_id=${id} AND ${groupOwnsMembership('ticket_group_members')}`
 if(t.direct)return `project_id=${project} AND ${t.key}=${id}`;if(t.name==='macro_heads')return `macro_id=${id} AND macro_id IN (SELECT id FROM macros WHERE project_id=${project})`;if(t.name==='move_in_note_media')return `note_id=${id} AND note_id IN (SELECT id FROM move_in_notes WHERE project_id=${project})`;if(t.name==='message_authorship')return `message_id IN (SELECT id FROM messages WHERE conversation_id=${id} AND project_id=${project})`;if(t.name==='conversation_ratings'||t.name==='conversation_rating_history')return `resolution_id IN (SELECT id FROM conversation_resolutions WHERE conversation_id=${id} AND project_id=${project})`;if(t.nativeOnly)return `conversation_id=${id} AND conversation_id IN (SELECT id FROM conversations WHERE project_id=${project})`;if(t.name==='move_in_message_sources')return `project_id=${project} AND message_id IN (SELECT id FROM messages WHERE project_id=${project} AND conversation_id=${id})`;if(['knowledge_article_categories','knowledge_translations'].includes(t.name))return `article_id=${id} AND article_id IN (SELECT id FROM knowledge_articles WHERE project_id=${project})`;return `project_id=${project} AND ${t.key}=${id}`
}
function params(t:Table,destination:string,id:string){return t.direct?[destination,id]:t.nativeOnly?[id,destination]:t.name==='move_in_message_sources'?[destination,destination,id]:['knowledge_article_categories','knowledge_translations','macro_heads'].includes(t.name)?[id,destination]:[destination,id]}
const realPolicyColumns=new Set(['first_response_minutes','next_response_minutes','resolution_minutes','approaching_minutes','unattended_minutes'])
/** How often the assistant's view of a person went stale. Any settings change, a renamed workspace or a published help
 * article moves it for everybody, so it says nothing about whether somebody edited what a file brought in. */
const countsForAssistant=(t:Table,column:string)=>t.name==='context_subjects'&&column==='revision'
const held=(t:Table,row:Record<string,any>,column:string)=>countsForAssistant(t,column)?0:column==='publication_version'?`${row.source_incarnation}:${row.source_revision}`:row[column]??null
function readColumn(t:Table,column:string){
 if(t.name==='conversations'&&['priority','submitter_id','submitter_type'].includes(column))return "CASE WHEN EXISTS(SELECT 1 FROM move_in_origins owned WHERE owned.project_id=native.project_id AND owned.target_id=native.id AND owned.target_kind='conversation' AND json_extract(owned.source_json,'$.ticket_fields')=1) THEN native."+column+" ELSE NULL END"
 if(countsForAssistant(t,column))return '0'
 return t.name==='sla_policies'&&realPolicyColumns.has(column)?`CASE WHEN ${column}=CAST(${column} AS INTEGER) THEN CAST(${column} AS INTEGER) ELSE ${column} END`:column
}
function select(t:Table,ref:Ref=bound){const columns=t.columns.map(c=>readColumn(t,c));return `(SELECT COALESCE(json_group_array(json_array(${columns.join(',')})),'[]') FROM (SELECT * FROM ${t.name} WHERE ${where(t,ref)} ORDER BY ${t.order}) AS native)`}
function priorityShape(kind:string,value:NativeValue){if(kind==='conversation'&&value.source.ticket_fields!==1)for(const row of value.tables.conversations??[]){delete row.priority;delete row.submitter_id;delete row.submitter_type}return value}

function orderKey(t:Table,row:Record<string,any>){return t.name==='email_threading_keys'?`${row.key_kind}:${row.key_value}`:String(row[t.order])}
function expected(t:Table,value:NativeValue){return JSON.stringify([...(value.tables[t.name]??[])].sort((a,b)=>orderKey(t,a)<orderKey(t,b)?-1:orderKey(t,a)>orderKey(t,b)?1:0).map(row=>t.columns.map(column=>held(t,row,column))))}
function guard(row:TargetRow|null,destination:string,kind:string,id:string):D1Sql {
 const defs=definitions(kind),clauses:string[]=[],bindings:any[]=[]
 for(const t of defs){if(!row&&kind==='contact'&&t.name==='contacts'){clauses.push(`(${select(t)}=? OR EXISTS(SELECT 1 FROM contacts WHERE project_id=? AND id=? AND name IS NULL AND email IS NULL AND external_id IS NULL AND is_verified=0 AND json_extract(metadata_json,'$.is_erased')=1))`);bindings.push(...params(t,destination,id),'[]',destination,id)}else{clauses.push(`${select(t)}=?`);bindings.push(...params(t,destination,id),row?expected(t,row.value as unknown as NativeValue):'[]')}}
 // Equality describes the imported definition. References created by the
 // same import do not change it; undoReferencesClear protects deletion.
 if(row&&kind==='form'){clauses.push('NOT EXISTS(SELECT 1 FROM request_form_submissions WHERE project_id=? AND form_id=?)');bindings.push(destination,id)}
 if(row&&kind==='sla_policy'){clauses.push('NOT EXISTS(SELECT 1 FROM ticket_sla_state WHERE project_id=? AND policy_id=?)');bindings.push(destination,id)}
 // Somebody who first wrote here has no import behind them. Erasing them compares the same way.
 if(row&&!(kind==='contact'&&row.revision==='native')){clauses.push('EXISTS(SELECT 1 FROM move_in_origins WHERE project_id=? AND target_kind=? AND target_id=? AND revision=? AND source_json=?)');bindings.push(destination,kind,id,row.revision,JSON.stringify((row.value as unknown as NativeValue).source))}
 else {clauses.push('NOT EXISTS(SELECT 1 FROM move_in_origins WHERE project_id=? AND target_kind=? AND target_id=?)');bindings.push(destination,kind,id)}
 return {sql:`(${clauses.join(' AND ')})`,params:bindings}
}
export function nativeStatementCount(kind:string,value:NativeValue){
 const rows=definitions(kind).filter(t=>!t.nativeOnly).reduce((n,t)=>n+(value.tables[t.name]?.length??0),0)
 if(kind==='conversation'){
  const ticket=value.tables.conversations[0]
  return rows+3+Number(!!ticket.group_id)+Number(value.source.ticket_fields===1&&!!ticket.assigned_to)
 }
 return rows+1+(kind==='reply'||kind==='status'?4:['article','contact','staff'].includes(kind)?1:0)
}
export function completeNativeValue(kind:string,value:NativeValue):NativeValue {
 if(kind==='conversation')completeImportedTicket(value)
 if(kind==='macro'){
  const m=value.tables.macros[0]
  value.tables.macro_heads??=[{macro_id:m.id,version:1,archived_at:null,archived_by:null}]
  value.tables.macro_versions??=[{macro_id:m.id,project_id:m.project_id,version:1,title:m.title,content:m.content,actions_json:'{}',scope_json:'{"visibility":"shared","roles":[],"groups":[],"brands":[]}',created_by:m.created_by,created_at:m.updated_at}]
 }

 for(const t of definitions(kind))value.tables[t.name]=(value.tables[t.name]??[]).map(row=>Object.fromEntries(t.columns.map(column=>[column,held(t,row,column)]))).sort((a,b)=>orderKey(t,a)<orderKey(t,b)?-1:orderKey(t,a)>orderKey(t,b)?1:0)
 // An absent relationship has no new semantic content. Preserve the canonical
 // value of earlier contact imports so their existing repeat/undo custody holds.
 if(kind==='article'&&!value.tables.knowledge_translations.length)delete value.tables.knowledge_translations
 if(kind==='contact'&&!value.tables.contact_companies.length)delete value.tables.contact_companies
 if(kind==='conversation'&&!value.tables.move_in_attachment_bytes.length)delete value.tables.move_in_attachment_bytes
 if(kind==='reply')withoutEmptyFiles(value.tables)
 return priorityShape(kind,value)
}
/** One read's row, as returned by either read path: the rows of each table the
 * kind owns, the source the import recorded and its revision. An unowned native
 * collision is visible to the kit and cannot be overwritten without review. */
function decodeRead(destination:string,kind:string,id:string,row:any):TargetRow|undefined{
 const defs=definitions(kind),tables:NativeValue['tables']={};for(let i=0;i<defs.length;i++){const t=defs[i];tables[t.name]=JSON.parse(row[`t${i}`]).map((values:any[])=>Object.fromEntries(t.columns.map((column,index)=>[column,values[index]])))}
 if(kind==='article'&&!tables.knowledge_translations.length)delete tables.knowledge_translations
 if(kind==='contact'&&!tables.contact_companies.length)delete tables.contact_companies
 if(kind==='conversation'&&!tables.move_in_attachment_bytes.length)delete tables.move_in_attachment_bytes
 if(kind==='reply')withoutEmptyFiles(tables)
 if(!row.source&&kind==='contact'&&tables.contacts[0]&&JSON.parse(tables.contacts[0].metadata_json||'{}').is_erased===1)return undefined
 if(!row.source&&!Object.values(tables).some(rows=>rows.length))return undefined
 return {destination,targetKind:kind,targetId:id,revision:row.revision??'native',value:priorityShape(kind,{tables,source:row.source?JSON.parse(row.source):{}}) as any}
}
/** Selected keys, one result per key in input order. Each key's tables are the
 * single read's own subqueries (same predicates, order and column decoding),
 * correlated to one JSON list of its kind's ids, so a window of keys is one
 * round trip. Nothing outside the listed ids is read. Any error rejects the
 * whole call and the kit goes back to single reads, which fail at the same
 * entry as before. */
const READ_MANY_IDS=20,READ_MANY_STATEMENTS=5
async function readSelected(db:D1Database,destination:string,keys:readonly {kind:string;id:string}[]):Promise<(TargetRow|undefined)[]>{
 const ids=new Map<string,Set<string>>()
 for(const key of keys){definitions(key.kind);(ids.get(key.kind)??ids.set(key.kind,new Set()).get(key.kind)!).add(key.id)}
 const queries:{kind:string;ids:string[]}[]=[]
 for(const [kind,set] of ids){const all=[...set];for(let i=0;i<all.length;i+=READ_MANY_IDS)queries.push({kind,ids:all.slice(i,i+READ_MANY_IDS)})}
 const rows=new Map<string,any>()
 for(let i=0;i<queries.length;i+=READ_MANY_STATEMENTS){
  const part=queries.slice(i,i+READ_MANY_STATEMENTS)
  const statements=part.map(({kind,ids})=>{
   const defs=definitions(kind),ref:Ref={project:'?1',id:'wanted.value'}
   return db.prepare(`SELECT wanted.value AS id,${defs.map((t,n)=>`${select(t,ref)} AS t${n},`).join('')}(SELECT source_json FROM move_in_origins WHERE project_id=?1 AND target_kind=?3 AND target_id=wanted.value) AS source,(SELECT revision FROM move_in_origins WHERE project_id=?1 AND target_kind=?3 AND target_id=wanted.value) AS revision FROM json_each(?2) wanted`).bind(destination,JSON.stringify(ids),kind)
  })
  // A lone statement needs no batch (a batch also carries the publication guards).
  const results=(statements.length===1?[await statements[0].all()]:await db.batch(statements)) as {results:any[]}[]
  part.forEach(({kind},n)=>{for(const row of results[n].results)rows.set(JSON.stringify([kind,row.id]),row)})
 }
 return keys.map(({kind,id})=>decodeRead(destination,kind,id,rows.get(JSON.stringify([kind,id]))))
}
export function nativeTargetsFor(actor:string|null):D1TargetAdapter{return {
 async read(db,destination,kind,id){
  const defs=definitions(kind),row:any=await db.prepare(`SELECT ${defs.map((t,i)=>`${select(t)} AS t${i},`).join('')}(SELECT source_json FROM move_in_origins WHERE project_id=? AND target_kind=? AND target_id=?) AS source,(SELECT revision FROM move_in_origins WHERE project_id=? AND target_kind=? AND target_id=?) AS revision`).bind(...defs.flatMap(t=>params(t,destination,id)),destination,kind,id,destination,kind,id).first()
  return decodeRead(destination,kind,id,row)
 },
 readMany:readSelected,
 matches:guard,
 matchesMany:matchesOwnedSet,
 write(row){const value=row.value as unknown as NativeValue,statements:D1Sql[]=[]
  if(row.targetKind==='reply')return replyWrite(row.destination,row.targetId,value,row.revision)
  if(row.targetKind==='status')return statusWrite(row)
  if(row.targetKind==='staff')statements.push(newStaffGuard(row.destination,value,actor))
  if(row.targetKind==='conversation')statements.push({sql:'INSERT INTO move_in_native_fences(project_id,conversation_id) VALUES(?,?)',params:[row.destination,row.targetId]})
  if(row.targetKind==='conversation'&&value.tables.conversations[0].group_id)statements.push({sql:'INSERT INTO ik_d1_assertions(ok) SELECT CASE WHEN EXISTS(SELECT 1 FROM ticket_groups WHERE project_id=? AND id=?) THEN 1 ELSE 0 END',params:[row.destination,value.tables.conversations[0].group_id]})
  if(row.targetKind==='conversation'&&value.source.ticket_fields===1&&value.tables.conversations[0].assigned_to)statements.push({sql:'INSERT INTO ik_d1_assertions(ok) SELECT CASE WHEN EXISTS(SELECT 1 FROM memberships WHERE project_id=? AND user_id=?) THEN 1 ELSE 0 END',params:[row.destination,value.tables.conversations[0].assigned_to]})
  for(const t of definitions(row.targetKind).filter(t=>!t.nativeOnly&&!['macro_heads','macro_versions'].includes(t.name)))for(const item of value.tables[t.name]??[]){if(item.project_id!==undefined&&item.project_id!==row.destination)throw new Error('native_destination_mismatch');const columns=t.columns.filter(c=>!t.generated?.includes(c)&&!(t.name==='conversations'&&['priority','submitter_id','submitter_type'].includes(c)&&value.source.ticket_fields!==1));statements.push({sql:`INSERT ${t.name==='context_subjects'?'OR REPLACE ':''}INTO ${t.name}(${columns.join(',')}) VALUES(${columns.map(()=>'?').join(',')})`,params:columns.map(c=>item[c]??null)})}
  if(row.targetKind==='macro'&&value.tables.macro_heads[0].archived_at!=null)statements.push({sql:'UPDATE macro_heads SET archived_at=? WHERE macro_id=?',params:[value.tables.macro_heads[0].archived_at,row.targetId]})
  if(row.targetKind==='macro'){const version=value.tables.macro_versions[0];statements.push({sql:'UPDATE macro_versions SET actions_json=?,scope_json=? WHERE macro_id=? AND project_id=? AND version=1',params:[version.actions_json,version.scope_json,row.targetId,row.destination]})}
  // A contact with no email has no contact-key row to index.
  if(row.targetKind==='contact'&&typeof value.tables.contacts[0].email==='string'){const contact=value.tables.contacts[0];statements.push({sql:'UPDATE move_in_contact_keys SET email_digest=? WHERE project_id=? AND contact_id=? AND EXISTS(SELECT 1 FROM contacts WHERE project_id=? AND id=? AND email IS ?)',params:[emailKey(row.destination,contact.email),row.destination,row.targetId,row.destination,row.targetId,contact.email]})}
  if(row.targetKind==='article'){const article=value.tables.knowledge_articles[0];statements.push({sql:'UPDATE knowledge_articles SET source_incarnation=?,source_revision=? WHERE id=? AND project_id=?',params:[article.source_incarnation,article.source_revision,row.targetId,row.destination]})}
  if(row.targetKind==='conversation')statements.push({sql:'DELETE FROM move_in_native_fences WHERE project_id=? AND conversation_id=?',params:[row.destination,row.targetId]})
  statements.push({sql:'INSERT INTO move_in_origins(project_id,target_kind,target_id,vendor,source_id,source_json,revision) VALUES(?,?,?,?,?,?,?)',params:[row.destination,row.targetKind,row.targetId,value.source.vendor,value.source.id,JSON.stringify(value.source),row.revision]});return statements
 },
 remove(destination,kind,id){if(kind==='reply')return replyRemove(destination,id);if(kind==='status')return statusRemove(destination,id);const statements=[...definitions(kind)].filter(t=>!t.nativeOnly).reverse().map(t=>({sql:`DELETE FROM ${t.name} WHERE ${where(t)}`,params:params(t,destination,id)})).concat([{sql:'DELETE FROM move_in_origins WHERE project_id=? AND target_kind=? AND target_id=?',params:[destination,kind,id]}]);if(kind==='calendar')statements.unshift({sql:'INSERT INTO ik_d1_assertions(ok) SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM sla_policies WHERE project_id=? AND calendar_id=?) THEN 1 ELSE 0 END',params:[destination,id]});if(kind==='conversation'){statements.unshift({sql:"DELETE FROM context_tracked_events WHERE project_id=? AND type='MESSAGE_READ' AND json_valid(payload) AND json_extract(payload,'$.conversation_id')=?",params:[destination,id]});statements.unshift({sql:'DELETE FROM conversation_reads WHERE conversation_id=? AND conversation_id IN (SELECT id FROM conversations WHERE project_id=?)',params:[id,destination]});statements.unshift({sql:'INSERT INTO move_in_native_fences(project_id,conversation_id) VALUES(?,?)',params:[destination,id]});statements.push({sql:'DELETE FROM move_in_native_fences WHERE project_id=? AND conversation_id=?',params:[destination,id]})}if(kind==='article')statements.push(...removeUnusedImportedArticle(destination,id));return statements},
 async list(db,destination){
  const origins=(await db.prepare('SELECT * FROM move_in_origins WHERE project_id=? ORDER BY target_kind,target_id').bind(destination).all<any>()).results
  return snapshotsForOrigins(db,destination,origins)
 },
 matchesCount(count,destination){return {sql:'(SELECT COUNT(*) FROM move_in_origins WHERE project_id=?)=?',params:[destination,count]}}
}}

export const nativeTargets=nativeTargetsFor(null)

/** The kit compares a chain of imports by reading its whole native set at once,
 * which stops at 2 MiB. A question about some records reads those records only.
 * One left out counts as edited, so it is never replaced; each write and each
 * reversal still checks its own record exactly. */
export const comparedTargets=(targets:D1TargetAdapter,compared:readonly {kind:string;id:string}[]):D1TargetAdapter=>({...targets,
 list:async(db,destination)=>(await readSelected(db,destination,compared)).filter(row=>row!==undefined),
 matchesMany:()=>[{sql:'1'}]})

/** Preserve the adapter's complete owned-set export contract, while planning can
 * request only this upload's candidate targets. Never return a partial bundle. */
export async function readNativeCandidates(db:D1Database,destination:string,candidates:{kind:string;id:string}[]){
 const origins=(await db.prepare(`SELECT DISTINCT o.* FROM json_each(?2) c CROSS JOIN move_in_origins o ON o.project_id=?1 AND o.target_kind=json_extract(c.value,'$.kind') AND o.target_id=json_extract(c.value,'$.id') ORDER BY o.target_kind,o.target_id`).bind(destination,JSON.stringify(candidates)).all<any>()).results
 const oversized=new Set<string>(),totals=new Map<string,number>()
 for(const kind of Object.keys(entities)){
  const owned=origins.filter(origin=>origin.target_kind===kind);if(!owned.length)continue
  const ids=JSON.stringify(owned.map(origin=>origin.target_id))
  for(const t of definitions(kind)){
   const sizes=(await db.prepare(`SELECT bundle_id,COUNT(*) n,SUM(length(CAST(json_object(${t.columns.flatMap(column=>[`'${column}'`,column]).join(',')}) AS BLOB))) bytes FROM (${snapshotQuery(t)}) GROUP BY bundle_id`).bind(destination,ids).all<{bundle_id:string;n:number;bytes:number}>()).results
   for(const size of sizes){const key=`${kind}/${size.bundle_id}`,total=(totals.get(key)??0)+size.bytes;totals.set(key,total);if(total>LIMITS.planContentBytes||size.n>LIMITS.nativeStatements)oversized.add(key)}
  }
 }
 if([...totals.values()].reduce((sum,size)=>sum+size,0)>LIMITS.expandedBytes*4)for(const origin of origins)oversized.add(`${origin.target_kind}/${origin.target_id}`)
 return {rows:await snapshotsForOrigins(db,destination,origins.filter(origin=>!oversized.has(`${origin.target_kind}/${origin.target_id}`))),oversized}
}
function snapshotQuery(t:Table){
 // CROSS JOIN fixes the bounded candidate list as the outer loop. Otherwise
 // SQLite can choose a project index and visit every unrelated workspace row.
 const ids='json_each(?2) wanted'
 return t.name==='users'?`SELECT c.*,c.id AS bundle_id FROM ${ids} CROSS JOIN users c ON c.id=wanted.value AND ${staffOrigin('?1','c.id')}`:
    t.name==='ticket_group_members'&&t.key==='group_id'?`SELECT c.*,c.group_id AS bundle_id FROM ${ids} CROSS JOIN ticket_group_members c ON c.group_id=wanted.value AND c.project_id=?1 AND ${groupOwnsMembership('c')}`:
    t.direct?`SELECT c.*,c.${t.key} AS bundle_id FROM ${ids} CROSS JOIN ${t.name} c ON c.${t.key}=wanted.value AND c.project_id=?1`:
    t.name==='macro_heads'?`SELECT c.*,c.macro_id AS bundle_id FROM ${ids} CROSS JOIN macros m ON m.id=wanted.value AND m.project_id=?1 CROSS JOIN macro_heads c ON c.macro_id=m.id`:
    t.name==='message_authorship'?`SELECT c.*,m.conversation_id AS bundle_id FROM ${ids} CROSS JOIN messages m ON m.project_id=?1 AND m.conversation_id=wanted.value CROSS JOIN message_authorship c ON c.message_id=m.id AND c.project_id=?1`:
    t.name==='conversation_ratings'||t.name==='conversation_rating_history'?`SELECT c.*,r.conversation_id AS bundle_id FROM ${ids} CROSS JOIN conversation_resolutions r ON r.project_id=?1 AND r.conversation_id=wanted.value CROSS JOIN ${t.name} c ON c.resolution_id=r.id`:
    t.name==='move_in_message_sources'?`SELECT c.*,m.conversation_id AS bundle_id FROM ${ids} CROSS JOIN messages m ON m.project_id=?1 AND m.conversation_id=wanted.value CROSS JOIN move_in_message_sources c ON c.message_id=m.id AND c.project_id=?1`:
    t.name==='move_in_note_media'?`SELECT c.*,c.note_id AS bundle_id FROM ${ids} CROSS JOIN move_in_notes n ON n.id=wanted.value AND n.project_id=?1 CROSS JOIN move_in_note_media c ON c.note_id=n.id`:
    t.nativeOnly?`SELECT c.*,c.conversation_id AS bundle_id FROM ${ids} CROSS JOIN conversations v ON v.id=wanted.value AND v.project_id=?1 CROSS JOIN ${t.name} c ON c.conversation_id=v.id`:
    ['knowledge_article_categories','knowledge_translations'].includes(t.name)?`SELECT c.*,c.article_id AS bundle_id FROM ${ids} CROSS JOIN knowledge_articles a ON a.id=wanted.value AND a.project_id=?1 CROSS JOIN ${t.name} c ON c.article_id=a.id`:
    `SELECT c.*,c.${t.key} AS bundle_id FROM ${ids} CROSS JOIN ${t.name} c ON c.${t.key}=wanted.value AND c.project_id=?1`
}
async function snapshotsForOrigins(db:D1Database,destination:string,origins:any[]):Promise<TargetRow[]>{
 const result:TargetRow[]=[]
 for(const kind of Object.keys(entities)){
  const owned=origins.filter(origin=>origin.target_kind===kind);if(!owned.length)continue
  const ids=JSON.stringify(owned.map(origin=>origin.target_id)),snapshots=new Map<string,Map<string,any[]>>()
  for(const t of definitions(kind)){
   const sql=snapshotQuery(t)
   const groups=new Map<string,any[]>();for(const row of (await db.prepare(sql).bind(destination,ids).all<any>()).results){const group=groups.get(row.bundle_id)??[];group.push(row);groups.set(row.bundle_id,group)}snapshots.set(t.name,groups)
  }
  for(const origin of owned){const tables:NativeValue['tables']={};for(const t of definitions(kind))tables[t.name]=snapshots.get(t.name)?.get(origin.target_id)??[];result.push({destination,targetKind:kind,targetId:origin.target_id,revision:origin.revision,value:completeNativeValue(kind,{tables,source:JSON.parse(origin.source_json)}) as any})}
 }
 return result
}

/** Fixed query count and exact owned-set fences. SQL compares each canonical
 * ordered table image; count and origin/revision markers close the set. */
function matchesOwnedSet(rows:TargetRow[],destination:string):D1Sql[]{
 const guards:D1Sql[]=[{sql:'(SELECT COUNT(*) FROM move_in_origins WHERE project_id=?)=?',params:[destination,rows.length]}]
 for(const kind of Object.keys(entities)){
  const owned=rows.filter(row=>row.targetKind===kind).sort((a,b)=>a.targetId.localeCompare(b.targetId)),ids=JSON.stringify(owned.map(row=>row.targetId))
  guards.push({sql:'(SELECT COUNT(*) FROM move_in_origins WHERE project_id=? AND target_kind=?)=?',params:[destination,kind,owned.length]})
  if(!owned.length)continue
  // Origin JSON is parsed by list; compare canonical JSON in SQL as well as
  // revisions, so textual whitespace cannot hide a value change.
  guards.push({sql:`NOT EXISTS(SELECT 1 FROM json_each(?) expected WHERE NOT EXISTS(SELECT 1 FROM move_in_origins o WHERE o.project_id=? AND o.target_kind=? AND o.target_id=json_extract(expected.value,'$.id') AND o.revision=json_extract(expected.value,'$.revision') AND json(o.source_json)=json(json_extract(expected.value,'$.source'))))`,params:[JSON.stringify(owned.map(row=>({id:row.targetId,revision:row.revision,source:(row.value as unknown as NativeValue).source}))),destination,kind]})
  for(const t of definitions(kind)){
   const expectedRows=owned.flatMap(row=>(row.value as unknown as NativeValue).tables[t.name]??[]).map(row=>t.columns.map(column=>row[column]??null))
   // Compare a sorted multiset of JSON arrays, preserving NULL, numeric types,
   // Unicode and every owned column, including attachments and private notes.
   const images=expectedRows.map(row=>JSON.stringify(row)).sort(),columns=t.columns.map(column=>readColumn(t,column))
   guards.push({sql:`(WITH scope(project,ids) AS (VALUES(?,?)) SELECT COALESCE(json_group_array(json(image)),'[]') FROM (SELECT json_array(${columns.join(',')}) image FROM (${snapshotQuery(t).replaceAll('?1','(SELECT project FROM scope)').replaceAll('?2','(SELECT ids FROM scope)')}) AS native ORDER BY image))=?`,params:[destination,ids,JSON.stringify(images.map(image=>JSON.parse(image)))]})
  }
 }
 return guards
}

/** A reply joins its conversation as the next revision and its latest message,
 * under the same fence that keeps imported history inert. A private note changes
 * only its own row. */
function replyWrite(destination:string,id:string,value:NativeValue,revision:string):D1Sql[]{
 const conversation=String(value.source.conversation),message=value.tables.messages?.[0],statements:D1Sql[]=[{sql:'INSERT INTO move_in_native_fences(project_id,conversation_id) VALUES(?,?)',params:[destination,conversation]}]
 for(const t of definitions('reply').filter(t=>!t.nativeOnly))for(const item of value.tables[t.name]??[]){
  if(item.project_id!==destination||item.conversation_id!==undefined&&item.conversation_id!==conversation)throw new Error('native_destination_mismatch')
  if(t.name==='messages')statements.push({sql:`INSERT INTO messages(${t.columns.join(',')},revision) SELECT ${t.columns.map(()=>'?').join(',')},revision+1 FROM conversations WHERE project_id=? AND id=?`,params:[...t.columns.map(c=>item[c]??null),destination,conversation]},{sql:'INSERT INTO ik_d1_assertions(ok) SELECT CASE WHEN EXISTS(SELECT 1 FROM messages WHERE project_id=? AND id=?) THEN 1 ELSE 0 END',params:[destination,id]})
  else statements.push({sql:`INSERT INTO ${t.name}(${t.columns.join(',')}) VALUES(${t.columns.map(()=>'?').join(',')})`,params:t.columns.map(c=>item[c]??null)})
 }
 if(message)statements.push({sql:'UPDATE conversations SET revision=revision+1,last_message_id=? WHERE project_id=? AND id=?',params:[id,destination,conversation]})
 statements.push({sql:'DELETE FROM move_in_native_fences WHERE project_id=? AND conversation_id=?',params:[destination,conversation]},{sql:'INSERT INTO move_in_origins(project_id,target_kind,target_id,vendor,source_id,source_json,revision) VALUES(?,?,?,?,?,?,?)',params:[destination,'reply',id,value.source.vendor,value.source.id,JSON.stringify(value.source),revision]})
 return statements
}
/** Undo takes the reply out again. While it is still the conversation's latest
 * message, the conversation returns to its previous revision and latest message;
 * a later native reply keeps its place. */
function replyRemove(destination:string,id:string):D1Sql[]{
 const conversation="(SELECT json_extract(source_json,'$.conversation') FROM move_in_origins WHERE project_id=? AND target_kind='reply' AND target_id=?)"
 return [
  {sql:`INSERT INTO move_in_native_fences(project_id,conversation_id) SELECT ?,${conversation}`,params:[destination,destination,id]},
  {sql:`UPDATE conversations SET revision=revision-1,last_message_id=(SELECT m.id FROM messages m WHERE m.project_id=?1 AND m.conversation_id=conversations.id AND m.id<>?2 ORDER BY m.revision DESC LIMIT 1) WHERE project_id=?1 AND id=(SELECT json_extract(source_json,'$.conversation') FROM move_in_origins WHERE project_id=?1 AND target_kind='reply' AND target_id=?2) AND last_message_id=?2 AND revision=(SELECT revision FROM messages WHERE project_id=?1 AND id=?2)`,params:[destination,id]},
  ...[...definitions('reply')].filter(t=>!t.nativeOnly).reverse().map(t=>({sql:`DELETE FROM ${t.name} WHERE ${where(t)}`,params:params(t,destination,id)})),
  {sql:`DELETE FROM move_in_native_fences WHERE project_id=? AND conversation_id=${conversation}`,params:[destination,destination,id]},
  {sql:'DELETE FROM move_in_origins WHERE project_id=? AND target_kind=? AND target_id=?',params:[destination,'reply',id]}]
}

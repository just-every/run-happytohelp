import type {Env} from '../../platform/env'
import {contactWritableSql} from '../../platform/contact-state'
import {noteMediaData} from '../collaboration/note-media'
import {mailboxProofSql} from '../identity/mailbox'
import {answerMailSql} from '../integrations/mail-holds'
import {hasSuppliedAttachmentSchema} from '../move-in/attachment-schema'
import {macroAttachmentAvailableSql} from '../macros/attachments'
import {contactAvailableSql} from './contact-privacy'
import {transcriptFilesSql} from './public-files'

/** Conversations as a company takes them to another support service: everything said, when, by whom and whether a
 * customer saw it. What an import brought from elsewhere says so, because the other service may still hold it. */
export interface TakeOutFilter {after:string;limit:number;since:number;customerWrote:boolean}
/** A page also ends here, so that a few long conversations do not make an answer nobody can read. One always fits. */
const pageCharacters=500_000

const here="NOT EXISTS(SELECT 1 FROM move_in_message_sources s WHERE s.message_id=m.id)"
const automatic='EXISTS(SELECT 1 FROM inbound_emails ie WHERE ie.project_id=m.project_id AND ie.conversation_id=m.conversation_id AND ie.automatic=1 AND (ie.message_id=m.id OR ie.local_id=m.local_id))'
/** Somebody chose the status here. An import and an automatic step do not count. */
const statusChangedSql=`(SELECT max(h.at) FROM ticket_history h WHERE h.project_id=c.project_id AND h.conversation_id=c.id AND h.actor_type<>'system'
 AND json_extract(h.changes_json,'$.status_category.from') IS NOT json_extract(h.changes_json,'$.status_category.to'))`
const customerWroteSql=`(EXISTS(SELECT 1 FROM messages m WHERE m.project_id=c.project_id AND m.conversation_id=c.id AND m.actor_role='contact' AND m.erased_at IS NULL AND m.created_at>=? AND ${here} AND NOT ${automatic})
 OR c.ticket_source='email_review' AND c.created_at>=?)`
const workedHereSql=`(EXISTS(SELECT 1 FROM messages m WHERE m.project_id=c.project_id AND m.conversation_id=c.id AND m.created_at>=? AND ${here})
 OR EXISTS(SELECT 1 FROM conversation_notes n WHERE n.conversation_id=c.id AND n.created_at>=?)
 OR EXISTS(SELECT 1 FROM api_notes n WHERE n.conversation_id=c.id AND n.created_at>=?)
 OR ${statusChangedSql}>=?)`

/** The next conversations worked on here since a time, by id. The caller has checked that this person sees every ticket. */
export async function conversationsToTake(env:Env,projectId:string,{after,limit,since,customerWrote}:TakeOutFilter){
 const {results}=await env.DB.prepare(`SELECT c.id,(SELECT coalesce(sum(length(m.content)),0) FROM messages m WHERE m.project_id=c.project_id AND m.conversation_id=c.id) size FROM conversations c
  WHERE c.project_id=? AND c.id>? AND ${contactAvailableSql()} AND ${customerWrote?customerWroteSql:workedHereSql} ORDER BY c.id LIMIT ?`)
  .bind(projectId,after,...Array(customerWrote?2:4).fill(since),limit+1).all<{id:string;size:number}>()
 let size=0,count=0
 while(count<Math.min(limit,results.length)&&(!count||size+results[count].size<=pageCharacters))size+=results[count++].size
 return {ids:results.slice(0,count).map(row=>row.id),more:results.length>count}
}

interface Head {id:string;contact_id:string;subject:string;status:string;status_name:string|null;status_changed_at:number|null;priority:string;channel:string;created_at:number;updated_at:number;resolved_at:number|null
 merged_into:string|null;desk:string|null;requester:string|null;assigned:string|null;tags:string;others:string}
interface Line {conversation_id:string;id:string;private:number;at:number;text:string|null;role:string|null;user_name:string|null;user_email:string|null;person:string|null;source:string|null;agent_name:string|null;sponsor_name:string|null;automatic:number;mail:string|null}
type Kind='customer'|'staff'|'agent'|'ai'|'automatic'|'unknown'
export interface TakenAuthor {kind:Kind;name:string|null;email:string|null;id?:string;agent?:string}
export interface TakenFile {id:string;filename:string;content_type:string;size:number}

const iso=(at:number)=>new Date(at).toISOString()
/** Only for an answer whose mail has not left for everybody it was written to. */
const mailOf=(value:string)=>{
 const {state,tried_until,copies_left}=JSON.parse(value) as {state:'waiting'|'not_sent'|'unknown';tried_until?:number|null;copies_left?:number}
 return {state,...(tried_until?{tried_until:iso(tried_until)}:{}),...(copies_left?{copies_left}:{})}
}
const personSql=(id:string)=>`(SELECT json_object('id',ct.id,'name',ct.name,'email',nullif(trim(ct.email),'')) FROM contacts ct WHERE ct.id=${id} AND ct.project_id=c.project_id AND ${contactWritableSql('ct')})`
const headSql=`SELECT c.id,c.contact_id,c.subject,c.status_category status,(SELECT name FROM ticket_statuses st WHERE st.project_id=c.project_id AND st.id=c.status_id) status_name,${statusChangedSql} status_changed_at,
 c.priority,c.channel,c.created_at,c.updated_at,c.resolved_at,
 (SELECT target_id FROM conversation_merges g WHERE g.project_id=c.project_id AND g.source_id=c.id AND g.undone_at IS NULL) merged_into,
 (SELECT json_object('product',d.vendor,'ticket_id',d.source_id,'status_there',d.source_state) FROM move_in_conversations d WHERE d.project_id=c.project_id AND d.conversation_id=c.id AND d.source_id<>'') desk,
 (SELECT json_object('id',ct.id,'name',ct.name,'email',nullif(trim(ct.email),''),'address_proven',json(CASE WHEN ${mailboxProofSql('ct')} THEN 'true' ELSE 'false' END)) FROM contacts ct
  WHERE ct.id=coalesce(c.requester_id,c.contact_id) AND ct.project_id=c.project_id AND ${contactWritableSql('ct')}) requester,
 (SELECT json_object('name',u.name,'email',u.email) FROM users u WHERE u.id=c.assigned_to) assigned,
 (SELECT json_group_array(t.name) FROM (SELECT t.name FROM conversation_tags ct JOIN workspace_tags t ON t.project_id=ct.project_id AND t.id=ct.tag_id WHERE ct.conversation_id=c.id AND +ct.project_id=c.project_id ORDER BY t.name) t) tags,
 (SELECT json_group_array(json(p.person)) FROM (SELECT ${personSql('cp.contact_id')} person FROM conversation_participants cp WHERE cp.conversation_id=c.id AND cp.contact_id<>coalesce(c.requester_id,c.contact_id) ORDER BY cp.id) p WHERE p.person IS NOT NULL) others
 FROM json_each(?2) w CROSS JOIN conversations c ON c.id=w.value AND c.project_id=?1`
// Who wrote a message or note: the source's own author for one that was brought in, the agent and its sponsor for one an agent sent.
const linesSql=`SELECT m.conversation_id,m.id,0 private,m.created_at at,CASE WHEN m.erased_at IS NULL THEN m.content END text,m.actor_role role,u.name user_name,u.email user_email,
  CASE WHEN m.actor_role='contact' THEN ${personSql('m.actor_id')} END person,
  (SELECT json_object('product',coalesce((SELECT o.vendor FROM move_in_origins o WHERE o.project_id=m.project_id AND o.target_kind='message' AND o.target_id=m.id),(SELECT d.vendor FROM move_in_conversations d WHERE d.conversation_id=m.conversation_id)),'id',s.source_id,'author',json(s.author_json)) FROM move_in_message_sources s WHERE s.message_id=m.id) source,
  op.agent_name,op.sponsor_name,${automatic} automatic,CASE WHEN m.actor_role NOT IN ('contact','system') AND ${here} THEN ${answerMailSql('m.id')} END mail,m.revision place
  FROM json_each(?2) w CROSS JOIN conversations c ON c.id=w.value AND c.project_id=?1 CROSS JOIN messages m ON m.conversation_id=c.id AND m.project_id=c.project_id
  LEFT JOIN users u ON u.id=m.actor_id AND m.actor_role IN ('owner','admin','operator')
  LEFT JOIN message_authorship a ON a.message_id=m.id AND a.project_id=m.project_id AND a.source_kind='business-agent'
  LEFT JOIN h2h_agent_operations op ON op.id=a.source_id AND op.project_id=m.project_id
 UNION ALL SELECT n.conversation_id,n.id,1,n.created_at,n.content,'operator',u.name,u.email,NULL,NULL,op.agent_name,op.sponsor_name,0,NULL,0
  FROM json_each(?2) w CROSS JOIN conversation_notes n ON n.conversation_id=w.value LEFT JOIN users u ON u.id=n.user_id
  LEFT JOIN h2h_agent_operations op ON op.project_id=?1 AND op.target_type='conversation' AND op.target_id=n.conversation_id AND json_extract(op.result_json,'$.note_id')=n.id
 UNION ALL SELECT n.conversation_id,n.id,1,n.created_at,n.content,'operator',n.name,NULL,NULL,NULL,NULL,NULL,0,NULL,0 FROM json_each(?2) w CROSS JOIN api_notes n ON n.conversation_id=w.value
 UNION ALL SELECT n.conversation_id,n.id,1,n.created_at,n.content,'operator',NULL,NULL,NULL,
  json_object('product',coalesce((SELECT o.vendor FROM move_in_origins o WHERE o.project_id=n.project_id AND o.target_kind='reply' AND o.target_id=n.id),(SELECT d.vendor FROM move_in_conversations d WHERE d.conversation_id=n.conversation_id)),
   'id',(SELECT o.source_id FROM move_in_origins o WHERE o.project_id=n.project_id AND o.target_kind='reply' AND o.target_id=n.id),'author',json(n.author_json)),NULL,NULL,0,NULL,0
  FROM json_each(?2) w CROSS JOIN move_in_notes n ON n.conversation_id=w.value AND n.project_id=?1
 ORDER BY 1,4,private,place,2`

function authorOf(line:Line,source:{author?:{name?:string;email?:string;role?:string}}|null):TakenAuthor{
 const person=line.person?JSON.parse(line.person) as {id:string;name:string|null;email:string|null}:null
 if(line.role==='contact')return {kind:line.automatic?'automatic':'customer',id:person?.id,name:person?.name??null,email:person?.email??null}
 if(source)return {kind:'staff',name:source.author?.name??null,email:source.author?.email??null}
 if(line.role==='ai')return {kind:'ai',name:null,email:null}
 if(line.role==='system')return {kind:'automatic',name:null,email:null}
 const user={name:line.user_name,email:line.user_email}
 return line.agent_name?{kind:'agent',...user,agent:line.agent_name}:{kind:user.name||user.email?'staff':'unknown',...user}
}

export async function takenConversations(env:Env,projectId:string,ids:string[]){
 const wanted=JSON.stringify(ids)
 const [heads,lines,files]=await Promise.all([
  env.DB.prepare(headSql).bind(projectId,wanted).all<Head>(),
  env.DB.prepare(linesSql).bind(projectId,wanted).all<Line>(),
  env.DB.prepare(`${transcriptFilesSql} AND f.project_id=? AND f.conversation_id IN (SELECT value FROM json_each(?)) ORDER BY f.created_at,f.id`).bind(projectId,wanted).all<TakenFile&{message_id:string}>(),
 ])
 const noteFiles=await noteMediaData(env,projectId,lines.results.filter(line=>line.private).map(line=>line.id))
 const filesOf=(line:Line):TakenFile[]=>line.private?(noteFiles.get(line.id)??[]).map(({id,filename,content_type,size})=>({id,filename,content_type,size}) as TakenFile)
  :line.text===null?[]:files.results.filter(file=>file.message_id===line.id).map(({id,filename,content_type,size})=>({id,filename,content_type,size}))
 const byId=new Map(heads.results.map(head=>[head.id,head]))
 return ids.flatMap(id=>{
  const head=byId.get(id)
  if(!head)return []
  const {contact_id,desk,requester,assigned,tags,others,created_at,updated_at,resolved_at,status_changed_at,...rest}=head
  return [{contact_id,conversation:{...rest,mark:'happytohelp:'+id,came_from:desk?JSON.parse(desk) as object:null,
   requester:requester?JSON.parse(requester) as object:null,assigned_to:assigned?JSON.parse(assigned) as object:null,also_in_it:JSON.parse(others) as object[],tags:JSON.parse(tags) as string[],
   created_at:iso(created_at),updated_at:iso(updated_at),solved_at:resolved_at===null?null:iso(resolved_at),status_changed_here_at:status_changed_at===null?null:iso(status_changed_at),
   messages:lines.results.filter(line=>line.conversation_id===id).map(line=>{
    const source=line.source?JSON.parse(line.source) as {product:string|null;id:string|null;author?:object}:null
    return {id:line.id,written_at:iso(line.at),private:line.private===1,author:authorOf(line,source),text:line.text,...(line.text===null?{erased:true}:{}),...(line.mail?{mail:mailOf(line.mail)}:{}),brought_from:source?.product?{product:source.product,id:source.id}:null,files:filesOf(line)}
   })}}]
 })
}

/** The bytes of one file that belongs to a message or note of this conversation. */
export async function takenFile(env:Env,projectId:string,conversationId:string,fileId:string,offset:number,length:number){
 const row=await env.DB.prepare(`SELECT media.object_key,media.filename,media.content_type FROM media JOIN conversations c ON c.id=media.conversation_id AND c.project_id=media.project_id
  WHERE media.id=? AND media.conversation_id=? AND media.project_id=? AND ${contactAvailableSql()} AND ${macroAttachmentAvailableSql()}
  AND (EXISTS(SELECT 1 FROM messages m WHERE m.id=media.message_id AND m.erased_at IS NULL) OR EXISTS(SELECT 1 FROM conversation_note_media n WHERE n.media_id=media.id) OR EXISTS(SELECT 1 FROM api_note_media n WHERE n.media_id=media.id)
   OR EXISTS(SELECT 1 FROM move_in_note_media n WHERE n.media_id=media.id) OR EXISTS(SELECT 1 FROM move_in_attachment_bytes n WHERE n.media_id=media.id AND n.note_id IS NOT NULL))`).bind(fileId,conversationId,projectId).first<{object_key:string;filename:string;content_type:string}>()
 if(!row)return null
 const supplied=await hasSuppliedAttachmentSchema(env)?await env.DB.prepare('SELECT base64 FROM move_in_attachment_bytes WHERE media_id=? AND project_id=? AND conversation_id=?').bind(fileId,projectId,conversationId).first<{base64:string}>():null
 const file={filename:row.filename,content_type:row.content_type}
 if(supplied){const bytes=Buffer.from(supplied.base64,'base64');return {...file,size:bytes.length,bytes:bytes.subarray(offset,offset+length)}}
 const head=await env.FILES.head(row.object_key)
 if(!head)return null
 if(offset>=head.size)return {...file,size:head.size,bytes:Buffer.alloc(0)}
 const part=await env.FILES.get(row.object_key,{range:{offset,length:Math.min(length,head.size-offset)}})
 return part&&{...file,size:head.size,bytes:Buffer.from(await part.arrayBuffer())}
}

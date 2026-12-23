import type {Env} from '../../../platform/env'
import {ticketScopeSql} from '../../access/ticket-scope'
import {contactAvailableSql} from '../../conversations/contact-privacy'
import {doNotWriteSql} from '../../customers/do-not-write'
import type {OldConversation,OldEvent} from './replay'

/** An older ticket that was still open can take a new mail in. Tickets nobody wrote in for longer than this are not looked at. */
const lead=30*86400000,most=1500
interface Row {id:string;subject:string|null;channel:string;email:string|null;marked:number;blocked:number;merged:number;status:OldConversation['status'];changed_at:number|null;vendor_state:string;people:string}

/** The imported conversations this member may read in which a customer wrote since a moment, each with all its messages and
 * the times of its private notes. `cut` when there are too many to go through. */
export async function oldConversations(env:Env,projectId:string,userId:string,since:number):Promise<{conversations:OldConversation[];cut:boolean}>{
 const chosen=`chosen AS MATERIALIZED (SELECT c.id FROM conversations c WHERE c.project_id=?1 AND ${ticketScopeSql('?2')} AND ${contactAvailableSql()} AND c.id IN (SELECT i.conversation_id FROM move_in_conversations i WHERE i.project_id=?1
  AND i.conversation_id IN (SELECT m.conversation_id FROM messages m INDEXED BY switch_on_messages WHERE m.project_id=?1 AND m.actor_role='contact' AND m.created_at>=?3)) ORDER BY c.updated_at DESC,c.id LIMIT ${most+1})`
 const args=[projectId,userId,since-lead]
 const [heads,messages,notes]=await env.DB.batch<any>([
  env.DB.prepare(`WITH ${chosen} SELECT c.id,c.subject,c.channel,lower(ct.email) email,${doNotWriteSql('ct')} marked,coalesce(json_extract(ct.metadata_json,'$.is_blocked'),0)=1 blocked,
   EXISTS(SELECT 1 FROM conversation_tags t JOIN workspace_tags w ON w.id=t.tag_id WHERE t.conversation_id=c.id AND w.normalized_name='closed_by_merge') merged,
   c.status_category status,coalesce(c.resolved_at,c.updated_at) changed_at,i.source_state vendor_state,
   (SELECT json_group_array(lower(person.email)) FROM conversation_participants cp JOIN contacts person ON person.id=cp.contact_id WHERE cp.conversation_id=c.id AND person.email IS NOT NULL) people
   FROM chosen JOIN conversations c ON c.id=chosen.id JOIN move_in_conversations i ON i.conversation_id=c.id JOIN contacts ct ON ct.id=c.contact_id`).bind(...args),
  env.DB.prepare(`WITH ${chosen} SELECT m.conversation_id,m.id,m.created_at at,CASE WHEN m.actor_role='contact' THEN 'customer' ELSE 'answer' END kind,CASE WHEN m.actor_role='contact' THEN substr(m.content,1,20000) ELSE '' END text,
   CASE WHEN m.actor_role='contact' THEN (SELECT lower(writer.email) FROM contacts writer WHERE writer.id=m.actor_id) ELSE (SELECT coalesce((SELECT u.name FROM memberships mine JOIN users u ON u.id=mine.user_id WHERE mine.project_id=?1 AND lower(u.email)=lower(json_extract(src.author_json,'$.email'))),json_extract(src.author_json,'$.name')) FROM move_in_message_sources src WHERE src.message_id=m.id) END "by",
   EXISTS(SELECT 1 FROM media f WHERE f.message_id=m.id) files FROM chosen JOIN messages m ON m.conversation_id=chosen.id WHERE m.actor_role<>'system' AND m.erased_at IS NULL ORDER BY m.created_at,m.revision`).bind(...args),
  env.DB.prepare(`WITH ${chosen} SELECT n.conversation_id,n.id,n.created_at at,'note' kind,'' text,NULL "by",0 files FROM chosen JOIN move_in_notes n ON n.conversation_id=chosen.id WHERE n.project_id=?1`).bind(...args),
 ])
 const events=new Map<string,OldEvent[]>()
 for(const {conversation_id,...event} of [...messages.results,...notes.results]){
  const list=events.get(conversation_id)
  if(list)list.push({...event,files:!!event.files});else events.set(conversation_id,[{...event,files:!!event.files}])
 }
 return {cut:heads.results.length>most,conversations:(heads.results as Row[]).slice(0,most).map(row=>({...row,subject:row.subject??'',marked:!!row.marked,blocked:!!row.blocked,merged:!!row.merged,people:JSON.parse(row.people),
  events:(events.get(row.id)??[]).sort((a,b)=>a.at-b.at)}))}
}

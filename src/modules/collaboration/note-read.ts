import type {Env} from '../../platform/env'

/** Whether an agent has put a newer note in the place of note `n`. The first two parameters are the ticket and its workspace. */
export const replacedNoteSql=`EXISTS(SELECT 1 FROM h2h_agent_operations later JOIN conversation_notes newer ON newer.id=json_extract(later.result_json,'$.note_id')
 WHERE later.project_id=?2 AND later.target_type='conversation' AND later.target_id=?1 AND json_extract(later.result_json,'$.replaces')=n.id)`

/** The team's private notes on one ticket, newest first, from every door that writes them.
 * The caller has checked the ticket. Nothing here belongs in anything a customer can see. */
export async function privateNotes(env:Env,projectId:string,conversationId:string,limit:number){
 const {results}=await env.DB.prepare(`SELECT n.id,n.author,n.content,n.created_at,n.replaced FROM (
   SELECT n.id,coalesce((SELECT op.agent_name||' for '||op.sponsor_name FROM h2h_agent_operations op WHERE op.project_id=?2 AND json_extract(op.result_json,'$.note_id')=n.id),u.name) author,n.content,n.created_at,${replacedNoteSql} replaced
    FROM conversation_notes n JOIN users u ON u.id=n.user_id WHERE n.conversation_id=?1
   UNION ALL SELECT id,name,content,created_at,0 FROM api_notes WHERE conversation_id=?1
   UNION ALL SELECT id,json_extract(author_json,'$.name'),content,created_at,0 FROM move_in_notes WHERE conversation_id=?1 AND project_id=?2) n
  JOIN conversations c ON c.id=?1 AND c.project_id=?2 ORDER BY n.created_at DESC,n.id LIMIT ?3`).bind(conversationId,projectId,limit+1).all<{id:string;author:string|null;content:string;created_at:number;replaced:number}>()
 return {notes:results.slice(0,limit).map(({replaced,...note})=>replaced?{...note,replaced:true}:note),more:results.length>limit}
}

import {HTTPException} from 'hono/http-exception'
import {hashToken} from '../../platform/auth'
import type {Actor,Env} from '../../platform/env'
import type {SqlGuard} from '../../platform/integration-authority'

// Keep the complete set independent of the display page. Source and id distinguish identical
// notes, and the words matter even when an update preserves both id and creation time.
// Names can change independently of note bodies. Cover both the native fallback and the
// operation supplying sponsored attribution and replacement links. Only the digest leaves
// the Worker, including for a reader whose grant does not allow private text.
const entries=`WITH ticket AS (SELECT id,project_id FROM conversations WHERE project_id=? AND id=?),
 entries(item) AS (
 SELECT json_array('native',n.id,n.user_id,u.name,n.created_at,n.content) FROM ticket t JOIN conversation_notes n ON n.conversation_id=t.id LEFT JOIN users u ON u.id=n.user_id
 UNION ALL SELECT json_array('api',n.id,n.user_id,n.name,n.created_at,n.content) FROM ticket t JOIN api_notes n ON n.conversation_id=t.id
 UNION ALL SELECT json_array('import',n.id,n.author_json,n.created_at,n.content) FROM ticket t JOIN move_in_notes n ON n.project_id=t.project_id AND n.conversation_id=t.id
 UNION ALL SELECT json_array('operation',op.id,n.id,op.tool,op.agent_id,op.agent_name,op.sponsor_id,op.sponsor_name,json_extract(op.result_json,'$.replaces')) FROM ticket t
 JOIN h2h_agent_operations op ON op.project_id=t.project_id AND op.target_type='conversation' AND op.target_id=t.id
 JOIN conversation_notes n ON n.id=json_extract(op.result_json,'$.note_id'))`

export const noteSnapshot=(env:Env,actor:Actor,id:string)=>env.DB.prepare(entries+' SELECT item FROM entries ORDER BY item').bind(actor.projectId,id)
type Entry={item:string}
export const notesRevision=(actor:Actor,id:string,rows:Entry[])=>hashToken(JSON.stringify([actor.projectId,id,actor.id,rows.map(row=>row.item)]))
export async function readNotesRevision(env:Env,actor:Actor,id:string){
 return notesRevision(actor,id,(await noteSnapshot(env,actor,id).all<Entry>()).results)
}

/** Bind the caller's read before the mailbox round trip. D1 compares the very same entries
 * inside the INSERT. The count plus set difference is exact because each entry has a unique
 * source and primary key. No database hash function or timestamp ordering is assumed. */
export async function noteGuard(env:Env,actor:Actor,id:string,revision:string|undefined):Promise<SqlGuard>{
 const params=[actor.projectId,id]
 // Legacy drafts assert an empty history. They never inherit the current revision.
 if(revision===undefined)return {sql:entries+' SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM entries)',params}
 const {results}=await noteSnapshot(env,actor,id).all<Entry>()
 if(await notesRevision(actor,id,results)!==revision)throw new HTTPException(409)
 // Bound each JSON binding separately, even when a long history exceeds D1's row size.
 const chunks:string[]=[]
 let items:string[]=[],size=0
 for(const {item} of results){
  if(size+item.length>200000&&items.length){chunks.push(JSON.stringify(items));items=[];size=0}
  items.push(item);size+=item.length
 }
 chunks.push(JSON.stringify(items))
 const expected=chunks.map(()=>'SELECT value FROM json_each(?)').join(' UNION ALL ')
 return {sql:`${entries}, expected(item) AS (${expected}) SELECT 1 WHERE (SELECT count(*) FROM entries)=?
  AND NOT EXISTS(SELECT item FROM entries EXCEPT SELECT item FROM expected)`,params:[...params,...chunks,results.length]}
}

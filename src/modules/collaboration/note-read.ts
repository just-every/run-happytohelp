import {noteSnapshot,notesRevision} from './note-revision'
import type {Actor,Env} from '../../platform/env'

/** Whether an agent has put a newer note in the place of note `n`. Shared by the display and the replacement guard. */
export const replacedNote=(project:string,ticket:string)=>`EXISTS(SELECT 1 FROM h2h_agent_operations later JOIN conversation_notes newer ON newer.id=json_extract(later.result_json,'$.note_id')
 WHERE later.project_id=${project} AND later.target_type='conversation' AND later.target_id=${ticket} AND json_extract(later.result_json,'$.replaces')=n.id)`
export const replacedNoteSql=replacedNote('?2','?1')

export type NotePosition={created_at:number;id:string;origin:'native'|'api'|'move_in'}
type Note=NotePosition&{author:string|null;content:string;replaced:number}

/** The caller has checked the ticket. Page keys first, then resolve the visible
 * notes. Read the full revision in the same D1 transaction as this page. */
export async function privateNotes(env:Env,actor:Actor,conversationId:string,limit:number,after?:NotePosition){
 const page=env.DB.prepare(`WITH page AS MATERIALIZED (
   SELECT id,created_at,origin FROM (
    SELECT id,created_at,'native' origin FROM conversation_notes WHERE conversation_id=?1
    UNION ALL SELECT id,created_at,'api' FROM api_notes WHERE conversation_id=?1
    UNION ALL SELECT id,created_at,'move_in' FROM move_in_notes WHERE conversation_id=?1 AND project_id=?2
   ) WHERE ?4 IS NULL OR created_at<?4 OR (created_at=?4 AND (id,origin)>(?5,?6))
   ORDER BY created_at DESC,id,origin LIMIT ?3
  )
  SELECT p.id,p.created_at,p.origin,coalesce(n.content,a.content,m.content) content,
   CASE p.origin WHEN 'api' THEN a.name WHEN 'move_in' THEN json_extract(m.author_json,'$.name')
    ELSE coalesce((SELECT op.agent_name||' for '||op.sponsor_name FROM h2h_agent_operations op WHERE op.project_id=?2
     AND op.target_type='conversation' AND op.target_id=?1 AND json_extract(op.result_json,'$.note_id')=n.id ORDER BY op.id LIMIT 1),u.name) END author,
   CASE WHEN p.origin='native' THEN ${replacedNoteSql} ELSE 0 END replaced
  FROM page p JOIN conversations c ON c.id=?1 AND c.project_id=?2
  LEFT JOIN conversation_notes n ON p.origin='native' AND n.id=p.id
  LEFT JOIN users u ON u.id=n.user_id
  LEFT JOIN api_notes a ON p.origin='api' AND a.id=p.id
  LEFT JOIN move_in_notes m ON p.origin='move_in' AND m.id=p.id
  ORDER BY p.created_at DESC,p.id,p.origin`).bind(conversationId,actor.projectId,limit+1,after?.created_at??null,after?.id??null,after?.origin??null)
 const [visible,snapshot]=await env.DB.batch([page,noteSnapshot(env,actor,conversationId)])
 const results=visible!.results as Note[]
 const notes_revision=await notesRevision(actor,conversationId,snapshot!.results as {item:string}[])
 return {notes_revision,notes:results.slice(0,limit).map(({replaced,...note})=>replaced?{...note,replaced:true}:note),more:results.length>limit}
}

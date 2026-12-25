import type {Env} from '../../platform/env'

/** A file that waits for its mail. Its bytes are written once, under an id nobody has used before, so an id names one content. */
export interface AgentFile {id:string;project_id:string;added_by:string;agent_id:string;contact_id:string|null;email:string|null;object_key:string
 filename:string;content_type:string;size:number;sha256:string;created_at:number;uploaded_at:number|null;expires_at:number}

/** How long a file waits for its bytes, and then for a request that names it. While a request waits for the owner it stays. */
export const fileWaits=24*3600000
/** So many can wait at once. A batch of bills fits many times over. */
export const maxWaiting=300
export const agentFileKey=(projectId:string,id:string)=>`agent-files/${projectId}/${id}`

export async function agentFiles(env:Env,projectId:string,ids:readonly string[]):Promise<AgentFile[]>{
 if(!ids.length)return []
 return (await env.DB.prepare('SELECT * FROM agent_files WHERE project_id=? AND id IN (SELECT value FROM json_each(?)) ORDER BY id').bind(projectId,JSON.stringify(ids)).all<AgentFile>()).results
}

/** In the commit of a message: its files become files of that message, all of them or the message is not stored. */
export function sendAgentFiles(env:Env,projectId:string,ids:readonly string[],messageId:string,conversationId:string,now:number){
 if(!ids.length)return []
 const list=JSON.stringify(ids),stored='EXISTS(SELECT 1 FROM messages WHERE id=?)'
 return [
  env.DB.prepare(`INSERT INTO media(id,project_id,conversation_id,uploaded_by,object_key,filename,content_type,size,message_id,created_at)
   SELECT id,project_id,?,added_by,object_key,filename,content_type,size,?,? FROM agent_files WHERE project_id=? AND id IN (SELECT value FROM json_each(?)) AND uploaded_at IS NOT NULL AND ${stored}`)
   .bind(conversationId,messageId,now,projectId,list,messageId),
  env.DB.prepare(`INSERT INTO ik_d1_assertions(ok) SELECT 0 WHERE ${stored} AND (SELECT count(*) FROM media WHERE message_id=? AND id IN (SELECT value FROM json_each(?)))<>?`).bind(messageId,messageId,list,ids.length),
  env.DB.prepare('DELETE FROM agent_files WHERE project_id=? AND id IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM media WHERE media.id=agent_files.id)').bind(projectId,list),
 ]
}

/** What never left goes. A file of a request that still waits for the owner is kept a day longer each time. */
export async function sweepAgentFiles(env:Env){
 const now=Date.now(),ended='SELECT id FROM agent_files WHERE expires_at<=?1 ORDER BY expires_at LIMIT 25'
 const asked=`EXISTS(SELECT 1 FROM agent_door_approvals WHERE state IN ('pending','executing') AND json_extract(saved,'$.expires_at')>?2 AND instr(saved,agent_files.id)>0)`
 await env.DB.batch([
  env.DB.prepare(`UPDATE agent_files SET expires_at=?3 WHERE id IN (${ended}) AND ${asked}`).bind(now,new Date(now).toISOString(),now+fileWaits),
  // More of them may have ended than were just kept, so this asks again.
  env.DB.prepare(`DELETE FROM agent_files WHERE id IN (${ended}) AND NOT ${asked}`).bind(now,new Date(now).toISOString()),
 ])
}

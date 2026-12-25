import type {Env} from '../../../platform/env'
import {likeness,sameWords} from '../../../modules/outside-desk/words'
import {byPerson} from './refused'
import type {Correction} from './known'
import {refusedWords} from './words'

const keptFor=90*86400000
/** Beside a draft an agent saves here: its own words, so that what a person made of them can be told from them later. */
export const draftWords=(env:Env,projectId:string,conversationId:string,draftId:string,content:string,now:number)=>[
 env.DB.prepare('DELETE FROM agent_draft_words WHERE project_id=? AND saved_at<?').bind(projectId,now-keptFor),
 env.DB.prepare(`INSERT INTO agent_draft_words(id,project_id,conversation_id,content,saved_at) SELECT ?1,?2,?3,?4,?5 WHERE EXISTS(SELECT 1 FROM macro_drafts WHERE project_id=?2 AND conversation_id=?3 AND draft_id=?1)
  ON CONFLICT(project_id,conversation_id) DO UPDATE SET id=excluded.id,content=excluded.content,saved_at=excluded.saved_at`).bind(draftId,projectId,conversationId,content,now),
]
/** Drafts of an agent on tickets here after which a person sent other words. They may correct it or only fit that customer, so they are
 * shown to the agent and stop nothing by themselves. */
export async function changedDrafts(env:Env,projectId:string):Promise<Correction[]>{
 const {results}=await env.DB.prepare(`SELECT d.id,d.conversation_id ticket,d.content,c.contact_id contact,m.content sent,m.created_at at,m.actor_role role FROM agent_draft_words d
   JOIN conversations c ON c.id=d.conversation_id AND c.project_id=d.project_id
   JOIN messages m ON m.id=(SELECT next.id FROM messages next WHERE next.project_id=d.project_id AND next.conversation_id=d.conversation_id AND next.actor_role IN ('owner','admin','operator') AND next.created_at>=d.saved_at ORDER BY next.revision LIMIT 1)
  WHERE d.project_id=? AND ${byPerson('m')} ORDER BY m.created_at DESC LIMIT 20`).bind(projectId).all<{id:string;ticket:string;content:string;contact:string;sent:string;at:number;role:string}>()
 return results.filter(row=>!sameWords(row.content,row.sent)).map(row=>({id:row.id,at:row.at,by:row.role==='owner'?'owner':'teammate',how:likeness(row.content,row.sent)>=.5?'changed':'own_words',place:'here',ticket:row.ticket,number:null,
  wrote:row.content,note:null,sent:row.sent,says:null,wrong:refusedWords(row.content,row.sent),older:[],only:false,people:[row.contact],stops:false}))
}

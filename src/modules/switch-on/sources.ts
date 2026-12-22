import type {Actor,Env} from '../../platform/env'
import {memberAccess} from '../access/gate'
import {draftSources} from '../draft-sources/read'
import {readableTurnSql} from './turns-sql'

/** The reply the manager would have sent, beside the records as this member may read them. The conversation counts up
 * to the message it answers: what somebody wrote afterwards was not there to answer from. */
export async function proposalSources(env:Env,actor:Actor,messageId:string){
 const turn=await env.DB.prepare(`SELECT m.conversation_id,m.revision,m.created_at,s.reply,s.proposed_at FROM conversations c JOIN messages m ON m.id=?3 JOIN switch_on_turns s ON s.message_id=m.id
  WHERE ${readableTurnSql('?1','?2')} AND s.would IS NOT NULL`).bind(actor.projectId,actor.id,messageId).first<{conversation_id:string;revision:number;created_at:number;reply:string;proposed_at:number}>()
 if(!turn)return null
 const access=await memberAccess(env.DB,actor.projectId,actor.id),articles=!!access&&(access.permissions.has('knowledge.read')||access.permissions.has('knowledge.edit'))
 return draftSources(env,{projectId:actor.projectId,userId:actor.id,role:actor.role,sees:{facts:true,messages:true,customer_details:true,articles}},
  {conversationId:turn.conversation_id,upTo:{revision:turn.revision,at:turn.created_at}},turn.reply,turn.proposed_at)
}

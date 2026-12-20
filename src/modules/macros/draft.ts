import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {ticketAuthority,type TicketAuthority} from '../tickets/model'
import {macroAttachmentAvailableSql} from './attachments'
import {readMacro} from './store'
import {assertMacroFieldsReadable} from './read-access'

/** Only the named use's draft goes: a newer macro applied meanwhile stays. */
export async function discardDraft(env:Env,actor:Actor,conversationId:string,usageId:unknown,authority:TicketAuthority){
 if(typeof usageId!=='string'||!usageId||usageId.length>200)throw new HTTPException(400,{message:'Choose the saved reply draft to discard'})
 const guard=await ticketAuthority(env,actor,authority,'conversations.reply',conversationId)
 const result=await env.DB.prepare(`DELETE FROM macro_drafts WHERE project_id=? AND conversation_id=? AND actor_id=? AND coalesce(draft_id,usage_id)=? AND EXISTS(${guard.sql})`).bind(actor.projectId,conversationId,actor.id,usageId,...guard.params).run()
 return result.meta.changes>0
}
// Hidden slots remain occupied, including during pre-policy classification.
async function draftSlot(env:Env,actor:Actor,conversationId:string,brandId:string){
 const row=await env.DB.prepare(`SELECT d.*,EXISTS(SELECT 1 FROM h2h_agent_operations op WHERE op.project_id=d.project_id AND op.target_type='conversation'
  AND op.target_id=d.conversation_id AND op.sponsor_id=d.actor_id AND op.tool IN ('happytohelp.drafts.prepare','happytohelp.drafts.write')
  AND json_extract(op.result_json,'$.draft_id')=coalesce(d.draft_id,d.usage_id)) prepared_by_job
  FROM macro_drafts d WHERE d.project_id=? AND d.conversation_id=? AND d.actor_id=?`).bind(actor.projectId,conversationId,actor.id).first<any>()
 if(!row)return null
 if(row.usage_id){
  try{
   const usage=await env.DB.prepare('SELECT macro_id,version FROM macro_usage WHERE id=? AND actor_id=? AND project_id=?').bind(row.usage_id,actor.id,actor.projectId).first<any>()
   if(!usage)throw new HTTPException(404)
   await readMacro(env,actor,usage.macro_id,brandId)
   const definition=await env.DB.prepare('SELECT content,actions_json FROM macro_versions WHERE macro_id=? AND version=? AND project_id=?').bind(usage.macro_id,usage.version,actor.projectId).first<any>()
   if(!definition)throw new HTTPException(404)
   await assertMacroFieldsReadable(env,actor,definition)
  }catch(error){
   if(!(error instanceof HTTPException)||![403,404].includes(error.status))throw error
   return 'hidden'
  }
 }
 return row
}

export async function replaceableDraft(env:Env,actor:Actor,conversationId:string,brandId:string){
 const row=await draftSlot(env,actor,conversationId,brandId)
 if(row==='hidden')throw new HTTPException(409,{message:'The current draft is unavailable for replacement.'})
 return row?.draft_id??row?.usage_id??null
}

export async function readDraft(env:Env,actor:Actor,conversationId:string,brandId:string){
 const row=await draftSlot(env,actor,conversationId,brandId)
 if(!row||row==='hidden')return null
 const media=(await env.DB.prepare(`SELECT media.id,media.filename,media.content_type,media.size FROM media WHERE media.project_id=? AND media.conversation_id=? AND media.uploaded_by=? AND media.id IN(SELECT value FROM json_each(?)) AND ${macroAttachmentAvailableSql()}`).bind(actor.projectId,conversationId,actor.id,row.media_ids_json).all<any>()).results
 return {...(row.prepared_by_job?{prepared_by_job:true}:{}),content:row.content,reply_type:row.reply_type,unresolved:JSON.parse(row.unresolved_json),media_ids:media.map(m=>m.id),media,usage_id:row.draft_id??row.usage_id}
}

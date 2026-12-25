import type {Actor,Env} from '../../platform/env'
import {isUnansweredInboundEmail} from '../integrations/inbound-origin'
import {asksForNoMoreMail} from '../customers/asks-no-mail'
import {mayMailAnswer} from './customer-message'
import {humanReview} from './generation-finalization'
import {requestGeneration,type Generation} from './repository'
import {AiReplyModeRefused,stoppedWork,type AiReplyMode} from './reply-mode'

/** What Stop or Pause of the agents held back and Resume takes up: `at`, when the first stop began that is not fully
 * taken up yet, and `resumed`, when the agents went on. It stands in `project_settings.$.ai_reply_takeup` until done. */
export interface TakeUp {at:number;resumed:number}
const page=10
/** Work that ended with nothing written: cut by the stop, or dropped since because the settings or what is known of the
 * customer changed under it, as every answer is. */
const unwritten=`(g.state='cancelled' AND g.error='${stoppedWork}' OR g.state='superseded' AND g.error IS NOT '${humanReview}'
 AND g.source_context_revision IS NOT (SELECT revision FROM context_subjects WHERE project_id=c.project_id AND subject_id=c.contact_id))`
const cut=(kind:string)=>`g.project_id=c.project_id AND g.conversation_id=c.id AND g.kind='${kind}' AND ${unwritten} AND g.updated_at>=?`
/** Any other answer that was asked for in this turn stays the only one. */
const askedAlready=(kind:string)=>`SELECT 1 FROM ai_generations g WHERE g.project_id=c.project_id AND g.conversation_id=c.id AND g.kind='${kind}' AND g.source_revision>=m.revision AND NOT ${unwritten}`

/** One page of the chats and mails the assistant has whose customer still waits: no person answered, not solved, and the
 * customer's last word came during the stop, or lost its answer, or the assistant was put on it meanwhile. An away
 * message is no answer. Automatic answers it, Draft writes a draft for the team, both within the daily limits. The
 * request is named after the customer's message and the answer it lost, so repeating a page asks nothing twice. */
export async function takeUpWaiting(env:Env,projectId:string,mode:AiReplyMode,{at}:TakeUp,after:string):Promise<{next:string|null;failed:boolean}>{
 if(mode==='off')return {next:null,failed:false}
 const kind=mode==='auto'?'reply':'suggestions',cutSince=new Date(at).toISOString()
 const waiting=(await env.DB.prepare(`SELECT m.*,c.revision now_revision,(SELECT g.id FROM ai_generations g WHERE ${cut(kind)} AND g.source_revision>=m.revision ORDER BY g.rowid DESC LIMIT 1) cut_id
   FROM inbox_visitor_waiting w JOIN conversations c ON c.id=w.conversation_id AND c.project_id=w.project_id
   JOIN conversation_ai ca ON ca.conversation_id=c.id JOIN ai_profiles a ON a.id=ca.ai_id AND a.project_id=c.project_id AND a.is_enabled=1
   JOIN messages m ON m.id=(SELECT id FROM messages WHERE conversation_id=c.id AND actor_role<>'system' ORDER BY revision DESC LIMIT 1)
   WHERE w.project_id=? AND c.id>? AND c.assigned_to IS NULL AND c.resolved_at IS NULL AND m.actor_role='contact' AND m.actor_id=c.contact_id AND ${mayMailAnswer}
    AND (m.created_at>=? OR EXISTS(SELECT 1 FROM ai_generations g WHERE ${cut('reply')} AND g.source_revision>=m.revision)
     OR EXISTS(SELECT 1 FROM context_tracked_events e WHERE e.project_id=c.project_id AND e.subject_id=c.contact_id AND e.type='AGENT_ASSIGNED' AND e.created_at>=? AND json_extract(e.payload,'$.conversation_id')=c.id AND json_extract(e.payload,'$.is_ai')))
    AND NOT EXISTS(${askedAlready(kind)}) ORDER BY c.id LIMIT ${page}`)
  .bind(cutSince,projectId,after,at,cutSince,at).all<any>()).results
 let failed=false
 for(const message of waiting){
  if(asksForNoMoreMail(message.content)||await isUnansweredInboundEmail(env,projectId,message))continue
  const first=`${kind==='reply'?'reply':'draft'}:${message.id}`,id=message.cut_id?`${first}:after:${message.cut_id}`:first
  const actor:Actor={id:message.actor_id,contactId:message.actor_id,projectId,role:'contact'}
  try{await requestGeneration(env,{projectId,conversationId:message.conversation_id,actor,expectedRevision:message.now_revision,id,...(kind==='suggestions'?{kind}:{})},'record',{sql:'c.assigned_to IS NULL',params:[]})}
  catch(error){
   // The agents were stopped again, or the mode is another now: that decides, from the next job on.
   if(error instanceof AiReplyModeRefused)return {next:null,failed:true}
   failed=true;console.error('A waiting customer could not be taken up yet',message.conversation_id,error)
  }
 }
 return {next:waiting.length===page?waiting[page-1].conversation_id:null,failed}
}

/** The drafts teammates had asked for when the stop came go on, as long as nothing was written in their tickets since. */
export async function takeUpDrafts(env:Env,{at}:TakeUp,projectId:string){
 const rows=(await env.DB.prepare(`SELECT g.* FROM ai_generations g JOIN conversations c ON c.id=g.conversation_id AND c.project_id=g.project_id WHERE c.project_id=? AND ${cut('suggestions')}
   AND json_extract(g.actor_json,'$.role')<>'contact' AND c.revision=g.source_revision AND c.resolved_at IS NULL
   AND NOT EXISTS(SELECT 1 FROM ai_generations newer WHERE newer.project_id=g.project_id AND newer.conversation_id=g.conversation_id AND newer.kind='suggestions' AND newer.rowid>g.rowid) ORDER BY g.rowid LIMIT ${page}`)
  .bind(projectId,new Date(at).toISOString()).all<Generation>()).results
 for(const row of rows){
  const {operator_session_hash:sessionHash,application_origin:_origin,...options}=JSON.parse(row.options_json||'{}')
  // A teammate who left or signed out since asks again if it still matters.
  await requestGeneration(env,{projectId,conversationId:row.conversation_id,actor:JSON.parse(row.actor_json),sessionHash,expectedRevision:row.source_revision,id:`${row.id}:after`,kind:'suggestions',instruction:row.instruction,options}).catch(error=>console.error('A draft held by the stop was dropped',row.conversation_id,error))
 }
}

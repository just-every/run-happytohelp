import type {Actor,Env} from '../../platform/env'
import {agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {messageAuthorship,messageCommit,type MessageInput} from '../../modules/conversations/admission'
import {doNotWriteAtSql} from '../../modules/customers/do-not-write'
import {mailChanged} from '../../modules/integrations/email-sender'
import {tellStatements} from '../../modules/customers/facts/write'
import {SCHEDULED_REPLY} from '../../modules/workflows/schedule-agent'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {livePrincipal} from '../../vendor/agent-base/modules/agent-door/execution'
import {policyRefusal,policyState} from '../../vendor/agent-base/modules/agent-door/policy-store'
import {savedPrincipal} from '../../vendor/agent-base/modules/agent-door/principal'
import {activeStanding,standingGuard} from '../../vendor/agent-base/modules/agent-door/standing'
import type {Principal} from '../../vendor/agent-base/modules/agent-door/types'
import {markKind} from './answer-kinds'
import {factsToTell} from './facts-told'
import {replyReadersParams,replyReadersSql} from './reply-audience'
import {runtime} from './reply-permission'
import {replyDraft,shownMail} from './mail-shown'
import type {ScheduledAccess} from './scheduled-reply'
import {correctedIn,corrections} from './corrections/known'

/** Why a scheduled reply of an agent was not sent, for the agent and the team. */
const stopped:Readonly<Record<string,string>>={
 agents_paused:'Agents were paused or stopped',
 sponsor_unavailable:'The agent’s access was withdrawn',
 consent_revoked:'The agent’s access was withdrawn',
 insufficient_scope:'The agent’s access was withdrawn',
 permission_denied:'The person the agent works for may no longer reply',
 not_found:'A fact the reply was to tell is no longer here',
 revision_conflict:'A fact the reply was to tell has changed',
 invalid_arguments:'A fact the reply was to tell belongs to somebody else now',
 policy_changed:'The company’s policy changed after the reply was scheduled',
 policy_unset:'The company’s policy changed after the reply was scheduled',
 policy_unavailable:'The company’s policy could not be confirmed at that time',
 standing_approval_withdrawn:'The owner’s yes to replies was taken back or has ended',
}
const changed='The agent’s access, the owner’s yes or who would receive the reply had changed'

/** What the send of an agent's scheduled reply must still find, asked now and again in the write that puts it on the ticket.
 * Null for a teammate's own schedule. */
export async function agentSend(env:Env,row:{id:string;project_id:string;conversation_id:string;body:string},actor:Actor,now:number):Promise<null|{refused:string}|{cancel:D1PreparedStatement;admission:Partial<MessageInput>}>{
 const op=await env.DB.prepare('SELECT agent_id,agent_name,target_type,result_json,approvers_json,at FROM h2h_agent_operations WHERE id=? AND project_id=?').bind(row.id,row.project_id).first<{agent_id:string;agent_name:string;target_type:string;result_json:string;approvers_json:string;at:number}>()
 if(!op)return null
 const receipt=JSON.parse(op.result_json) as {access?:string;readers:string;mailbox_id:string;tells:string[];notification_recipient_ids:string[];notification_mail_digest?:string}
 if(op.target_type!==SCHEDULED_REPLY||!receipt.access)return {refused:changed}
 const asked={sql:`SELECT 1 FROM contacts ct WHERE ct.project_id=? AND ct.id IN (SELECT value FROM json_each(?)) AND ${doNotWriteAtSql('ct')}>?`,params:[row.project_id,JSON.stringify(receipt.notification_recipient_ids),op.at]}
 if(await env.DB.prepare(asked.sql).bind(...asked.params).first())return {refused:'Somebody it goes to has asked for no more mail since'}
 if(receipt.notification_mail_digest){
  const draft=await replyDraft(env,{id:actor.id,projectId:row.project_id},{id:row.conversation_id,content:row.body})
  if(!draft||(await shownMail(env,draft,JSON.parse(op.approvers_json),false)).digest!==receipt.notification_mail_digest)return {refused:mailChanged}
 }
 try{
  const {standing,origin,kind,...access}=JSON.parse(receipt.access) as ScheduledAccess,{rt}=runtime(env,origin)
  const principal=await livePrincipal(rt,savedPrincipal({...access,scopes:[...access.scopes],person:{id:actor.id},agent:{id:op.agent_id,name:op.agent_name}} as Principal,'mcp'))
  if(!principal?.scopes.includes(REPLY_TOOL))throw new ToolRefusal('sponsor_unavailable')
  const state=await policyState(rt),refusal=policyRefusal(rt,state,['external'])
  if(refusal)throw new ToolRefusal(refusal.code)
  // The yes it was scheduled under: to every ordinary reply, or to the kind it named.
  const given=standing?await env.DB.prepare('SELECT surface FROM agent_door_standing_approvals WHERE id=?').bind(standing).first<{surface:string}>():null
  const yes=given&&state.business?await activeStanding(rt,given.surface,state.business,rt.options.trust!.installationId):null
  if(standing&&yes?.id!==standing)throw new ToolRefusal('standing_approval_withdrawn')
  const authority=await agentAuthority(env,actor,{...access,person:principal.person,agent:principal.agent,...(yes?{standing:standingGuard(yes)}:{})} as unknown as ToolContext,REPLY_TOOL,'conversations.reply',access.consent?'signed-business':'owner-rules')
  const {contact_id}=(await env.DB.prepare('SELECT contact_id FROM conversations WHERE id=? AND project_id=?').bind(row.conversation_id,row.project_id).first<{contact_id:string}>())!
  // A correction since it was scheduled. One that was there already was in front of whoever said yes.
  if(await correctedIn(env,row.project_id,(await corrections(env,row.project_id,origin)).filter(item=>item.at>op.at),row.body,[contact_id]))return {refused:'The owner or a teammate corrected these words after the reply was scheduled'}
  const told=await factsToTell(env,row.project_id,receipt.tells,[contact_id]),{sql,params}=authority[nativeAgentAuthority]
  return {
   cancel:env.DB.prepare(`UPDATE workflow_schedules SET state='cancelled',reason=?,updated_at=?,version=version+1 WHERE id=? AND state='sending' AND NOT (EXISTS(${sql})
    AND (SELECT mailbox_id FROM conversations WHERE id=?) IS ? AND (SELECT json_group_array(json_array(id,channel)) FROM (${replyReadersSql()}))=? AND NOT EXISTS(${asked.sql}))`)
    .bind(changed,now,row.id,...params,row.conversation_id,receipt.mailbox_id||null,...replyReadersParams(row.conversation_id,row.project_id),receipt.readers,...asked.params),
   admission:{requireAvailableRequester:true,[messageAuthorship]:{kind:'ai',sourceKind:'business-agent',sourceId:row.id,sourcePart:null},
    [messageCommit]:messageId=>[env.DB.prepare(`UPDATE h2h_agent_operations SET target_type='conversation',at=?,result_json=json_set(json_remove(result_json,'$.access','$.readers','$.mailbox_id','$.tells'),'$.message_id',?)
      WHERE id=? AND project_id=? AND EXISTS(SELECT 1 FROM messages WHERE id=?)`).bind(Date.now(),messageId,row.id,row.project_id,messageId),
     ...tellStatements(env,row.project_id,told,messageId),...(kind?markKind(env,row.project_id,{...kind},{approvers:kind.approved?[principal.person]:[],standing:standing?{standing}:null},{message:messageId}):[])]},
  }
 }catch(error){
  if(error instanceof ToolRefusal)return {refused:stopped[error.code]??changed}
  throw error
 }
}

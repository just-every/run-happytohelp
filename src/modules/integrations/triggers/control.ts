import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../../platform/env'
import {hashToken} from '../../../platform/auth'
import {agentOperation,nativeAgentAuthority,type NativeAgentAuthority} from '../../../platform/agent-authority'
import type {SqlGuard} from '../../../platform/integration-authority'
import {auditStatement} from '../../audit/record'

export type NoticeControl={revision:string;held:boolean;holder?:string;through?:number;outbox?:number}
export const initialControl:NoticeControl={revision:'initial',held:false}
export type NoticeFamily='automatic'|'workflow'|'survey'
export const controlSql=(family:NoticeFamily)=>`json_extract(settings_json,'$.${family}_notices')`
// Capture the committed frontier in the same statement as the revision change.
// Sequences also cover clocks advanced by imports or timed actions.
const frontiers={
 automatic:"'$.outbox',coalesce((SELECT max(id) FROM conversation_outbox WHERE project_id=?),0),'$.resolutions',coalesce((SELECT max(rowid) FROM conversation_resolutions WHERE project_id=?),0)",
 workflow:"'$.events',coalesce((SELECT max(id) FROM workflow_events WHERE project_id=?),0),'$.runs',coalesce((SELECT max(rowid) FROM workflow_runs WHERE project_id=?),0)",
 survey:"'$.resolutions',coalesce((SELECT max(rowid) FROM conversation_resolutions WHERE project_id=?),0)"
}
export const noticeHolder=(actor:Actor,agent?:string,consent?:string)=>
 hashToken(JSON.stringify([actor.projectId,actor.id,agent??null,consent??null]))

// Hold and restore change only the overlay. A new revision on BOTH transitions
// prevents an old command from acquiring or releasing a later hold.
export async function changeNoticeControl(env:Env,actor:Actor,action:'hold'|'restore',expected:string,
 guard:SqlGuard,authority?:NativeAgentAuthority,family:NoticeFamily='automatic'){
 const native=authority?.[nativeAgentAuthority],project=actor.projectId
 const holder=await noticeHolder(actor,native?.ctx.agent.id,native?.ctx.consent)
 const revision=crypto.randomUUID(),held=action==='hold'
 const prior=await env.DB.prepare(`SELECT ${controlSql(family)} control FROM project_settings WHERE project_id=?`).bind(project).first<{control:string|null}>()
 const current:NoticeControl=prior?.control?JSON.parse(prior.control):initialControl
 if(expected!==current.revision||current.held===held)throw new HTTPException(409,{message:'Notice control changed. Refresh and check the current hold.'})
 // An owner at the native door can explicitly recover an abandoned hold after withdrawal.
 if(!held&&current.holder!==holder&&(native||actor.role!=='owner'))throw new HTTPException(403,{message:'Only the holder or a native owner can restore these notices.'})
 const next=JSON.stringify({revision,held,...(held?{holder}:{})})
 const now=Date.now()
 // Record the project's outbox frontier and an inclusive event cutoff in D1.
 // The sequence covers delayed message jobs even across clock skew. The time
 // also covers resolutions and first messages outside the conversation outbox.
 const saved=env.DB.prepare(`INSERT INTO project_settings(project_id,settings_json,updated_at)
  SELECT ?,json_object('${family}_notices',json_set(json(?),'$.through',
    max(?,CAST(round((julianday('now')-2440587.5)*86400000) AS INTEGER)),
    ${frontiers[family]})),?
  WHERE EXISTS(${guard.sql}) AND (SELECT ${controlSql(family)} FROM project_settings WHERE project_id=?) IS ?
  ON CONFLICT(project_id) DO UPDATE SET settings_json=json_set(project_settings.settings_json,
    '$.${family}_notices',json_extract(excluded.settings_json,'$.${family}_notices')),updated_at=excluded.updated_at`)
  .bind(project,next,current.through??0,project,...(family==='survey'?[]:[project]),now,...guard.params,project,prior?.control??null)
 const changed={sql:'changes()=1',params:[]}
 const [result]=await env.DB.batch([
  saved,
  ...(authority?[agentOperation(env,authority,'settings',project,changed,{family,action,revision})]:[]),
  auditStatement(env.DB,{projectId:project,category:'data',action:'notifications.'+action,actor:{type:'user',id:actor.id},
   source:native?'rer':'dashboard',target:{type:'project',id:project},detail:{family,revision,previous:expected,operation:native?.operationId}},now,changed),
 ])
 if(!result.meta.changes)throw new HTTPException(409,{message:'Notice control or authority changed. Refresh before continuing.'})
 return {project_id:project,held,revision}
}

// Test against the first committed event, never the time a worker picks it up.
// Solving again cannot revive an earlier once-per-ticket notice.
export function noticeAllowedSql(received:boolean){
 const eligible=received
  ?`SELECT m.created_at>json_extract(settings_json,'$.automatic_notices.through')
    AND (o.id IS NULL OR o.id>json_extract(settings_json,'$.automatic_notices.outbox'))
    FROM messages m LEFT JOIN conversation_outbox o ON o.message_id=m.id AND o.project_id=m.project_id
    WHERE m.project_id=? AND m.conversation_id=? AND m.actor_role='contact' ORDER BY m.revision,m.id LIMIT 1`
  :`SELECT rowid>json_extract(settings_json,'$.automatic_notices.resolutions') AND resolved_at>json_extract(settings_json,'$.automatic_notices.through')
    FROM conversation_resolutions WHERE project_id=? AND conversation_id=? ORDER BY ordinal LIMIT 1`
 return `NOT EXISTS(SELECT 1 FROM project_settings WHERE project_id=? AND ${controlSql('automatic')} IS NOT NULL
  AND (json_extract(settings_json,'$.automatic_notices.held')=1 OR NOT coalesce((${eligible}),0)))`
}

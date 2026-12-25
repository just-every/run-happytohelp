import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {businessStoppedSql} from '../../platform/business-ask'
import {auditStatement} from '../../modules/audit/record'
import {stopped,stoppedWork,type StoppedBy} from '../../modules/ai-support/reply-mode'
import {endRefusedWork} from '../../modules/management/reply-mode-change'
import {saveSettings} from '../../modules/management/settings-save'
import {workflowNow} from '../../modules/workflows/clock'
import {followCompanyRule} from './quiet-start'
import {sendTakeUp} from './ai-take-up'

const mark="json_extract(s.settings_json,'$.ai_reply_stopped.by')",ended="json_extract(s.settings_json,'$.ai_reply_stopped.ended')",past="COALESCE(json_extract(s.settings_json,'$.ai_reply_stopped.past'),-1)"
/** What holds the built-in assistant now, for the project the SQL expression names: null, or a `StoppedBy`. A policy that
 * expired or never came holds nothing, and neither does one of a Business this installation is not linked to.
 * After a Stop that detached this installation no Resume can come. A mode that somebody chose since (`ended`) ends it, with
 * every pause signed up to then (`past`). One the Business signs later holds again.
 * After the owner let the Business enter again, its pause lasts until its next policy. */
const holdSql=(project:string)=>`(SELECT CASE
  WHEN door.here=2 THEN 'business-here'
  WHEN door.here<>0 AND door.there IS NOT NULL AND NOT door.detached THEN 'both'
  WHEN door.here<>0 THEN 'here'
  WHEN door.detached THEN CASE WHEN ${ended} AND COALESCE(door.there,-1)<=${past} THEN NULL ELSE 'detached' END
  WHEN door.there IS NOT NULL OR door.awaited AND ${mark} IN ('business-here','business') THEN 'business' END
 FROM (SELECT COALESCE((SELECT local_paused FROM agent_door_state WHERE id=1),0) here,
   (SELECT json_extract(envelope,'$.seq') FROM agent_door_state WHERE id=1 AND json_extract(envelope,'$.paused') IS 1 AND json_extract(envelope,'$.iss') IS ? AND json_extract(envelope,'$.sub') IS ?) there,
   EXISTS(SELECT 1 FROM agent_door_business_asks WHERE since=0) AND NOT EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND envelope IS NOT NULL) awaited,
   ${businessStoppedSql} detached) door LEFT JOIN project_settings s ON s.project_id=${project})`
const holdParams=(env:Env)=>[env.RER_OWNER_CLAIM_ISSUER??'',env.RER_OWNER_CLAIM_INSTALLATION_ID??'']

/** Whoever stops or pauses the agents stops the built-in assistant too, through the one mode every automatic path reads:
 * it goes to off, work under way ends, and what stood before waits beside it (`stopped` in ai-support/reply-mode). When
 * the agents go on, that comes back, and what came meanwhile is taken up (ai-take-up.ts). `lift`: false leaves a hold where it is. */
export async function followStop(env:Env,lift=true):Promise<void>{
 for(let attempt=0;attempt<17;attempt++){
  const rows=(await env.DB.prepare(`SELECT id,hold,differs FROM (SELECT id,hold,takeup,hold IS NOT CASE WHEN mode='off' THEN marked END OR marked IS NOT NULL AND mode IS NOT 'off' OR ended AND NOT detached differs
    FROM (SELECT p.id,${holdSql('p.id')} hold,${mark} marked,${ended} ended,json_extract(s.settings_json,'$.ai_reply_mode') mode,json_extract(s.settings_json,'$.ai_reply_takeup.at') takeup,${businessStoppedSql} detached
     FROM projects p LEFT JOIN project_settings s ON s.project_id=p.id)) WHERE differs OR takeup IS NOT NULL`).bind(...holdParams(env)).all<{id:string;hold:StoppedBy|null;differs:number}>()).results
  const changed=rows.filter(row=>row.differs&&(lift||row.hold))
  // Taking up goes in the background. A job that got lost is sent again by the clock.
  if(!changed.length){for(const row of rows)if(!row.hold&&!row.differs)await sendTakeUp(env,row.id);return}
  for(const row of changed)try{await follow(env,row.id,row.hold)}catch(error){if(!(error instanceof HTTPException))throw error}
 }
 throw new Error('The built-in assistant could not follow the stop of the agents')
}

function follow(env:Env,projectId:string,by:StoppedBy|null){
 const now=workflowNow(env)
 return saveSettings(env,projectId,old=>{
  // A detaching Stop that somebody ended stays ended after another pause (the next reading drops the mark once none stands).
  const held=stopped(old),kept=old.ai_reply_stopped?.ended?{ended:true,past:old.ai_reply_stopped.past}:undefined
  if(by&&held)return {ai_reply_stopped:{...held,by}}
  // A stop that comes before the last one is taken up goes on from where that one began.
  if(by)return {ai_reply_mode:'off',ai_reply_mode_since:now,ai_reply_stopped:{by,at:old.ai_reply_takeup?.at??now,mode:old.ai_reply_mode,since:old.ai_reply_mode_since,...kept},ai_reply_takeup:undefined}
  if(!held)return {ai_reply_stopped:undefined}
  return {ai_reply_mode:held.mode,ai_reply_mode_since:held.since,ai_reply_stopped:kept,...(held.mode==='off'?{}:{ai_reply_takeup:{at:held.at,resumed:now}})}
 },(old,_value,guard)=>!by===!stopped(old)?[]:[
  auditStatement(env.DB,{projectId,category:'data',action:by?'ai.stopped':'ai.resumed',actor:{type:'system'},source:'system',target:{type:'project',id:projectId},detail:{by:by??stopped(old)!.by}},Date.now(),guard),
  ...(by?[endRefusedWork(env.DB,projectId,'off',stoppedWork,guard)]:[]),
 ],
 // What holds it is read again in the same transaction: a Resume or a Stop that came meanwhile decides anew.
 {sql:`${holdSql('(SELECT ?)')} IS ?`,params:[...holdParams(env),projectId,by]})
}

/** The company's word as it reaches the built-in assistant: its rule on customer messages first, so that nothing is given
 * back against a new one, then its Stop or Pause. A rule that cannot be followed yet holds back no stop. */
export async function followCompany(env:Env,standing=false):Promise<void>{
 let ruled=false
 try{await followCompanyRule(env,standing);ruled=true}finally{await followStop(env,ruled)}
}

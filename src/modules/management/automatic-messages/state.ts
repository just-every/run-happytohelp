import type {Env} from '../../../platform/env'
import type {AuditSource} from '../../audit/record'
import {auditStatement} from '../../audit/record'
import {chosenMode,replyMode} from '../../ai-support/reply-mode'
import {proactiveHelpOn} from '../../customer-context/widget-policy'
import {customerNoticeKind} from '../../workflows/notify-template'
import {heldMessages} from '../../integrations/triggers/control'
import {defaultTriggers} from '../../integrations/triggers/templates'
import {readSurveySettings} from '../../outcomes/survey-store'
import type {SettingsGuard} from '../settings-save'

/** The messages HappyToHelp sends a customer by itself that have a switch of their own. */
export const automaticMessageIds=['away_reply','request_received','ticket_solved','chat_rating','survey'] as const
export type AutomaticMessage=typeof automaticMessageIds[number]

/** The choice an answer about these messages belongs to: AI only drafts, or the company's rule asks before customer
 * messages. Null when nobody chose to be asked first. A later choice is another one, and is asked about again. */
function choiceOf(settings:any,rule:string|null){
 const {mode,since}=chosenMode(settings),draft=mode==='draft'
 return draft||rule?`${draft?'draft:'+(since??0):''}|${rule??''}`:null
}

/** What HappyToHelp sends a customer by itself, read from the settings that decide it. `rule` is what the company's
 * policy says of customer messages. `still` names what goes out although somebody chose to be asked first. */
export async function readAutomaticMessages(env:Env,projectId:string,rule:string|null=null){
 const [row,saved,survey,workflows]=await Promise.all([
  env.DB.prepare('SELECT settings_json FROM project_settings WHERE project_id=?').bind(projectId).first<{settings_json:string}>(),
  env.DB.prepare('SELECT event,channel,brand_id,enabled FROM notification_triggers WHERE project_id=?').bind(projectId).all<{event:string;channel:string;brand_id:string;enabled:number}>(),
  readSurveySettings(env,projectId),
  env.DB.prepare(`SELECT DISTINCT json_extract(a.value,'$.kind') kind FROM workflow_rules r JOIN workflow_rule_versions v ON v.project_id=r.project_id AND v.rule_id=r.id AND v.version=r.published_version,json_each(v.definition_json,'$.actions') a
   WHERE r.project_id=? AND r.state='published' AND json_extract(a.value,'$.type')='notify'`).bind(projectId).all<{kind:string}>(),
 ])
 const settings=JSON.parse(row?.settings_json||'{}')
 const notice=(event:string)=>{
  const rows=saved.results.filter(row=>row.event===event)
  // Without a saved default, every channel nobody wrote a template for uses the built-in one, which is on.
  const on=[...rows.map(row=>row.enabled===1),...(rows.some(row=>row.channel==='*'&&row.brand_id==='*')?[]:[true])]
  return {on:on.includes(true),partly:on.includes(true)&&on.includes(false)}
 }
 const state={away_reply:{on:settings.away_reply_enabled!==false},request_received:notice('request_received'),ticket_solved:notice('ticket_solved'),chat_rating:{on:survey.widgetEnabled},survey:{on:survey.enabled}}
 const messages=automaticMessageIds.map(id=>({id,...state[id]})),held=heldMessages(settings.automatic_notices),choice=choiceOf(settings,rule)
 const byRule=settings.automatic_messages?.business_rule,stillOff=automaticMessageIds.filter(id=>byRule?.off.includes(id)&&!state[id].on)
 const workflow=workflows.results.some(row=>customerNoticeKind(row.kind as never))&&settings.workflow_notices?.held!==true
 return {started_off:settings.automatic_messages?.start==='off',started_by_rule:['company_rule','business_rule'].includes(settings.automatic_messages?.because),held,messages,
  // What an update turned off because the company already asked before customer messages, and nobody turned on again since.
  turned_off_by_rule:stillOff.length?{at:byRule.at as number,messages:stillOff}:null,
  // Those without a switch of their own here: AI answers and offers of help, and emails a workflow sends the customer.
  others:{ai_replies:replyMode(settings)==='auto',proactive_help:proactiveHelpOn(settings),workflow_emails:workflow},
  survey_held:settings.survey_notices?.held===true,workflow_held:settings.workflow_notices?.held===true,
  asks_first:choice!==null,answered:choice===null||settings.automatic_messages?.answered===choice}
}

/** Turns these messages off for good, as their switches do, inside the settings write the guard belongs to.
 * No `actorId`: the company's rule did it, and no person. */
export function turnedOff(env:Env,input:{projectId:string;actorId:string|null;source:AuditSource},ids:readonly AutomaticMessage[]){
 const now=Date.now()
 return {
  patch:{...(ids.includes('away_reply')?{away_reply_enabled:false}:{}),...(ids.includes('chat_rating')?{csat_widget_enabled:false}:{})},
  statements:(guard:SettingsGuard):D1PreparedStatement[]=>[
   ...defaultTriggers.filter(row=>(ids as readonly string[]).includes(row.event)).flatMap(row=>[
    env.DB.prepare(`INSERT OR IGNORE INTO notification_triggers(project_id,event,channel,brand_id,enabled,subject,body,expected_reply_time,updated_at) SELECT ?,?,?,?,0,?,?,?,? WHERE ${guard.sql}`)
     .bind(input.projectId,row.event,row.channel,row.brand_id,row.subject,row.body,row.expected_reply_time,now,...guard.params),
    env.DB.prepare(`UPDATE notification_triggers SET enabled=0,updated_at=? WHERE project_id=? AND event=? AND ${guard.sql}`).bind(now,input.projectId,row.event,...guard.params),
   ]),
   ...(ids.includes('survey')?[
    env.DB.prepare(`UPDATE csat_settings SET enabled=0,updated_at=? WHERE project_id=? AND ${guard.sql}`).bind(now,input.projectId,...guard.params),
    env.DB.prepare(`UPDATE csat_surveys SET state='cancelled',revoked_at=?,updated_at=? WHERE project_id=? AND state='pending' AND ${guard.sql}`).bind(now,now,input.projectId,...guard.params),
   ]:[]),
   ...ids.map(message=>auditStatement(env.DB,{projectId:input.projectId,category:'data',action:'automatic_messages.changed',actor:input.actorId?{type:'user',id:input.actorId}:{type:'system'},source:input.source,target:{type:'project',id:input.projectId},detail:{message,on:false,...(input.actorId?{}:{reason:'business_rule'})}},now,guard)),
  ],
 }
}
/** The owner's answer to the choice that stands: what is on now stays on because he keeps it. */
export const answeredHere=(settings:any,rule:string|null)=>({automatic_messages:{...settings.automatic_messages,answered:choiceOf(settings,rule)}})

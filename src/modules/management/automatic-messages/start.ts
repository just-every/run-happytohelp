import type {Env} from '../../../platform/env'
import type {SqlGuard} from '../../../platform/integration-authority'
import {auditStatement} from '../../audit/record'
import {defaultTriggers} from '../../integrations/triggers/templates'

/** How long a workspace counts as new. A company rule that arrives later changes nothing in a workspace already at work. */
const NEW_FOR=30*86400000

/** Marks a workspace created from now on. One without the mark was here before and never starts over. */
export const newWorkspace=(db:D1Database,projectId:string,when:SqlGuard,now=Date.now())=>
 db.prepare(`INSERT INTO project_settings(project_id,settings_json,updated_at) SELECT ?,?,? WHERE ${when.sql}
  ON CONFLICT(project_id) DO UPDATE SET settings_json=json_insert(project_settings.settings_json,'$.automatic_messages',json('{"start":"on"}'))`)
  .bind(projectId,'{"automatic_messages":{"start":"on"}}',now,...when.params)

/** Starts a new workspace with its automatic customer messages off, once. They are ordinary saved settings from then
 * on: what a person already chose stays, and what a person turns on later stays on. The assistant starts in draft too;
 * a rule its Business signed is left to edition/agent-door/ai-rule, which also gives auto back when that rule ends.
 * `new_business`: a new installation of a Business starts so whatever its rule says, before it is paired too. Its first
 * workspace is the new installation; one added to an installation already at work follows the owner's others
 * (`startedOffBeforeSql`). */
export function quietStart(env:Env,projectId:string,reason:'setup'|'new_business'|'company_rule'|'business_rule',now=Date.now()):D1PreparedStatement[]{
 const fresh={sql:`EXISTS(SELECT 1 FROM project_settings s JOIN projects p ON p.id=s.project_id WHERE s.project_id=? AND json_extract(s.settings_json,'$.automatic_messages.start')='on' AND p.created_at>=?${reason==='new_business'?' AND NOT EXISTS(SELECT 1 FROM projects other WHERE other.id<>p.id)':''})`,params:[projectId,now-NEW_FOR]}
 // While agents are stopped the mode stands at off, and what comes back afterwards is kept beside it.
 const held="json_extract(settings_json,'$.ai_reply_stopped.by') IS NOT NULL"
 return [
  ...defaultTriggers.map(row=>env.DB.prepare(`INSERT INTO notification_triggers(project_id,event,channel,brand_id,enabled,subject,body,expected_reply_time,updated_at)
   SELECT ?,?,?,?,0,?,?,?,? WHERE ${fresh.sql} AND NOT EXISTS(SELECT 1 FROM notification_triggers WHERE project_id=? AND event=?)`)
   .bind(projectId,row.event,row.channel,row.brand_id,row.subject,row.body,row.expected_reply_time,now,...fresh.params,projectId,row.event)),
  auditStatement(env.DB,{projectId,category:'data',action:'automatic_messages.started_off',actor:{type:'system'},source:'system',target:{type:'project',id:projectId},detail:{reason}},now,fresh),
  env.DB.prepare(`UPDATE project_settings SET settings_json=json_set(json_insert(settings_json,'$.away_reply_enabled',json('false'),'$.csat_widget_enabled',json('false')${reason==='business_rule'?'':`,CASE WHEN ${held} THEN '$.ai_reply_stopped.mode' ELSE '$.ai_reply_mode' END,'draft'`}),'$.automatic_messages.start','off','$.automatic_messages.because',?),updated_at=? WHERE project_id=? AND ${fresh.sql}`)
   .bind(reason,now,projectId,...fresh.params),
 ]
}

/** An owner who started one workspace this way gets the next one the same way. */
export const startedOffBeforeSql="EXISTS(SELECT 1 FROM memberships m JOIN project_settings s ON s.project_id=m.project_id WHERE m.user_id=users.id AND m.role='owner' AND json_extract(s.settings_json,'$.automatic_messages.start')='off')"

import {liveCycleSql,surveyJoins,surveyRecipientSql} from './survey-store'

// Fence the original solve, never a worker's discovery time or the invitation's
// due time. Row order also catches a resolution committed with a fast clock.
// Keep this out of widget responses, signed links and messaging-channel sends.
export const surveyAllowedSql=`NOT EXISTS(
 SELECT 1 FROM project_settings ps WHERE ps.project_id=r.project_id AND (
  json_extract(ps.settings_json,'$.survey_notices.held')=1
  OR r.resolved_at<=json_extract(ps.settings_json,'$.survey_notices.through')
  OR r.rowid<=json_extract(ps.settings_json,'$.survey_notices.resolutions')))`
const unansweredSql=`NOT EXISTS(SELECT 1 FROM csat_responses v WHERE v.resolution_id=r.id)`

// All discovery paths, including the read-only inspection, bind the same clock.
export const surveyDiscoverySql=`JOIN csat_settings cfg ON cfg.project_id=r.project_id
 JOIN conversations c ON c.id=r.conversation_id AND c.project_id=r.project_id
 JOIN contacts ct ON ct.id=r.contact_id AND ct.project_id=r.project_id
 WHERE cfg.enabled=1 AND r.resolved_at>=cfg.enabled_at
 AND r.resolved_at+cfg.delay_minutes*60000+cfg.expires_days*86400000>?
 AND ct.email IS NOT NULL AND NOT EXISTS(SELECT 1 FROM csat_surveys s WHERE s.resolution_id=r.id)
 AND ${liveCycleSql} AND ${surveyRecipientSql} AND ${unansweredSql}`

// Recheck authority inside the pending -> sending update, even for an invitation
// already selected before a hold. Existing invitations keep their original delay.
export const pendingSurveySql=(purpose:'claim'|'validate')=>`EXISTS(SELECT 1 ${surveyJoins}
 WHERE s.id=csat_surveys.id AND s.revoked_at IS NULL AND s.expires_at>?
 AND lower(trim(ct.email))=s.recipient
 AND EXISTS(SELECT 1 FROM csat_settings cfg WHERE cfg.project_id=s.project_id AND cfg.enabled=1)
 AND ${liveCycleSql} AND ${surveyRecipientSql}
 ${purpose==='claim'?`AND ${unansweredSql} AND ${surveyAllowedSql}`:''})`

export function surveyInspection(db:D1Database,project:string,now:number){
 return db.prepare(`SELECT
  coalesce((SELECT enabled FROM csat_settings WHERE project_id=?),0) enabled,
  coalesce((SELECT delay_minutes FROM csat_settings WHERE project_id=?),0) delay_minutes,
  (SELECT count(*) FROM conversation_resolutions r ${surveyDiscoverySql} AND r.project_id=? AND ${surveyAllowedSql}) eligible,
  count(*) FILTER(WHERE state='pending') pending,
  count(*) FILTER(WHERE state='pending' AND due_at<=? AND ${pendingSurveySql('claim')}) due,
  count(*) FILTER(WHERE state='sending') sending,
  count(*) FILTER(WHERE state='sent') sent,
  count(*) FILTER(WHERE state='uncertain') uncertain,
  count(*) FILTER(WHERE state='failed') failed,
  count(*) FILTER(WHERE state='cancelled') cancelled,
  count(*) FILTER(WHERE state='suppressed') suppressed,
  count(*) FILTER(WHERE recipient='') erased
  FROM csat_surveys WHERE project_id=? AND channel='email'`).bind(project,project,now,project,now,now,project)
}

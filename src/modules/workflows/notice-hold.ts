import type {WorkflowGuard} from './actions'

export const heldNoticeDetail='Customer workflow notice held. It will not be sent on restore.'
export const heldNotice={state:'not_delivered' as const,detail:heldNoticeDetail}

// The event journal orders admissions, even when a worker plans the run after
// restore. Timers have no journal event. Fence already planned runs and the
// original due instant of episodes first picked up by a later scheduler pass.
export function workflowNoticeHold(project:string,runId:string):WorkflowGuard{
 return {
  sql:`EXISTS(SELECT 1 FROM project_settings ps JOIN workflow_runs wr ON wr.project_id=ps.project_id
   WHERE ps.project_id=? AND wr.id=? AND json_extract(ps.settings_json,'$.workflow_notices') IS NOT NULL
   AND (json_extract(ps.settings_json,'$.workflow_notices.held')=1 OR NOT coalesce(CASE
    WHEN wr.event_id LIKE 'event:%' THEN CAST(substr(wr.event_id,7) AS INTEGER)>json_extract(ps.settings_json,'$.workflow_notices.events')
    WHEN wr.event_id LIKE 'time:%' THEN wr.rowid>json_extract(ps.settings_json,'$.workflow_notices.runs')
     AND json_extract(wr.explanation,'$.time.due_at')>json_extract(ps.settings_json,'$.workflow_notices.through')
   END,0)))`,
  params:[project,runId],
 }
}

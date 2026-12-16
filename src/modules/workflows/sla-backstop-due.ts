/** A finished lap rests this long before the next, unless a policy or calendar changes first. */
export const SLA_BACKSTOP_REST=3600000
export const slaSettingsChanged=`EXISTS(SELECT 1 FROM sla_policies policy WHERE policy.project_id=p.id AND policy.updated_at>k.updated_at)
  OR EXISTS(SELECT 1 FROM workflow_calendars cal WHERE cal.project_id=p.id AND cal.updated_at>k.updated_at)`
/** Probe both cursor keys together to keep minute discovery within D1's table limit.
 * Both walks must be complete to rest. Only the ticket lap expires or restarts
 * when settings change. A missing cursor counts as unfinished. */
export const slaBackstopDueSql=(rested:string,sort=false)=>`SELECT p.id FROM projects p
 ${sort?"LEFT JOIN workflow_queue_turns q ON q.queue='sla-backstop' AND q.project_id=p.id":''}
 WHERE (EXISTS(SELECT 1 FROM sla_policies policy WHERE policy.project_id=p.id AND policy.active=1) OR EXISTS(SELECT 1 FROM ticket_sla_state state WHERE state.project_id=p.id))
 AND (SELECT count(*) FROM sla_scheduler_cursors k
  WHERE k.id IN ('tickets:'||p.id,'reply-order:'||p.id) AND k.after_id=''
   AND (k.id='reply-order:'||p.id OR (k.updated_at>${rested} AND NOT (${slaSettingsChanged}))))<2`

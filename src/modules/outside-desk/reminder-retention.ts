import type {Env} from '../../platform/env'
import {sameDesk,type DeskRow} from './store'

export const KEEP_DAYS=7
const day=86400000
export const quietTime=KEEP_DAYS*day
const clock="round(unixepoch('subsec')*1000)"
export const recentlyRead=`coalesce(d.looked_at,d.connected_at)>${clock}-${quietTime}`

/** An agreed day is inclusive, in UTC. A correction can shorten the time
 * but never restart the clock. A late confirmation doesn't restart it either. */
export const reminderEnd=(by="json_extract(w.rests_on,'$.owed.by')",created='w.created_at')=>
 `CASE WHEN ${by} IS NULL THEN ${created}+${30*day}
   ELSE min(${created}+${90*day},unixepoch(${by})*1000+${8*day}) END`
export const inTime=(by?:string)=>`(${reminderEnd(by)})>${clock}`
export const currentReminder=`w.state='done' AND w.remote_id IS NOT NULL AND json_type(w.rests_on,'$.owed.what')='text' AND ${inTime()}`
export const clearReminder="json_remove(w.rests_on,'$.owed','$.owed_version','$.owed_for','$.owed_access')"

/** .168 identified a Business access in the admission audit. Pick up that
 * identity before quiet cleanup retires the audit. Never infer an access
 * from a shared sponsor or the fact that the desk can be opened. */
export const businessAccess=`coalesce(json_extract(w.rests_on,'$.owed_access'),
 (SELECT json_array(json_extract(a.row,'$.client_id'),json_extract(a.row,'$.consent'))
  FROM agent_door_audit a WHERE a.agent=(SELECT agent_id FROM h2h_agent_operations
   WHERE id=w.id AND project_id=w.project_id AND agent_id NOT GLOB 'own:*')
  AND json_extract(a.row,'$.operation_id')=w.id AND json_extract(a.row,'$.outcome')<>'replayed'
  AND json_extract(a.row,'$.consent') IS NOT NULL ORDER BY a.sequence DESC LIMIT 1))`

/** Only this small reference can outlive quiet cleanup. The matching
 * fingerprint lets erasure find it after the ticket itself is gone. */
export const compactReminder=`json_object('owed',json_extract(w.rests_on,'$.owed'),
 'owed_version',coalesce(json_extract(w.rests_on,'$.owed_version'),0),
 'owed_for',t.customer_hash,'owed_access',json(${businessAccess}))`

/** Also retire reminders on open tickets and earlier replies to a ticket
 * that has another, later commitment. Reads enforce the same deadline even
 * while the next cleanup is waiting to run. */
export function expireReminders(env:Env,row:DeskRow,now:number){
 const same=sameDesk(row)
 return env.DB.prepare(`UPDATE outside_writes AS w SET rests_on=${clearReminder}
  WHERE w.project_id=? AND w.kind='answer' AND w.state='done' AND json_valid(w.rests_on)
   AND json_type(w.rests_on,'$.owed')='object'
   AND (coalesce((${reminderEnd()}),0)<=? OR EXISTS(SELECT 1 FROM outside_desks d WHERE ${same.sql} AND coalesce(d.looked_at,d.connected_at)<=?))`)
  .bind(row.project_id,now,...same.params,now-quietTime)
}

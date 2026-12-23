import type {D1Sql} from '../import-kit/src/d1/index'

/** What lets the background work of a followed mailbox go on without a browser session: the mailbox itself, for as long
 * as it stays connected to be read, and the owner or admin who connected it. Kept where a run keeps its session. */
const PREFIX='mailbox:'
export const mailboxSession=(id:string)=>PREFIX+id
export const mailboxOf=(session:string)=>session.startsWith(PREFIX)?session.slice(PREFIX.length):null
/** Asked before every step and inside every write. Disconnect, another way of using the mailbox, and a connecting
 * member who no longer runs the workspace each end the work at the next write. */
export function mailboxAuthority(run:{id?:string;project_id:string;actor_id:string},mailbox:string):D1Sql{return {
 sql:`NOT EXISTS(SELECT 1 FROM move_in_runs WHERE id=? AND state='erased')
  AND EXISTS(SELECT 1 FROM memberships m JOIN projects p ON p.id=m.project_id WHERE m.project_id=? AND m.user_id=? AND m.role IN ('owner','admin'))
  AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=? AND (json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL OR json_extract(ps.settings_json,'$.suspended_at') IS NOT NULL))
  AND EXISTS(SELECT 1 FROM mailbox_connections b WHERE b.id=? AND b.project_id=? AND b.connected_by=? AND b.status='connected' AND json_extract(b.cursor_json,'$.mode')='follow')`,
 params:[run.id??'',run.project_id,run.actor_id,run.project_id,mailbox,run.project_id,run.actor_id]}}

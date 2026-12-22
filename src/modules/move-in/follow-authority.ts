import type {D1Sql} from '../import-kit/src/d1/index'

/** The owner's yes to following the other desk. The owner reads it before the first pull and can take it back. */
export const FOLLOW='happytohelp.import.zendesk.follow'
/** What lets background work of the company's agent go on without a browser session: the owner's standing yes, or
 * (standing empty) his yes to this one pull, and the agent's own grant. */
export interface Follow {standing:string;agent:string;consent:string}
const PREFIX='follow:'
/** Kept where a pull and its batches keep the session that authorizes them. A session is a hash, so the two never mix. */
export const followSession=({standing,agent,consent}:Follow)=>PREFIX+JSON.stringify([standing,agent,consent])
export function followOf(session:string):Follow|null{
 if(!session.startsWith(PREFIX))return null
 const [standing,agent,consent]=JSON.parse(session.slice(PREFIX.length)) as string[]
 return {standing,agent,consent}
}
/** Asked before every step and inside every write. A yes taken back, Stop, a revoked agent or grant, a policy that ran
 * out, Disconnect and a sponsor who no longer runs the workspace each end the work at the next write. */
export function followAuthority(run:{id?:string;project_id:string;actor_id:string},{standing,agent,consent}:Follow):D1Sql{return {
 sql:`NOT EXISTS(SELECT 1 FROM move_in_runs WHERE id=? AND state='erased')
  AND EXISTS(SELECT 1 FROM memberships m JOIN projects p ON p.id=m.project_id WHERE m.project_id=? AND m.user_id=? AND m.role IN ('owner','admin'))
  AND NOT EXISTS(SELECT 1 FROM project_settings ps WHERE ps.project_id=? AND (json_extract(ps.settings_json,'$.deleted_at') IS NOT NULL OR json_extract(ps.settings_json,'$.suspended_at') IS NOT NULL))
  AND (?='' OR EXISTS(SELECT 1 FROM agent_door_standing_approvals WHERE id=? AND revoked_at IS NULL))
  AND EXISTS(SELECT 1 FROM agent_door_state d WHERE d.id=1 AND d.local_paused=0 AND json_extract(d.envelope,'$.paused')=0 AND json_extract(d.envelope,'$.exp')>unixepoch()
   AND NOT EXISTS(SELECT 1 FROM json_each(d.envelope,'$.revoked.agents') WHERE value=?) AND NOT EXISTS(SELECT 1 FROM json_each(d.envelope,'$.revoked.consents') WHERE value=?))
  AND NOT EXISTS(SELECT 1 FROM agent_door_agents WHERE id=? AND revoked=1)
  AND EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=0)
  AND EXISTS(SELECT 1 FROM ik_door_settings WHERE enabled=1)
  AND EXISTS(SELECT 1 FROM move_in_zendesk_connections WHERE project_id=? AND state<>'disconnected')`,
 params:[run.id??'',run.project_id,run.actor_id,run.project_id,standing,standing,agent,consent,agent,run.project_id]}}

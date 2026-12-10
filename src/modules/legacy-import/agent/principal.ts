import type {SqlGuard} from '../../../platform/integration-authority'

/** A Business agent approves and runs a legacy package under its own principal,
 * stored where a native session stores its token hash. A session hash is always
 * 64 hex characters, so no browser session can present or collide with one. */
const prefix='agent:'
export function agentPrincipal(agentId:string,consent:string){return prefix+JSON.stringify([agentId,consent])}
export const isAgentPrincipal=(value:string)=>value.startsWith(prefix)
function parsed(value:string){
 try{
  const ids=JSON.parse(value.slice(prefix.length))
  if(Array.isArray(ids)&&ids.length===2&&ids.every(id=>typeof id==='string'&&id.length>0&&id.length<=256))return {agentId:ids[0] as string,consent:ids[1] as string}
 }catch{/* A malformed principal authorizes nothing. */}
 return null
}

/** The agent's standing authority, checked inside every queued batch with no
 * request in hand: the owner's Business link and claimed import door, the
 * unstopped Business, the current signed policy, and neither the agent nor its
 * consent revoked. The tool call itself also runs the door's full admission. */
export function agentAuthoritySql(principal:string,ownerId:string,projectId:string):SqlGuard{
 const ids=isAgentPrincipal(principal)?parsed(principal):null
 if(!ids)return {sql:'SELECT 1 WHERE 0',params:[]}
 return {sql:`SELECT 1 FROM h2h_import_door_claim claim
  JOIN ik_door_settings door ON door.installation_id=claim.installation_id AND door.enabled=1
  JOIN h2h_business_project link ON link.singleton=1 AND link.project_id=claim.project_id AND link.owner_user_id=claim.owner_id
  JOIN bs_settings business ON business.singleton=1 AND business.stopped=0
  JOIN agent_door_state policy ON policy.id=1 AND policy.local_paused=0 AND policy.envelope IS NOT NULL
  WHERE claim.owner_id=? AND claim.project_id=?
  AND IFNULL(json_extract(policy.envelope,'$.paused'),0)=0 AND json_extract(policy.envelope,'$.exp')>unixepoch()
  AND NOT EXISTS(SELECT 1 FROM json_each(policy.envelope,'$.revoked.agents') revoked WHERE revoked.value=?)
  AND NOT EXISTS(SELECT 1 FROM json_each(policy.envelope,'$.revoked.consents') revoked WHERE revoked.value=?)
  AND NOT EXISTS(SELECT 1 FROM agent_door_agents agent WHERE agent.id=? AND agent.revoked=1)`,
  params:[ownerId,projectId,ids.agentId,ids.consent,ids.agentId]}
}

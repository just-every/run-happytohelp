import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {liveProofSql,SECOND_FACTORS} from '../../modules/identity/two-factor/state'
import type {InstallerGrantOptions,Person} from '../../vendor/agent-base/modules/agent-door/index'
import {error,json} from '../../vendor/agent-base/modules/agent-door/errors'
import {installerAgentRevoked,installerOwner} from './installer-owner'
import {hostedOwnerScope} from './hosted-management-scope'

// An agent row is installation-wide. Only withdraw it if all of its outstanding
// grants belong to this owner and workspace, including grants not shown on the page.
const otherGrant=`EXISTS(SELECT 1 FROM agent_door_installer_grants other WHERE other.agent=g.agent
 AND other.revoked_at IS NULL AND (other.project_id IS NOT g.project_id OR other.sponsor IS NOT g.sponsor))`
const ownsAgent=`NOT EXISTS(SELECT 1 FROM agent_door_agents other WHERE other.id=g.agent AND other.sponsor<>g.sponsor)
 AND NOT ${otherGrant}`

interface GrantRow {
 id:string;agent:string;agent_name:string;job:string;scopes:string;sponsor:string;kid:string
 issued_at:number;expires_at:number;revoked_at:number|null;revoked_by:string|null
 agent_revoked:number;owns_agent:number;enabled:number;policy_revoked:number
}

type GrantState='active'|'revoked'|'superseded'|'expired'|'key_withdrawn'|'job_withdrawn'|'sponsor_changed'|'policy_revoked'|'suspended'

function grantState(row:GrantRow,installer:InstallerGrantOptions,now:number):GrantState{
 if(row.agent_revoked||row.revoked_by==='owner')return 'revoked'
 if(row.revoked_at!==null)return 'superseded'
 if(row.expires_at<=now)return 'expired'
 if(!installer.keys||!Object.hasOwn(installer.keys,row.kid))return 'key_withdrawn'
 if(!installer.jobs.some(job=>job.id===row.job))return 'job_withdrawn'
 if(!row.owns_agent)return 'sponsor_changed'
 if(row.policy_revoked)return 'policy_revoked'
 return row.enabled?'active':'suspended'
}

export async function hostedGrantInventory(env:Env,owner:Person,project:string,installer:InstallerGrantOptions){
 const scope=hostedOwnerScope(env,owner.id,project),work=installerOwner(env)
 const rows=await env.DB.prepare(`SELECT g.id,g.agent,g.agent_name,g.job,g.scopes,g.sponsor,g.kid,
  g.issued_at,g.expires_at,g.revoked_at,g.revoked_by,coalesce(a.revoked,0) agent_revoked,
  (${ownsAgent}) owns_agent,(${installerAgentRevoked('g.agent')}) policy_revoked,
  EXISTS(SELECT 1 FROM (${work.sql}) live WHERE live.id=g.sponsor AND live.project_id=g.project_id) enabled
  FROM agent_door_installer_grants g LEFT JOIN agent_door_agents a ON a.id=g.agent AND a.sponsor=g.sponsor
  WHERE g.sponsor=? AND g.project_id=? AND g.agent GLOB 'installer:*' AND ${scope.sql}
  ORDER BY g.issued_at DESC,g.rowid DESC LIMIT 200`).bind(...work.params,owner.id,project,...scope.params).all<GrantRow>()
 const now=Date.now()
 const grants=rows.results.map(row=>({
  id:row.id,agent:{id:row.agent,name:row.agent_name},job:row.job,scopes:JSON.parse(row.scopes) as string[],sponsor:row.sponsor,
  issued_at:new Date(row.issued_at).toISOString(),expires_at:new Date(row.expires_at).toISOString(),state:grantState(row,installer,now),
  revocable:!!row.owns_agent&&!row.agent_revoked&&row.revoked_at===null,
 }))
 const agents=[...new Set(grants.map(g=>g.agent.id))].map(id=>{
  const grant=grants.find(g=>g.agent.id===id)!
  return {...grant.agent,specialist:installer.jobs.find(job=>job.id===grant.job)?.specialist??null,
   sponsor:{id:owner.id,name:owner.name},revoked:grant.state==='revoked'}
 })
 return {grants,agents}
}

export async function revokeHostedAgent(env:Env,request:Request,owner:Person,project:string,agent:string){
 const token=request.headers.get('Cookie')?.match(/(?:^|;\s*)h2h_session=([^;]+)/)?.[1]
 if(!token)return error('unauthenticated',401)
 const scope=hostedOwnerScope(env,owner.id,project)
 const eligible=`SELECT g.agent,g.agent_name,g.sponsor FROM agent_door_installer_grants g
  WHERE g.agent=? AND g.sponsor=? AND g.project_id=? AND g.revoked_at IS NULL AND ${ownsAgent} AND ${scope.sql}
  AND EXISTS(SELECT 1 FROM sessions s WHERE s.token_hash=? AND s.actor_id=g.sponsor AND s.project_id=g.project_id
   AND s.role='owner' AND s.revoked_at IS NULL AND s.expires_at>(julianday('now')-2440587.5)*86400000
   AND (NOT EXISTS(SELECT 1 FROM user_factors f WHERE f.user_id=s.actor_id AND f.confirmed_at IS NOT NULL)
    OR EXISTS(SELECT 1 FROM session_factors f WHERE f.token_hash=s.token_hash AND f.method IN (SELECT value FROM json_each(?)) AND ${liveProofSql('f')})))
  ORDER BY g.issued_at DESC,g.rowid DESC LIMIT 1`
 const params=[agent,owner.id,project,...scope.params,await hashToken(token),JSON.stringify(SECOND_FACTORS)]
 const results=await env.DB.batch([
  env.DB.prepare(`INSERT INTO agent_door_agents(id,name,specialist,sponsor,sponsor_name,revoked)
   SELECT agent,agent_name,NULL,sponsor,?,1 FROM (${eligible}) WHERE 1
   ON CONFLICT(id) DO UPDATE SET revoked=1 WHERE agent_door_agents.sponsor=excluded.sponsor`).bind(owner.name,...params),
  env.DB.prepare(`UPDATE agent_door_installer_grants SET revoked_at=?,revoked_by='owner',revoked_person=?
   WHERE agent=? AND sponsor=? AND project_id=? AND revoked_at IS NULL AND EXISTS(${eligible})`)
   .bind(Date.now(),owner.id,agent,owner.id,project,...params),
 ])
 return results[1]!.meta.changes?json({revoked:true}):error('not_found',404)
}

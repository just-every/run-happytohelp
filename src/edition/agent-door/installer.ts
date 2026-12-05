import type {Env} from '../../platform/env'
import type {InstallerGrantOptions,ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {workspaceFactorMetSql} from '../../modules/identity/two-factor/workspace-policy'
import {draftJobTool} from '../delegation/draft-job'
import {nativePerson} from './people'

const job='support-drafts'
const prefix='installer-grant:'
export const isInstallerGrant=(id?:string)=>!!id?.startsWith(prefix)
const keyRing=(env:Env):InstallerGrantOptions['keys']=>typeof env.RER_AGENT_INSTALLER_KEYS==='string'&&env.RER_AGENT_INSTALLER_KEYS.trim()
 ?JSON.parse(env.RER_AGENT_INSTALLER_KEYS):null

export function happyInstaller(env:Env):InstallerGrantOptions{
 return {keys:keyRing(env),jobs:[{id:job,title:'Prepare unsent reply drafts',scopes:[draftJobTool],specialist:'support agent'}],
  async sponsor(){
   if(!env.RER_INSTALLATION_ID)return null
   const owner=await env.DB.prepare('SELECT id FROM h2h_agent_sponsor_owner').first<{id:string}>()
   return owner?nativePerson(env,owner.id,false):null
  }}
}

// Use the issued row for identity, work discovery and the final draft write.
// Held approvals also enter here, after the original request has ended.
export async function installerDraftAccess(env:Env,who:Pick<ToolContext,'clientId'|'agent'|'person'|'scopes'>,projectId?:string){
 if(env.RER_DEMO==='1'||!env.RER_INSTALLATION_ID||!isInstallerGrant(who.clientId)||!who.agent.id.startsWith('installer:')||
    !who.scopes.includes(draftJobTool))return null
 const grantId=who.clientId!.slice(prefix.length)
 const sql=`SELECT g.project_id,g.expires_at FROM agent_door_installer_grants g
  JOIN h2h_agent_sponsor_owner owner ON owner.id=g.sponsor AND owner.project_id=g.project_id
  WHERE g.id=? AND g.agent=? AND g.sponsor=? AND (? IS NULL OR g.project_id=?)
  AND g.job=? AND json(g.scopes)=json_array(?) AND g.revoked_at IS NULL
  AND g.expires_at>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)
  AND g.kid IN (SELECT value FROM json_each(?))
  AND NOT EXISTS(SELECT 1 FROM agent_door_agents a WHERE a.id=g.agent AND (a.revoked=1 OR a.sponsor<>g.sponsor))
  AND ${workspaceFactorMetSql('g.project_id','g.sponsor')}
  AND (EXISTS(SELECT 1 FROM credentials cr WHERE cr.user_id=g.sponsor)
    OR EXISTS(SELECT 1 FROM sessions s JOIN session_factors f ON f.token_hash=s.token_hash
              WHERE s.actor_id=g.sponsor AND s.revoked_at IS NULL AND s.expires_at>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)))`
 const params=[grantId,who.agent.id,who.person.id,projectId??null,projectId??null,job,draftJobTool,JSON.stringify(Object.keys(keyRing(env)??{}))]
 const row=await env.DB.prepare(sql).bind(...params).first<{project_id:string;expires_at:number}>()
 return row?{sql,params,grantId,projectId:row.project_id,expiresAt:row.expires_at}:null
}

import type {Env} from '../../platform/env'
import type {InstallerGrantOptions,ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {draftJobTool} from '../delegation/draft-job'
import {specialistJob,specialistScopes} from '../delegation/specialist-job'
import {installerAgentRevoked,installerOwner,installerSponsor} from './installer-owner'
import {claimedInstallation} from './trust'

const job='support-drafts'
// Each job admits only its exact scope set. A grant never spans both jobs.
const jobScopes:Record<string,readonly string[]>={[job]:[draftJobTool],[specialistJob]:specialistScopes}
export const installerJobScopes=(id:string)=>[...jobScopes[id]??[]]
const prefix='installer-grant:'
export const isInstallerGrant=(id?:string)=>!!id?.startsWith(prefix)
const keyRing=(env:Env):InstallerGrantOptions['keys']=>typeof env.RER_AGENT_INSTALLER_KEYS==='string'&&env.RER_AGENT_INSTALLER_KEYS.trim()
 ?JSON.parse(env.RER_AGENT_INSTALLER_KEYS):null

export function happyInstaller(env:Env):InstallerGrantOptions{
 return {keys:keyRing(env),jobs:[{id:job,title:'Prepare unsent reply drafts',scopes:[draftJobTool],specialist:'support agent'},
  {id:specialistJob,title:'Read the waiting conversation and company knowledge, and write unsent reply drafts',scopes:[...specialistScopes],specialist:'support agent'}],
  async renewalGuard(id){
   const owner=installerOwner(env)
   return {sql:`EXISTS(SELECT 1 FROM agent_door_installer_grants prior JOIN (${owner.sql}) current
    ON current.id=prior.sponsor AND current.project_id=prior.project_id WHERE prior.id=?)`,values:[...owner.params,id]}
  },
  sponsor:async()=>(await installerSponsor(env))?.person??null}
}

// Use the issued row for identity, work discovery and the final draft write.
// Held approvals also enter here, after the original request has ended.
export async function installerDraftAccess(env:Env,who:Pick<ToolContext,'clientId'|'agent'|'person'|'scopes'>,projectId?:string,grantJob:string=job){
 const scopes=jobScopes[grantJob]
 if(env.RER_DEMO==='1'||!claimedInstallation(env)||!isInstallerGrant(who.clientId)||!who.agent.id.startsWith('installer:')||
    !scopes||!scopes.every(scope=>who.scopes.includes(scope)))return null
 const grantId=who.clientId!.slice(prefix.length)
 const owner=installerOwner(env)
 const sql=`SELECT g.project_id,g.expires_at FROM agent_door_installer_grants g
  WHERE g.id=? AND g.agent=? AND g.sponsor=? AND (? IS NULL OR g.project_id=?)
  AND g.job=? AND json_array_length(g.scopes)=json_array_length(?)
  AND NOT EXISTS(SELECT 1 FROM json_each(g.scopes) held WHERE held.value NOT IN (SELECT value FROM json_each(?))) AND g.revoked_at IS NULL
  AND g.expires_at>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)
  AND g.kid IN (SELECT value FROM json_each(?))
  AND NOT EXISTS(SELECT 1 FROM agent_door_agents a WHERE a.id=g.agent AND (a.revoked=1 OR a.sponsor<>g.sponsor))
  AND NOT ${installerAgentRevoked('g.agent')}
  AND EXISTS(SELECT 1 FROM (${owner.sql}) claimed WHERE claimed.id=g.sponsor AND claimed.project_id=g.project_id)`
 const params=[grantId,who.agent.id,who.person.id,projectId??null,projectId??null,grantJob,JSON.stringify(scopes),JSON.stringify(scopes),JSON.stringify(Object.keys(keyRing(env)??{})),...owner.params]
 const row=await env.DB.prepare(sql).bind(...params).first<{project_id:string;expires_at:number}>()
 return row?{sql,params,grantId,projectId:row.project_id,expiresAt:row.expires_at,job:grantJob}:null
}

/** The live installer grant behind an installer principal, whichever declared job it holds. */
export async function installerGrantAccess(env:Env,who:Pick<ToolContext,'clientId'|'agent'|'person'|'scopes'>,projectId?:string){
 return await installerDraftAccess(env,who,projectId)??await installerDraftAccess(env,who,projectId,specialistJob)
}

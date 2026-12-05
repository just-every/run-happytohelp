import type {Env} from '../../platform/env'
import {INSTALLER_GRANT_PATH,INSTALLER_TOKEN} from '../../vendor/agent-base/modules/agent-door/installer-grants'
import {sponsorNativeOwner} from './owner-claim-status'
import {nativePerson,nativeProjectPerson} from './people'

// These routes still authenticate the signed issue request or the issued bearer in Base.
// The installer sponsors its one declared job with the current hosted installation claim.
export function usesInstallerIdentity(request:Request){
 const path=new URL(request.url).pathname
 if(path===INSTALLER_GRANT_PATH)return true
 const token=request.headers.get('Authorization')?.match(/^Bearer[ \t]+([^\s]+)$/i)?.[1]
 return path==='/mcp'&&!!token&&INSTALLER_TOKEN.test(token)
}

export function installerOwner(env:Env){
 const installation=env.RER_INSTALLATION_ID,origin=env.APP_ORIGIN,issuer=env.RER_OWNER_CLAIM_ISSUER
 if(!installation||env.RER_OWNER_CLAIM_INSTALLATION_ID!==installation||!origin||env.RER_OWNER_CLAIM_APP_ORIGIN!==origin||!issuer)
  return {sql:'SELECT NULL AS id,NULL AS project_id WHERE 0',params:[]}
 const owner=sponsorNativeOwner(env)
 return {sql:`SELECT claimed.id,link.project_id FROM (${owner.sql}) claimed
   JOIN h2h_business_project link ON link.singleton=1 AND link.owner_user_id=claimed.id
   JOIN agent_door_state policy ON policy.id=1
   WHERE policy.local_paused=0 AND json_extract(policy.envelope,'$.paused')=0
   AND json_extract(policy.envelope,'$.document') IS NOT NULL AND json_extract(policy.envelope,'$.exp')>unixepoch()
   AND json_extract(policy.envelope,'$.iss')=? AND json_extract(policy.envelope,'$.aud')=?
   AND json_extract(policy.envelope,'$.sub')=?
   AND NOT EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=1)
   AND (EXISTS(SELECT 1 FROM user_factors f WHERE f.user_id=claimed.id AND f.confirmed_at IS NOT NULL)
    OR NOT EXISTS(SELECT 1 FROM project_settings ps,json_each(json_extract(ps.settings_json,'$.two_factor_roles')) role
     WHERE ps.project_id=link.project_id AND role.value='owner'))`,
   params:[...owner.params,String(issuer),String(origin),installation]}
}

// The adopted envelope is the same signed revocation authority used by MCP.
export const installerAgentRevoked=(agent:string)=>`EXISTS(SELECT 1 FROM agent_door_state policy,
 json_each(policy.envelope,'$.revoked.agents') revoked WHERE policy.id=1 AND revoked.value=${agent})`

export function installerPersonGuard(env:Env,id:string){
 const owner=installerOwner(env)
 return {sql:`SELECT 1 FROM (${owner.sql}) sponsored WHERE sponsored.id=?`,params:[...owner.params,id]}
}

export function installerPerson(env:Env,id:string){
 return nativePerson(env,id,false,installerPersonGuard(env,id))
}

export async function installerSponsor(env:Env){
 if(!env.RER_INSTALLATION_ID)return null
 const owner=await env.DB.prepare('SELECT id FROM h2h_agent_sponsor_owner').first<{id:string}>()
 return owner&&nativeProjectPerson(env,owner.id,false,installerPersonGuard(env,owner.id))
}

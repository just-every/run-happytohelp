import type {Env} from '../../platform/env'
import {INSTALLER_GRANT_PATH,INSTALLER_TOKEN} from '../../vendor/agent-base/modules/agent-door/installer-grants'
import {sponsorNativeOwner} from './owner-claim-status'
import {nativePerson} from './people'

// These routes still authenticate the signed issue request or the issued bearer in Base.
// The installer sponsors its one declared job with the current hosted installation claim.
export function usesInstallerIdentity(request:Request){
 const path=new URL(request.url).pathname
 if(path===INSTALLER_GRANT_PATH)return true
 const token=request.headers.get('Authorization')?.match(/^Bearer[ \t]+([^\s]+)$/i)?.[1]
 return path==='/mcp'&&!!token&&INSTALLER_TOKEN.test(token)
}

export function installerOwner(env:Env){
 const owner=sponsorNativeOwner(env)
 return {sql:`SELECT claimed.id FROM (${owner.sql}) claimed JOIN agent_door_state policy ON policy.id=1
   WHERE policy.local_paused=0 AND json_extract(policy.envelope,'$.paused')=0
   AND json_extract(policy.envelope,'$.document') IS NOT NULL AND json_extract(policy.envelope,'$.exp')>unixepoch()
   AND json_extract(policy.envelope,'$.iss')=? AND json_extract(policy.envelope,'$.aud')=?
   AND json_extract(policy.envelope,'$.sub')=? AND ?=? AND ?<>''
   AND NOT EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=1)`,
   params:[...owner.params,String(env.RER_OWNER_CLAIM_ISSUER??''),String(env.APP_ORIGIN??''),String(env.RER_INSTALLATION_ID??''),
    String(env.RER_OWNER_CLAIM_INSTALLATION_ID??''),String(env.RER_INSTALLATION_ID??''),String(env.RER_INSTALLATION_ID??'')]}
}

export function installerPersonGuard(env:Env,id:string){
 const owner=installerOwner(env)
 return {sql:`SELECT 1 FROM (${owner.sql}) sponsored WHERE sponsored.id=?`,params:[...owner.params,id]}
}

export function installerPerson(env:Env,id:string){
 return nativePerson(env,id,false,installerPersonGuard(env,id))
}

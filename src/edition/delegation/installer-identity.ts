import type {Context} from 'hono'
import type {AppEnv} from '../../platform/env'
import {INSTALLER_TOKEN,installerPrincipal} from '../../vendor/agent-base/modules/agent-door/installer-grants'
import {happyDoorOptions} from '../agent-door'
import {installerGrantAccess} from '../agent-door/installer'
import {draftJobScope,draftJobTarget} from './draft-job'
import {specialistIdentityScope,specialistJob,specialistTarget} from './specialist-job'
import {fail} from './common'
import {claimedInstallation} from '../agent-door/trust'

export async function installerIdentity(c:Context<AppEnv>){
 const token=c.req.header('Authorization')?.match(/^Bearer ([^\s]+)$/)?.[1]
 if(!token||!INSTALLER_TOKEN.test(token))return null
 if(c.req.header('Cookie'))fail('DELEGATION_INVALID',401)
 const origin=new URL(String(c.env.APP_ORIGIN??c.req.url)).origin
 const principal=await installerPrincipal(happyDoorOptions(c.env,origin,true),token)
 const access=principal&&await installerGrantAccess(c.env,principal)
 if(!principal||!access)fail('DELEGATION_INVALID',401)
 return c.json({protocol:'rer-delegation/1',provider:'happytohelp',installationId:claimedInstallation(c.env),accountId:access.projectId,
  principalId:principal.person.id,label:principal.person.name,agentId:principal.agent.id,clientId:principal.clientId,
  grantId:access.grantId,expiresAt:access.expiresAt,
  ...(access.job===specialistJob?{scopes:[specialistIdentityScope],targets:[specialistTarget(access.projectId)]}
   :{scopes:[draftJobScope],targets:[draftJobTarget(access.projectId)]})})
}

// Where an owner arrives after a one-time link or an Open from the Business.
import {isManagedInstallation} from '../../edition/agent-door/trust.ts'
import {signInFactor} from './two-factor/sign-in.ts'
import {firstPassword,SECURITY_PAGE} from './first-password.ts'

/** `to` is a page of this tool that the owner opened it for. */
export async function ownerLanding(env,ownerId,projectId,to){
 const returnTo=to??(isManagedInstallation(env)?`/projects/${encodeURIComponent(projectId)}/conversations`:
  await firstPassword(env,{id:ownerId,role:'owner'})?SECURITY_PAGE:'/setup')
 return await signInFactor(env.DB,ownerId,projectId,'owner')?`/two-factor?returnTo=${encodeURIComponent(returnTo)}`:returnTo
}

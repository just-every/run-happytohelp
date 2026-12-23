// Where an owner arrives after a one-time link or an Open from the Business, and how long that session lasts.
import {isManagedInstallation} from '../../edition/agent-door/trust.ts'
import {signInFactor} from './two-factor/sign-in.ts'

export const OWNER_SESSION_MS=86400000
export async function ownerLanding(env,ownerId,projectId){
 const returnTo=isManagedInstallation(env)?`/projects/${encodeURIComponent(projectId)}/conversations`:'/setup'
 return await signInFactor(env.DB,ownerId,projectId,'owner')?`/two-factor?returnTo=${encodeURIComponent(returnTo)}`:returnTo
}

import type {Env} from '../../platform/env'
import {enforceRateLimits,installationSubject} from '../../platform/rate-limits'

/** Sign-in mail a signed-out request makes the installation send (Help Center and portal links) takes, before anything
 * is sent, from the caller's network allowance first (installation-wide, so one network cannot drain the shared
 * ceilings), then one shared allowance per recipient, per workspace and per installation, on top of each door's own
 * limits. Password resets take only the network allowance (identity/recovery.ts): a flood of help or portal requests
 * never blocks a teammate's reset. */
export function reservePublicMail(env:Env,client:string,recipient:string,projectId:string){
 return enforceRateLimits(env,[['verificationMailsPerIpHour',client],['verificationMailsPerRecipientHour',recipient.toLowerCase()],['verificationMailsPerProjectHour',projectId],['verificationMailsPerInstallationHour',installationSubject]])
}

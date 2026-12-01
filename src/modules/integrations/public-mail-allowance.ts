import type {Env} from '../../platform/env'
import {enforceRateLimits,installationSubject} from '../../platform/rate-limits'

/** Mail a signed-out request makes the installation send (Help Center and portal sign-in links, password resets)
 * takes from one shared allowance per recipient, per workspace and per installation before anything is sent, on top
 * of each door's own per-address and per-network limits. */
export function reservePublicMail(env:Env,recipient:string,projectId?:string|null){
 return enforceRateLimits(env,[['verificationMailsPerRecipientHour',recipient.toLowerCase()],...(projectId?[['verificationMailsPerProjectHour',projectId] as ['verificationMailsPerProjectHour',string]]:[]),['verificationMailsPerInstallationHour',installationSubject]])
}

import type {Context} from 'hono'
import type {AppEnv} from '../../platform/env'
import {clientAddress,enforceRateLimits} from '../../platform/rate-limits'
import {oncePerRequest} from '../../platform/read-effects'

/** A signed-out Help Center or public knowledge read that loads a workspace's catalog takes from its client
 * address's and the help center's shared per-minute allowance first, so no catalog is read past them. A dispatch
 * repeated by the platform counts once (platform/read-effects.ts). */
export function admitHelpRead(c:Context<AppEnv>,helpCenter:string){
 return oncePerRequest(c.req.raw,'help-read-budget',()=>enforceRateLimits(c.env,[['helpReadsPerIpMinute',clientAddress(c.req)],['helpReadsPerProjectMinute',helpCenter]]))
}

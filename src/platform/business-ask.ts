import {BUSINESS_ASK,readAsk,type Ask} from '../vendor/agent-base/modules/business-access/setting.mjs'
import type {Env} from './env'

const read=new Map<unknown,Ask|null>()
/** What the owner chose (scripts/business-access.mjs, or a rer that knows `--business`), or null where their Business enters as before, and
 * where there is none. */
export function asksOnly(env:Env):Ask|null{
 const value=env[BUSINESS_ASK]
 if(!read.has(value)){read.clear();read.set(value,readAsk(value))}
 return read.get(value)!
}

import {BUSINESS_ASK,readAsk,type Ask} from '../vendor/agent-base/modules/business-access/setting.mjs'
import type {Env} from './env'

/** The Business stopped this tool. Where it may only ask, its Stop is the pause it set (business-access/gate.ts), which the owner can end. */
export const businessStoppedSql=`(EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=1) AND NOT EXISTS(SELECT 1 FROM agent_door_business_asks WHERE since>0))`

const read=new Map<unknown,Ask|null>()
/** What the owner chose (scripts/business-access.mjs, or a rer that knows `--business`), or null where their Business enters as before, and
 * where there is none. */
export function asksOnly(env:Env):Ask|null{
 const value=env[BUSINESS_ASK]
 if(!read.has(value)){read.clear();read.set(value,readAsk(value))}
 return read.get(value)!
}

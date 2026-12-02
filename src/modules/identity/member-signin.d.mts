import type { Context } from 'hono'
import type { AppEnv } from '../../platform/env'

export function handleMemberSignin(context: Context<AppEnv>): Promise<Response>

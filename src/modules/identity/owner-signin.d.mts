import type {Context} from 'hono'
import type {AppEnv} from '../../platform/env'
export function handleOwnerSignin(context: Context<AppEnv>): Promise<Response>

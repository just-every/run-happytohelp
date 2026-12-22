import type {Env} from '../../platform/env'
import {reserveRateLimits} from '../../platform/rate-limits'

const reserved=Symbol('reserved first message')
type RoomEnv=Env&{[reserved]?:string}

/** An agent's approved call can start more conversations than may leave in one minute. Take this
 * message's place in the minute before its mail is claimed; null leaves it on the outbox, where the
 * next minute's pass queues it again. */
export async function reserveNoticeRoom(env:Env,projectId:string,messageId:string):Promise<Env|null>{
 // A message whose mail was already claimed has had its place.
 if(await env.DB.prepare('SELECT 1 FROM email_deliveries WHERE id=?').bind(`message:${messageId}:notification`).first())return env
 if(!await reserveRateLimits(env,[['outboundNoticesPerProjectMinute',projectId]]))return null
 return {...env,[reserved]:messageId} as RoomEnv
}
export const hasNoticeRoom=(env:Env,messageId:string)=>(env as RoomEnv)[reserved]===messageId

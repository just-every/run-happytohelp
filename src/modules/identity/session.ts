import {serverSecret} from '../../platform/db.ts'

/** A person's session in use carries on for seven days from its last use, up to thirty days from the sign-in: Base's
 * operator-auth rule. Every sign-in takes its numbers from here. */
export const SESSION_IDLE_MS=7*86400000
export const SESSION_MAX_MS=30*86400000
/** What a session proves beside its sign-in ends on its own, a day after it was shown: a second factor and a signed Open
 * from the Business. Renewing the session never moves it. */
export const SESSION_PROOF_MS=86400000
// At most one write an hour for a session, however often it is used.
const renewStep=3600000

const endOf=(signedInAt:number,now:number)=>Math.min(now+SESSION_IDLE_MS,signedInAt+SESSION_MAX_MS)
/** A new session. Its token names the time of the sign-in, and the store knows the token only by its hash, so nobody can
 * change that time. A session that goes on in another workspace keeps the time of its first sign-in. */
export function newSession(now=Date.now(),signedInAt=now){
 return {token:`${serverSecret()}.${signedInAt.toString(36)}`,expiresAt:endOf(signedInAt,now)}
}
/** When the sign-in of an admitted session was, or null for one with a fixed end: a visitor's, local development's, and
 * any that began before HappyToHelp renewed sessions. */
export function signedInAt(token:string){
 const time=/^[a-f0-9]{64}\.([0-9a-z]{8})$/.exec(token)?.[1]
 return time?parseInt(time,36):null
}
/** Moves the end of a session in use, or null when there is nothing to move. Only the end, only later, and only while the
 * session is live in this very statement: one that was ended stays ended. */
export function sessionRenewal(db:D1Database,token:string,tokenHash:string,expiresAt:number,now=Date.now()){
 const began=signedInAt(token),end=began===null?0:endOf(began,now)
 return end-expiresAt<renewStep?null:db.prepare('UPDATE sessions SET expires_at=? WHERE token_hash=? AND expires_at<? AND expires_at>? AND revoked_at IS NULL').bind(end,tokenHash,end,now)
}

/** The browser keeps the cookie as long as a session can last. The stored session decides whether it still counts. */
export function sessionCookie(token: string, requestUrl: string, maxAge=SESSION_MAX_MS/1000) {
 const url = new URL(requestUrl)
 const localHttp = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
 return `h2h_session=${token}; Path=/; HttpOnly;${localHttp ? '' : ' Secure;'} SameSite=Lax; Max-Age=${maxAge}`
}
export const clearSessionCookie=(requestUrl:string)=>sessionCookie('',requestUrl,0)

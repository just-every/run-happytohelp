import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv,Env} from '../../../platform/env'
import {hashToken,requireActor} from '../../../platform/auth'
import {serverSecret} from '../../../platform/db'
import {clientAddress} from '../../../platform/rate-limits'
import {loginDestination} from '../../../platform/dashboard-path'
import {requestSource} from '../../audit/record'
import {emailOffMessage} from '../../integrations/email-provider'
import {heldOff} from '../../integrations/mail-held-off'
import {linkOrigin,magicLinkLimit,mailSigninLink,signinMailMode} from '../magic-link'
import {ownerSigninAddress} from '../owner-signin-mail'
import {accountAudit,runAll} from './factors'
import {installationName} from '../installation-name'

export const emailStepUp=new Hono<AppEnv>()

/** Whether a sign-in link can leave for this address: owner-only mail reaches the configured owner and nobody else. */
export async function signinMailReaches(env:Env,email:string){
 const owner=ownerSigninAddress(env)
 return owner?email.trim().toLowerCase()===owner:await signinMailMode(env)==='remote'
}

/** Mailbox proof creates a fresh sign-in session; merely holding this session never refreshes it. */
emailStepUp.post('/step-up/email',async c=>{
 const actor=await requireActor(c)
 if(actor.role==='contact'||actor.security?.hasFactor)throw new HTTPException(403)
 const audit=async(action:string,outcome:'succeeded'|'refused'='succeeded',reason?:string)=>runAll(c.env.DB,await accountAudit(c.env.DB,actor.id,{category:'auth',action,outcome,actor:{type:'user',id:actor.id},source:requestSource(c),detail:{method:'email_link',...(reason?{reason}:{})}}))
 const user=await c.env.DB.prepare('SELECT email FROM users WHERE id=?').bind(actor.id).first<{email:string}>()
 if(!user)throw new HTTPException(401)
 const origin=linkOrigin(c.env)
 if(!origin||!await signinMailReaches(c.env,user.email)){
  await audit('step_up.email_link_refused','refused','email_unavailable')
  throw new HTTPException(503,{message:`${heldOff(c.env)??emailOffMessage} Contact the workspace owner.`})
 }
 try{
  // Share the primary sign-in counters: alternate doors cannot multiply the account allowance.
  await magicLinkLimit(c.env.DB,`ip:${clientAddress(c.req)}`,30)
  await magicLinkLimit(c.env.DB,`email:${user.email.toLowerCase()}`,5)
 }catch(error){await audit('step_up.email_link_refused','refused','rate_limited');throw error}
 const body=await c.req.json().catch(()=>({})),token=serverSecret(),hash=await hashToken(token)
 await c.env.DB.prepare('INSERT INTO magic_signins(token_hash,user_id,project_id,email,expires_at) VALUES(?,?,?,?,?)').bind(hash,actor.id,actor.projectId||null,user.email,Date.now()+15*60*1000).run()
 const url=new URL('/login/magic',origin)
 const destination=loginDestination(body.returnTo,origin),request=destination.startsWith('/agents')
 url.searchParams.set('returnTo',destination)
 url.hash=new URLSearchParams({token}).toString()
 await audit('step_up.email_link_requested')
 try{
  // An agent's request opens again from the link itself, in any browser. Other steps wait in the tab that asked.
  await mailSigninLink(c.env,hash,{to:user.email,projectId:actor.projectId||undefined,subject:`Confirm your ${await installationName(c.env)} sign-in`,
   text:request?`Open this link, then press Sign in within 15 minutes: ${url.href}\nYou then see what your agent asked you. If you did not request this link, ignore this email.`:
    `Open this link in the same browser, then press Sign in within 15 minutes: ${url.href}\nReturn to your original tab to continue. If you did not request this link, ignore this email.`})
 }catch(error){
  if(error instanceof HTTPException)throw error
  throw new HTTPException(502,{message:'The sign-in link could not be sent. Try again in a few minutes.'})
 }
 c.header('Cache-Control','no-store')
 return c.json({accepted:true},202)
})

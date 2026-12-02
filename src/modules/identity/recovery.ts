import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { AppEnv } from '../../platform/env'
import { hashToken } from '../../platform/auth'
import { requiredString,id } from '../../platform/db'
import { sendEmail } from '../integrations/email'
import { emailMode, emailOffMessage } from '../integrations/email-provider'
import { recoveryAvailable } from './availability'
import { installationName } from './installation-name'
import { clientAddress,enforceRateLimit } from '../../platform/rate-limits'
export const recovery=new Hono<AppEnv>()
recovery.post('/forgot-password',async c=>{
 if(!recoveryAvailable(c.env))throw new HTTPException(503,{message:`${emailOffMessage} No reset link was sent: the workspace owner must reset your password.`})
 const body=await c.req.json(),email=requiredString(body.email,'email',320).toLowerCase(),now=Date.now(),key=await hashToken(`reset:${email}`)
 // The cooldown is claimed in one statement: of concurrent requests for an address, one passes.
 const claimed=await c.env.DB.prepare('INSERT INTO login_attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET window_start=excluded.window_start WHERE login_attempts.window_start<=? RETURNING window_start').bind(key,now,now-60000).first()
 if(!claimed)throw new HTTPException(429,{message:'Please wait before requesting another reset'})
 // The caller's network allowance is shared with the other public sign-in mail doors.
 await enforceRateLimit(c.env,'verificationMailsPerIpHour',clientAddress(c.req))
 const user=await c.env.DB.prepare('SELECT u.id,u.email,m.project_id,m.role FROM users u LEFT JOIN memberships m ON m.user_id=u.id WHERE lower(u.email)=? ORDER BY m.project_id LIMIT 1').bind(email).first<{id:string;email:string;project_id:string;role:string}>()
 // A reset link mailed to the account holder belongs to the account, so it names no workspace; an owner's names theirs.
 if(user){const token=id()+id(),tokenHash=await hashToken(token);await c.env.DB.prepare("INSERT INTO identity_tokens VALUES(?,?,?,?,?,'reset',?,NULL)").bind(tokenHash,user.id,null,user.email,user.role||'operator',now+3600000).run();const url=new URL('/reset-password',String(c.env.APP_ORIGIN));url.searchParams.set('token',token);await sendEmail(c.env,{to:email,subject:`Reset your ${await installationName(c.env)} password`,text:`Reset your password using this link within one hour: ${url.href}\nIf you did not request this, ignore this email.`,projectId:user.project_id,idempotencyKey:`password-reset:${tokenHash}`})}
 // Installation mode is the same for known and unknown addresses; never disclose account existence.
 return c.json({accepted:true,mailMode:emailMode(c.env)})
})

import {Hono} from 'hono'
import type {Context} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {serverSecret} from '../../platform/db'
import {clientAddress} from '../../platform/rate-limits'
import {emailConfigured,sendEmail} from '../integrations/email'
import {emailMode,emailOffMessage} from '../integrations/email-provider'
import {mayHaveLeft} from '../integrations/notification-delivery'
import {requestSource} from '../audit/record'
import {linkOrigin,magicLinkLimit} from './magic-link'
import {accountAudit,runAll} from './two-factor/factors'
import {retireResets} from './reset-revision'
import {installationName} from './installation-name'

/** A new sign-in address takes effect only once its mailbox opens the link sent to it. The pending change is a
 * single-use row in magic_signins naming the new address: magic sign-in admits only a row whose address is the
 * account's current one, so a pending change can never sign anyone in. Each request retires the account's earlier
 * pending changes. */
const lifetime=60*60*1000
const invalid=()=>new HTTPException(400,{message:'This confirmation link is invalid, expired or already used. Change your email again from your profile.'})
const pendingSql="t.user_id=? AND t.consumed_at IS NULL AND lower(t.email)<>lower((SELECT email FROM users WHERE id=t.user_id))"

export async function requestEmailChange(c:Context<AppEnv>,userId:string,email:string){
 const origin=linkOrigin(c.env)
 if(emailMode(c.env)==='local'||!origin||!emailConfigured(c.env))throw new HTTPException(503,{message:`${emailOffMessage} A new sign-in email must be confirmed from its inbox, so it cannot be changed here.`})
 await magicLinkLimit(c.env.DB,`ip:${clientAddress(c.req)}`,30)
 await magicLinkLimit(c.env.DB,`email:${email}`,5)
 const token=serverSecret(),hash=await hashToken(token),now=Date.now()
 await c.env.DB.batch([
  c.env.DB.prepare(`UPDATE magic_signins AS t SET consumed_at=? WHERE ${pendingSql}`).bind(now,userId),
  c.env.DB.prepare('INSERT INTO magic_signins(token_hash,user_id,project_id,email,expires_at) VALUES(?,?,NULL,?,?)').bind(hash,userId,email,now+lifetime),
 ])
 const url=new URL('/confirm-email',origin);url.searchParams.set('token',token)
 try{const name=await installationName(c.env);await sendEmail(c.env,{to:email,subject:`Confirm your new ${name} sign-in email`,text:`Open this link within one hour to make this address your ${name} sign-in email: ${url.href}\nUntil you do, your current address stays your sign-in email. If you did not ask for this, ignore this email.`,idempotencyKey:`email-change:${hash}`})}
 catch(error){if(!await mayHaveLeft(c.env,`email-change:${hash}`)){await c.env.DB.prepare('UPDATE magic_signins SET consumed_at=? WHERE token_hash=?').bind(Date.now(),hash).run();throw error}}
 await runAll(c.env.DB,await accountAudit(c.env.DB,userId,{category:'auth',action:'account.email_change_requested',actor:{type:'user',id:userId},source:requestSource(c)}))
}

async function pending(db:D1Database,token:unknown){
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return null
 const hash=await hashToken(token)
 const row=await db.prepare('SELECT t.user_id,t.email,t.expires_at,t.consumed_at,u.email current FROM magic_signins t JOIN users u ON u.id=t.user_id WHERE t.token_hash=? AND t.project_id IS NULL').bind(hash).first<{user_id:string;email:string;expires_at:number;consumed_at:number|null;current:string}>()
 // A sign-in link names the account's own address; only a link naming another address is a change.
 return row&&row.email.toLowerCase()!==row.current.toLowerCase()?{...row,hash}:null
}

export const emailChange=new Hono<AppEnv>()
emailChange.post('/email-change/status',async c=>{
 c.header('Cache-Control','no-store')
 const row=await pending(c.env.DB,(await c.req.json().catch(()=>null))?.token)
 const state=!row?'invalid':row.consumed_at!==null?'used':row.expires_at<=Date.now()?'expired':'valid'
 return c.json(state==='valid'?{state,email:row!.email}:{state})
})
emailChange.post('/email-change/confirm',async c=>{
 c.header('Cache-Control','no-store')
 const row=await pending(c.env.DB,(await c.req.json().catch(()=>null))?.token),now=Date.now()
 if(!row||row.consumed_at!==null||row.expires_at<=now)throw invalid()
 const live='EXISTS(SELECT 1 FROM magic_signins t WHERE t.token_hash=? AND t.consumed_at IS NULL AND t.expires_at>?)'
 const moved='EXISTS(SELECT 1 FROM users WHERE id=? AND email=?)'
 // One batch: the address moves only from the address it had when this link was read, never onto another account's
 // address; the account's reset and sign-in links issued to either address are spent with it.
 const results=await c.env.DB.batch([
  c.env.DB.prepare(`UPDATE users SET email=? WHERE id=? AND email=? AND ${live} AND NOT EXISTS(SELECT 1 FROM users other WHERE lower(other.email)=lower(?) AND other.id<>?) RETURNING id`).bind(row.email,row.user_id,row.current,row.hash,now,row.email,row.user_id),
  retireResets(c.env.DB,row.user_id,now,{sql:moved,params:[row.user_id,row.email]}),
  c.env.DB.prepare(`UPDATE magic_signins SET consumed_at=? WHERE user_id=? AND consumed_at IS NULL AND ${moved}`).bind(now,row.user_id,row.user_id,row.email),
 ])
 if(results[0].results.length!==1)throw new HTTPException(409,{message:'This address is already in use, or your sign-in email changed. Change your email again from your profile.'})
 await runAll(c.env.DB,await accountAudit(c.env.DB,row.user_id,{category:'auth',action:'account.email_changed',actor:{type:'user',id:row.user_id},source:'email',detail:{confirmed:true}}))
 return c.json({confirmed:true,email:row.email,loginRequired:false})
})

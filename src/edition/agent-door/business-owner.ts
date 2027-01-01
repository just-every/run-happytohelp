import {Hono} from 'hono'
import type {Context} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv,Env} from '../../platform/env'
import {requireActor} from '../../platform/auth'
import {jsonResponse} from '../../platform/json-response'
import {asksOnly} from '../../platform/business-ask'
import {auditStatement} from '../../modules/audit/record'
import {proveFactor} from '../../modules/identity/two-factor/factors'
import {provePassword} from '../../modules/identity/two-factor/password-proof'
import {saveSettings} from '../../modules/management/settings-save'

/** The Business this tool is linked to can change hands. Then the tool's own owner accepts the new one here, with their own password or
 * code in the same request. Nothing the Business signs can do it, and no session can do it by itself: a Business can open one, and so can
 * whoever holds the deployment.
 *
 * From the act until the new owner's Business has sent its settings, `bs_settings.owner_id` holds a mark in place of an owner. It fits no
 * owner the Business can name, so nobody signs in, answers or works through the Business meanwhile. It is never empty: an empty one would
 * take any owner. */
const MARK='accepting:'
export const isWaiting=(owner:string|null|undefined)=>!!owner?.startsWith(MARK)

/** `waiting`: the mark, until the Business of the new owner is here. `from`: who owned it before, here and in the Business. */
interface Accepted {id:string;email:string;at:number;waiting?:string;from:{id:string;business:string}}
export interface BusinessOwner {id:string;name:string;email:string;project:string;business:string;stopped:boolean;has_factor:number;has_password:number;accepted:Accepted|null}
export interface Candidate {id:string;name:string;email:string}

/** This installation's owner, as long as a Business is linked to it. */
export async function businessOwner(env:Env):Promise<BusinessOwner|null>{
 const row=await env.DB.prepare(`SELECT owner.id,person.name,person.email,owner.project_id project,linked.owner_id business,linked.stopped,
  EXISTS(SELECT 1 FROM user_factors WHERE user_id=owner.id AND confirmed_at IS NOT NULL) has_factor,EXISTS(SELECT 1 FROM credentials WHERE user_id=owner.id) has_password,
  json_extract(held.settings_json,'$.accepted_owner') accepted
  FROM h2h_first_owner owner JOIN h2h_business_project project ON project.singleton=1 AND project.owner_user_id=owner.id JOIN users person ON person.id=owner.id
  JOIN bs_settings linked ON linked.singleton=1 AND linked.owner_id IS NOT NULL LEFT JOIN project_settings held ON held.project_id=owner.project_id`)
  .first<Omit<BusinessOwner,'accepted'|'stopped'>&{stopped:number;accepted:string|null}>()
 return row&&{...row,stopped:!!row.stopped,accepted:row.accepted?JSON.parse(row.accepted):null}
}
/** Whom they can accept: another owner in Team, who joined with an account of their own. */
export const candidates=async(env:Env,owner:BusinessOwner)=>(await env.DB.prepare(`SELECT u.id,u.name,u.email FROM memberships m JOIN users u ON u.id=m.user_id
 WHERE m.project_id=? AND m.role='owner' AND u.id<>? AND u.email NOT LIKE 'erased:%' ORDER BY u.name,u.id`).bind(owner.project,owner.id).all<Candidate>()).results

/** For the settings of the Business: it may name another owner only while the act waits for one, and never the owner it had. */
export const acceptsOwner=(env:Env)=>async(kept:string,next:string)=>{
 const accepted=isWaiting(kept)?(await businessOwner(env))?.accepted:null
 return !!accepted&&accepted.waiting===kept&&accepted.from.business!==next&&!isWaiting(next)
}

const refuse=(status:400|403|404|409,code:string,error:string)=>new HTTPException(status,{res:jsonResponse({code,error},status)})

/** Their password or code, in this very request. Wrong ones count toward the limit of every other place that asks for them. */
async function prove(c:Context<AppEnv>,owner:BusinessOwner,proof:unknown){
 if(!owner.has_factor&&!owner.has_password)throw refuse(409,'password_required','Set a password first, under Profile → Security. Then come back to this page.')
 const given=typeof proof==='string'?proof.trim():''
 if(!given)throw refuse(400,'proof_required',owner.has_factor?'Enter a code from your authenticator app, or a recovery code.':'Enter your password.')
 if(owner.has_factor)return proveFactor(c.env,owner.id,/^\d{6}$/.test(given)?{code:given}:{recoveryCode:given},c.req.url)
 const held=await c.env.DB.prepare('SELECT password_hash FROM credentials WHERE user_id=?').bind(owner.id).first<{password_hash:string}>()
 return provePassword(c,owner.id,proof,held?.password_hash??null,{refusedAction:'business.owner_refused',message:'That password did not match.'})
}

/** One transaction: whoever is accepted becomes this installation's owner everywhere it is named, and what the earlier one gave out ends.
 * The earlier owner stays an owner in Team until somebody takes them out there. */
async function accept(env:Env,owner:BusinessOwner,next:Candidate,session:string){
 const db=env.DB,now=Date.now(),before=owner.accepted?.waiting===owner.business?owner.accepted.from:{id:owner.id,business:owner.business}
 // Handed back before any new Business came: the link is as it was.
 const back=before.id===next.id,waiting=back?undefined:`${MARK}${crypto.randomUUID()}`,business=waiting??before.business
 const accepted:Accepted={id:next.id,email:next.email.toLowerCase(),at:now,...(waiting?{waiting}:{}),from:before}
 await saveSettings(env,owner.project,{accepted_owner:accepted,reply_money:null},(_old,_value,guard)=>{
  const run=(sql:string,...values:unknown[])=>db.prepare(`${sql} ${/ WHERE /.test(sql)?'AND':'WHERE'} ${guard.sql}`).bind(...values,...guard.params)
  return [
   // The page was read a moment ago. The owner, the link, the accepted person and this session must still be the same.
   db.prepare(`INSERT INTO bs_assert(value) SELECT CASE WHEN EXISTS(SELECT 1 FROM h2h_first_owner JOIN bs_settings ON singleton=1 WHERE id=? AND project_id=? AND owner_id=?)
     AND EXISTS(SELECT 1 FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.project_id=? AND m.role='owner' AND u.id=? AND u.email=?)
     AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=? AND actor_id=? AND revoked_at IS NULL AND expires_at>?) THEN 1 END WHERE ${guard.sql}`)
    .bind(owner.id,owner.project,owner.business,owner.project,next.id,next.email,session,owner.id,now,...guard.params),
   run('UPDATE h2h_business_project SET owner_user_id=? WHERE singleton=1',next.id),
   run('UPDATE h2h_import_door_claim SET owner_id=? WHERE owner_id=? AND project_id=?',next.id,owner.id,owner.project),
   run('UPDATE owner_setup SET claim_id=? WHERE singleton=1',next.id),
   run("UPDATE oa_operators SET status='revoked' WHERE id=?",owner.id),
   db.prepare(`INSERT INTO oa_operators SELECT * FROM h2h_owner_signin_projection WHERE id=? AND ${guard.sql}
    ON CONFLICT(id) DO UPDATE SET email=excluded.email,display_name=excluded.display_name,status='active',version=excluded.version,project_id=excluded.project_id`).bind(next.id,...guard.params),
   run('UPDATE bs_settings SET owner_id=? WHERE singleton=1',business),
   run('DELETE FROM bs_team WHERE operator_id=?',next.id),
   run("UPDATE agent_door_approvals SET state='expired',version=version+1 WHERE state='pending' AND json_extract(saved,'$.principal.person.id')=?",owner.id),
   run("UPDATE agent_door_standing_approvals SET revoked_at=?,revoked_by='system:new-owner' WHERE revoked_at IS NULL",new Date(now).toISOString()),
   run("UPDATE agent_door_installer_grants SET revoked_at=?,revoked_by='system:new-owner' WHERE revoked_at IS NULL",now),
   run('UPDATE sessions SET revoked_at=? WHERE actor_id=? AND revoked_at IS NULL AND token_hash<>?',now,owner.id,session),
   db.prepare(`INSERT INTO bs_audit(actor,action,changed_at) SELECT ?,'owner_accepted',? WHERE ${guard.sql}`).bind(owner.email,new Date(now).toISOString(),...guard.params),
   auditStatement(db,{projectId:owner.project,category:'access',action:'business.owner_accepted',actor:{type:'user',id:owner.id},source:'dashboard',target:{type:'member',id:next.id}},now,guard),
   run('DELETE FROM bs_assert'),
  ]
 })
}

export const BUSINESS_OWNER_PAGE='/agents/business-owner',BUSINESS_OWNER_API='/agents/api/business-owner'
export const businessOwnerDoor=new Hono<AppEnv>()
businessOwnerDoor.onError((error,c)=>{
 if(error instanceof HTTPException){const response=new Response(error.getResponse().body,error.getResponse());response.headers.set('cache-control','no-store');return response}
 console.error(JSON.stringify({event:'business_owner.failed'}))
 return c.json({code:'business_owner_unavailable',error:'Nothing changed. Reload this page and try again.'},503,{'cache-control':'no-store'})
})
businessOwnerDoor.post(BUSINESS_OWNER_API,async c=>{
 // An agent or an API token never speaks for the owner here.
 if(c.req.header('Authorization'))throw refuse(403,'person_session_required','Sign in in a browser.')
 if(c.req.header('Origin')!==new URL(String(c.env.APP_ORIGIN||c.req.url)).origin)throw refuse(403,'origin_refused','Open this page in HappyToHelp and try again.')
 const actor=await requireActor(c),owner=await businessOwner(c.env)
 if(!owner||c.env.RER_DEMO==='1')throw refuse(404,'business_not_linked','No Business is linked to HappyToHelp.')
 if(actor.id!==owner.id||actor.projectId!==owner.project||actor.role!=='owner')throw refuse(403,'first_owner_required',`Only ${owner.name} can do this.`)
 if(owner.stopped)throw refuse(409,'business_stopped',asksOnly(c.env)?'Your Business has stopped HappyToHelp. Let agents go on at /agents first.':'Your Business has disconnected HappyToHelp. There is no link to hand over.')
 const body=await c.req.json().catch(()=>null) as {owner?:unknown;email?:unknown;proof?:unknown}|null
 const next=(await candidates(c.env,owner)).find(person=>person.id===body?.owner&&person.email===body?.email)
 if(!next)throw refuse(409,'owner_not_in_team','Choose somebody who is an owner in Team now. Reload this page to see who is.')
 await prove(c,owner,body?.proof)
 await accept(c.env,owner,next,c.get('sessionHash'))
 return c.json({accepted:{id:next.id,name:next.name,email:next.email}},200,{'cache-control':'no-store'})
})

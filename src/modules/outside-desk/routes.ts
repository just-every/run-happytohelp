import {Hono,type Context} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv,Env} from '../../platform/env'
import {ANSWER_TOOL} from '../../edition/agent-door/outside-desk-names'
import {hashToken,requireActor} from '../../platform/auth'
import {oncePerRequest} from '../../platform/read-effects'
import {memberAccess} from '../access/gate'
import {auditStatement,requestSource} from '../audit/record'
import {decryptToken,encryptToken} from '../integrations/secrets'
import {importActor} from '../move-in/routes'
import {CLIENT_ID,SUBDOMAIN} from '../move-in/zendesk-connection/http'
import {codeChallenge,randomToken} from '../move-in/zendesk-connection/pkce'
import {DeskError,type Vendor} from './contract'
import {followUp,validReview} from './follow-up'
import {deskHook} from './hook'
import {disconnect,KEEP_DAYS} from './keep'
import {DESK_JOB} from './look'
import {lastLook,reportForSettings} from './report'
import {changeReviewer,reviewerList,reviewerSetting} from './reviewer'
import {activeSql,deskRow,openDesk,sameDesk,sealedGrant,vendorDesk,vendorName,type DeskRow} from './store'
import {exchangeZendeskCode,ZENDESK_CALLBACK,ZENDESK_SCOPES,zendeskConsentUrl,type TokenGrant} from './zendesk-oauth'

const words:Record<DeskError['code'],string>={desk_unreachable:'The desk did not answer. Try again in a moment.',desk_reconnect:'The desk no longer accepts the connection. Connect it again.',
 desk_busy:'The desk asked to wait a moment. Try again in a minute.',desk_refused:'The desk refused this. Check that the person who connected may do it there.',desk_too_long:'The ticket is too long to be read at once.'}
const project='/projects/:projectId'
export const outsideDeskRoutes=new Hono<AppEnv>()
outsideDeskRoutes.route('/',deskHook)
outsideDeskRoutes.onError(error=>{
 if(error instanceof DeskError)throw new HTTPException(error.code==='desk_reconnect'?409:503,{message:words[error.code]})
 throw error
})
const text=(value:unknown)=>typeof value==='string'?value.trim():''
const body=async(c:Context<AppEnv>)=>await c.req.json().catch(()=>({})) as Record<string,unknown>
const recorded=(c:Context<AppEnv>,projectId:string,actorId:string,action:string,detail:Record<string,unknown>={},outcome?:'failed'|'refused',guard?:{sql:string;params:unknown[]})=>
 auditStatement(c.env.DB,{projectId,category:'integration',action:'outside_desk.'+action,...(outcome?{outcome}:{}),actor:{type:'user',id:actorId},source:requestSource(c),detail},Date.now(),guard)
async function connected(c:Context<AppEnv>){
 const actor=await importActor(c),row=await deskRow(c.env,actor.project_id)
 if(!row)throw new HTTPException(404,{message:'No desk is connected.'})
 return {actor,row}
}
const alreadyConnected=(row:DeskRow|null)=>new HTTPException(409,{message:row?`${vendorName[row.vendor]} (${row.account}) is connected. Disconnect it first.`:'The desk was changed in the meantime. Try again.'})
/** One desk at a time. Another account would mix two companies' tickets, so the first is disconnected before. */
async function requireSame(env:Env,projectId:string,vendor:Vendor,account:string){
 const row=await deskRow(env,projectId)
 if(row&&(row.vendor!==vendor||row.account!==account))throw alreadyConnected(row)
}
async function keepDesk(c:Context<AppEnv>,actor:{projectId:string;actorId:string},vendor:Vendor,account:string,clientId:string|null,grant:TokenGrant,lasting:boolean){
 // Answers go out in the name of whoever connects, until the owner chooses another.
 const desk=vendorDesk(vendor,account,grant.access_token),own=await desk.self(),before=await deskRow(c.env,actor.projectId)
 // A name chosen under another key stays only if this key may still choose it. An answer in a name it may not use could never go out.
 const keepsName=!before?.author_id||before.author_id===own.id||(await desk.people()).people.some(({id})=>id===before.author_id)
 const now=Date.now(),sealed=await sealedGrant(c.env,actor.projectId,grant,now)
 // Its entry in the history is written with it, and only where the desk now holds this very key.
 const [kept]=await c.env.DB.batch([c.env.DB.prepare(`INSERT INTO outside_desks(project_id,vendor,account,client_id,scopes,state,access_ciphertext,refresh_ciphertext,access_expires_at,refresh_expires_at,author_id,author_name,hook_hash,next_look_at,connected_by,connected_at,updated_at,untold_generation)
   VALUES(?,?,?,?,?,'connected',?,?,?,?,?,?,?,?,?,?,?,1) ON CONFLICT(project_id) DO UPDATE SET client_id=excluded.client_id,scopes=excluded.scopes,state='connected',access_ciphertext=excluded.access_ciphertext,
   refresh_ciphertext=excluded.refresh_ciphertext,access_expires_at=excluded.access_expires_at,refresh_expires_at=excluded.refresh_expires_at,generation=outside_desks.generation+1,refreshing_until=NULL,
   next_look_at=excluded.next_look_at,look_error=NULL,reviewer_json=NULL,author_id=${keepsName?'coalesce(outside_desks.author_id,excluded.author_id)':'excluded.author_id'},author_name=${keepsName?'coalesce(outside_desks.author_name,excluded.author_name)':'excluded.author_name'},connected_by=excluded.connected_by,updated_at=excluded.updated_at,untold_generation=outside_desks.generation+1
   WHERE outside_desks.vendor=excluded.vendor AND outside_desks.account=excluded.account`)
   .bind(actor.projectId,vendor,account,clientId,grant.scope??null,sealed.access,sealed.refresh,lasting?null:sealed.accessUntil,sealed.refreshUntil,own.id,own.name,await hashToken(randomToken()),now,actor.actorId,now,now),
  recorded(c,actor.projectId,actor.actorId,'connected',{vendor,account},undefined,{sql:'EXISTS(SELECT 1 FROM outside_desks WHERE project_id=? AND access_ciphertext=?)',params:[actor.projectId,sealed.access]})])
 // Somebody connected another account in the meantime. Its row never takes this one's key.
 if(!kept!.meta.changes)throw alreadyConnected(await deskRow(c.env,actor.projectId))
 // The Business hears of it from the look, so neither its answer nor its silence holds up whoever connects.
 await c.env.JOBS.send({type:DESK_JOB,id:actor.projectId,projectId:actor.projectId})
}

outsideDeskRoutes.get(project,async c=>{
 const actor=await importActor(c),row=await deskRow(c.env,actor.project_id)
 if(!row)return c.json({connected:false,callback:new URL(ZENDESK_CALLBACK,String(c.env.APP_ORIGIN)).href,scopes:ZENDESK_SCOPES})
 const {results:rules}=await c.env.DB.prepare('SELECT id,content,source,number,created_at FROM outside_rules WHERE project_id=? ORDER BY created_at,id').bind(actor.project_id).all()
 const {results:kinds}=await c.env.DB.prepare(`SELECT w.id,w.number,t.url,k.name kind,w.created_at,m.standing_id IS NOT NULL without_asking FROM answer_kind_marks m JOIN answer_kinds k ON k.id=m.kind_id JOIN outside_writes w ON w.id=m.write_id
  LEFT JOIN outside_tickets t ON t.id=w.ticket_id WHERE w.project_id=? AND w.kind='answer' AND w.state='done' ORDER BY w.created_at DESC,w.id LIMIT 20`).bind(actor.project_id).all()
 const paused=!await c.env.DB.prepare(`SELECT 1 WHERE ${activeSql('?')}`).bind(actor.project_id).first()
 if(row.vendor==='freshdesk')c.header('Cache-Control','no-store')
 // A key of the owner's own says what it opens. What an agent of a Business may do stands in its grants, which are kept there.
 const mayAnswer=!!await c.env.DB.prepare(`SELECT 1 WHERE EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND owner_id IS NOT NULL) OR EXISTS(SELECT 1 FROM agent_door_installer_grants g JOIN json_each(g.scopes) s
  WHERE s.value=? AND g.revoked_at IS NULL AND g.expires_at>?)`).bind(ANSWER_TOOL,Date.now()).first()
 return c.json({connected:true,paused,client_id:row.client_id,vendor:row.vendor,desk:vendorName[row.vendor],account:row.account,state:row.state,answers_as:row.author_id&&{id:row.author_id,name:row.author_name},may_answer:mayAnswer,
  ...(row.vendor==='freshdesk'?{reviewer:await reviewerSetting(c.env,row,actor.actor_id)}:{}),
  looked_at:lastLook(row),look_error:row.look_error,hook_seen_at:row.hook_seen_at,rules,answers_of_kinds:kinds,...await reportForSettings(c.env,row),keep_days:KEEP_DAYS})
})

outsideDeskRoutes.get(`${project}/follow-up`,async c=>{
 c.header('Cache-Control','no-store')
 const {actor,row}=await connected(c),scope=c.req.query('scope')??'recent',offset=Number(c.req.query('offset')??0)
 if(!validReview(row.vendor,scope,offset))throw new HTTPException(400,{message:'Choose a supported search and start at the first page.'})
 const checkAccess=async()=>{
  const access=await memberAccess(c.env.DB,actor.project_id,actor.actor_id)
  if(!access?.permissions.has('conversations.reply')||access.ticketScope||!['owner','admin'].includes(access.base))
   throw new HTTPException(403,{message:'Only an owner or admin with access to all tickets can check follow-ups.'})
 }
 await checkAccess()
 // The dashboard retries 503 for busy database reads. A provider pause or
 // outage must not make it repeat a whole page of ticket requests.
 const result=await oncePerRequest(c.req.raw,'outside-desk-follow-up',()=>followUp(c.env,row,scope,offset,true)).catch(error=>{
  if(!(error instanceof DeskError)||error.code==='desk_reconnect')throw error
  if(error.code==='desk_busy')throw new HTTPException(429,{message:error.retryAfter
   ?`The desk asked us to wait. Check again in ${error.retryAfter} seconds.`
   :'The desk is low on requests. Try again later.'})
  throw new HTTPException(error.code==='desk_refused'?403:502,{message:words[error.code]})
 })
 await checkAccess()
 return c.json(result)
})

outsideDeskRoutes.post(`${project}/zendesk/connect`,async c=>{
 const actor=await importActor(c),given=await body(c),account=text(given.account).toLowerCase().replace(/^https:\/\//,'').replace(/\.zendesk\.com.*$/,''),clientId=text(given.client_id)
 if(!SUBDOMAIN.test(account))throw new HTTPException(400,{message:'Enter only the first part of your Zendesk address, for example acme for acme.zendesk.com.'})
 if(!CLIENT_ID.test(clientId))throw new HTTPException(400,{message:'Enter the Identifier of the OAuth client from Zendesk Admin Center.'})
 await requireSame(c.env,actor.project_id,'zendesk',account)
 const state=randomToken(),verifier=randomToken(),uri=new URL(ZENDESK_CALLBACK,String(c.env.APP_ORIGIN)).href
 await c.env.DB.batch([
  c.env.DB.prepare('DELETE FROM outside_desk_authorizations WHERE project_id=? AND (actor_id=? OR expires_at<?)').bind(actor.project_id,actor.actor_id,Date.now()),
  c.env.DB.prepare('INSERT INTO outside_desk_authorizations(state_hash,project_id,actor_id,session_hash,account,client_id,verifier_ciphertext,redirect_uri,expires_at) VALUES(?,?,?,?,?,?,?,?,?)')
   .bind(await hashToken(state),actor.project_id,actor.actor_id,actor.session_hash,account,clientId,await encryptToken(c.env,actor.project_id,verifier),uri,Date.now()+600000)])
 return c.json({url:zendeskConsentUrl(account,clientId,uri,state,await codeChallenge(verifier))})
})
/** Zendesk returns the browser here. The state works once, in the session and workspace that chose Connect. */
outsideDeskRoutes.get('/zendesk/callback',async c=>{
 const state=c.req.query('state')??''
 const row=await oncePerRequest(c.req.raw,'outside-desk-state',async()=>{
  const hash=await hashToken(state),row=await c.env.DB.prepare('SELECT * FROM outside_desk_authorizations WHERE state_hash=?').bind(hash).first<any>()
  if(!row)throw new HTTPException(403,{message:'This Zendesk sign-in is not valid or was already used. Choose Connect again.'})
  const actor=await requireActor(c),session=c.req.header('Authorization')?.replace(/^Bearer /,'')||c.req.header('Cookie')?.match(/(?:^|;\s*)h2h_session=([^;]+)/)?.[1]
  const member=await c.env.DB.prepare("SELECT 1 FROM memberships WHERE project_id=? AND user_id=? AND role IN ('owner','admin')").bind(row.project_id,actor.id).first()
  if(actor.id!==row.actor_id||!session||await hashToken(session)!==row.session_hash||!member)throw new HTTPException(403,{message:'Finish connecting in the same signed-in browser that chose Connect.'})
  if(!(await c.env.DB.prepare('DELETE FROM outside_desk_authorizations WHERE state_hash=?').bind(hash).run()).meta.changes)throw new HTTPException(409,{message:'This Zendesk sign-in was already used. Choose Connect again.'})
  return row
 })
 const done=(outcome:string)=>c.redirect(`/projects/${encodeURIComponent(row.project_id)}/outside-desk?zendesk=${outcome}`),code=c.req.query('code')
 if(row.expires_at<Date.now())return done('expired')
 if(!code)return done(c.req.query('error')?'denied':'failed')
 const kept=await oncePerRequest(c.req.raw,'outside-desk-grant',async()=>{
  try{
   await requireSame(c.env,row.project_id,'zendesk',row.account)
   const grant=await exchangeZendeskCode(row.account,row.client_id,code,row.redirect_uri,await decryptToken(c.env,row.project_id,row.verifier_ciphertext))
   await keepDesk(c,{projectId:row.project_id,actorId:row.actor_id},'zendesk',row.account,row.client_id,grant,false)
   return true
  }catch(error){
   if(!(error instanceof DeskError))throw error
   await recorded(c,row.project_id,row.actor_id,'connected',{reason:error.code,status:error.status??null},'failed').run()
   return false
  }
 })
 return done(kept?'connected':'failed')
})
outsideDeskRoutes.post(`${project}/freshdesk/connect`,async c=>{
 const actor=await importActor(c),given=await body(c),account=text(given.account).toLowerCase().replace(/^https:\/\//,'').replace(/\.freshdesk\.com.*$/,''),key=text(given.key)
 if(!SUBDOMAIN.test(account))throw new HTTPException(400,{message:'Enter only the first part of your Freshdesk address, for example acme for acme.freshdesk.com.'})
 if(!/^[\x21-\x7e]{10,200}$/.test(key))throw new HTTPException(400,{message:'Enter the API key from your Freshdesk profile.'})
 await requireSame(c.env,actor.project_id,'freshdesk',account)
 await keepDesk(c,{projectId:actor.project_id,actorId:actor.actor_id},'freshdesk',account,null,{access_token:key},true)
 return c.json({connected:true})
})

// Checking the directory can turn off a choice that is no longer eligible.
outsideDeskRoutes.post(`${project}/freshdesk/reviewer`,async c=>{
 const {actor,row}=await connected(c)
 c.header('Cache-Control','no-store')
 return c.json(await reviewerList(c.env,row,actor.actor_id))
})
outsideDeskRoutes.put(`${project}/freshdesk/reviewer`,async c=>{
 const {actor,row}=await connected(c),given=await body(c)
 await changeReviewer(c.env,row,actor.actor_id,given,recorded(c,actor.project_id,actor.actor_id,'reviewer_changed',{enabled:given?.choice!==null},undefined,{sql:'changes()=1',params:[]}))
 return c.json({changed:true})
})

outsideDeskRoutes.get(`${project}/people`,async c=>{const {row}=await connected(c);return c.json(await (await openDesk(c.env,row)).people())})
outsideDeskRoutes.put(`${project}/name`,async c=>{
 const {actor,row}=await connected(c),id=text((await body(c)).id),person=(await (await openDesk(c.env,row)).people()).people.find(one=>one.id===id)
 if(!person)throw new HTTPException(400,{message:'Choose one of the people in your desk.'})
 const same=sameDesk(row),[chosen]=await c.env.DB.batch([c.env.DB.prepare(`UPDATE outside_desks SET author_id=?,author_name=?,updated_at=? WHERE ${same.sql}`).bind(person.id,person.name,Date.now(),...same.params),
  recorded(c,actor.project_id,actor.actor_id,'name_chosen',{},undefined,{sql:'changes()=1',params:[]})])
 if(!chosen!.meta.changes)throw alreadyConnected(null)
 return c.json({answers_as:person})
})
/** The address is shown this once. Asking again makes a new one and ends the old one. */
outsideDeskRoutes.post(`${project}/hook`,async c=>{
 const {actor,row}=await connected(c),token=randomToken(),same=sameDesk(row)
 const [made]=await c.env.DB.batch([c.env.DB.prepare(`UPDATE outside_desks SET hook_hash=?,hook_seen_at=NULL,updated_at=? WHERE ${same.sql}`).bind(await hashToken(token),Date.now(),...same.params),
  recorded(c,actor.project_id,actor.actor_id,'hook_made',{},undefined,{sql:'changes()=1',params:[]})])
 if(!made!.meta.changes)throw alreadyConnected(null)
 return c.json({address:new URL('/api/outside-desk/hook/'+token,String(c.env.APP_ORIGIN)).href})
})
outsideDeskRoutes.post(`${project}/look`,async c=>{
 const {actor}=await connected(c)
 await c.env.JOBS.send({type:DESK_JOB,id:actor.project_id,projectId:actor.project_id})
 return c.json({looking:true},202)
})
outsideDeskRoutes.post(`${project}/rules`,async c=>{
 const {actor}=await connected(c),content=text((await body(c)).content)
 if(!content||content.length>500)throw new HTTPException(400,{message:'Write the rule in at most 500 characters.'})
 const added=await c.env.DB.prepare(`INSERT INTO outside_rules(id,project_id,content,source,created_at) SELECT ?,?,?,'owner',? WHERE (SELECT count(*) FROM outside_rules WHERE project_id=?)<100`).bind(crypto.randomUUID(),actor.project_id,content,Date.now(),actor.project_id).run()
 if(!added.meta.changes)throw new HTTPException(409,{message:'There are 100 rules already. Remove one first.'})
 return c.json({added:true},201)
})
outsideDeskRoutes.delete(`${project}/rules/:id`,async c=>{
 const {actor}=await connected(c)
 await c.env.DB.prepare('DELETE FROM outside_rules WHERE project_id=? AND id=?').bind(actor.project_id,c.req.param('id')).run()
 return c.json({removed:true})
})
outsideDeskRoutes.delete(project,async c=>{
 const {actor,row}=await connected(c) as {actor:Awaited<ReturnType<typeof importActor>>;row:DeskRow},desk={vendor:row.vendor,account:row.account}
 const key=await disconnect(c.env,row,guard=>recorded(c,actor.project_id,actor.actor_id,'disconnected',desk,undefined,guard))
 if(!key)throw alreadyConnected(null)
 // What became of the key is known only after the desk is gone, so it is an entry of its own.
 if(key!=='by_hand')await recorded(c,actor.project_id,actor.actor_id,'key_taken_back',{...desk,key},key==='revoked'?undefined:'failed').run()
 return c.json({connected:false,key})
})

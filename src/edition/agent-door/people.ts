import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {Actor,AppEnv,Env} from '../../platform/env'
import {requireActor} from '../../platform/auth'
import {accessSql,readAccess,type AccessRow} from '../../modules/access/gate'
import {liveProofSql,policyRoles} from '../../modules/identity/two-factor/state'
import type {PeopleAdapter,ToolContext} from '../../vendor/agent-base/modules/agent-door/index.ts'
import {sponsorNativeOwner} from './owner-claim-status'
import {installerApprovalGrant} from './hosted-approvals'
import {claimedInstallation} from './trust'
import {openedFromBusiness} from '../../modules/identity/business-open.mjs'
import {isWaiting} from './business-owner'

export interface LinkedProject {project_id:string;owner_user_id:string}
export const linkedProject=(env:Env)=>env.DB.prepare('SELECT project_id,owner_user_id FROM h2h_business_project WHERE singleton=1').first<LinkedProject>()
/** The link and the Business that owns the store, in one call to the database. */
async function linkAndOwner(env:Env,where=''){
 const [link,owner]=await env.DB.batch([env.DB.prepare('SELECT project_id,owner_user_id FROM h2h_business_project WHERE singleton=1'),env.DB.prepare('SELECT owner_id FROM bs_settings WHERE singleton=1'+where)])
 return {link:link!.results[0] as LinkedProject|undefined,owner:owner!.results[0] as {owner_id:string|null}|undefined}
}
const nativeCredential=`EXISTS(SELECT 1 FROM credentials credential WHERE credential.user_id=u.id)
 OR EXISTS(SELECT 1 FROM sessions session JOIN session_factors proof ON proof.token_hash=session.token_hash
 WHERE session.actor_id=u.id AND session.revoked_at IS NULL AND session.expires_at>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER) AND ${liveProofSql('proof')})`
/** Changes with this person's password, second factor, email, role and membership, and with the linked workspace. */
const accessVersion="coalesce((SELECT epoch FROM identity_recovery_epochs recovery WHERE recovery.user_id=u.id),0)||':'||b.project_id"
/** The owner proved who he is when he made a key. While it lives, its work does not wait for him to sign in again. */
const ownKey=`EXISTS(SELECT 1 FROM agent_door_installer_grants held WHERE held.sponsor=u.id AND held.agent GLOB 'own:*'
 AND held.revoked_at IS NULL AND held.expires_at>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER) AND held.kid=${accessVersion})`

async function projectPerson(env:Env,id:string,admission:string,params:(string|number)[]){
 const [found,member]=await env.DB.batch([env.DB.prepare(`SELECT u.id,u.email,u.name,m.role,p.id project_id,ps.settings_json,
 (${admission}) admitted,
 EXISTS(SELECT 1 FROM user_factors f WHERE f.user_id=u.id AND f.confirmed_at IS NOT NULL) has_factor
 FROM h2h_business_project b JOIN users u ON u.id=? JOIN memberships m ON m.project_id=b.project_id AND m.user_id=u.id JOIN projects p ON p.id=m.project_id
 LEFT JOIN project_settings ps ON ps.project_id=p.id WHERE b.singleton=1 AND json_extract(COALESCE(ps.settings_json,'{}'),'$.deleted_at') IS NULL AND json_extract(COALESCE(ps.settings_json,'{}'),'$.suspended_at') IS NULL`).bind(...params,id),env.DB.prepare(accessSql('(SELECT project_id FROM h2h_business_project WHERE singleton=1)')).bind(id)])
 const row=found!.results[0] as {id:string;email:string;name:string;role:Actor['role'];project_id:string;settings_json:string|null;has_factor:number;admitted:number}|undefined
 if(!row||!row.admitted)return null
 const access=readAccess(member!.results[0] as AccessRow|undefined)
 if(!access)return null
 const settings=JSON.parse(row.settings_json??'{}')
 if(policyRoles(settings.two_factor_roles).includes(access.base)&&!row.has_factor)return null
 return {person:{id:row.id,email:row.email,name:row.name,role:access.key,active:true},projectId:row.project_id,role:row.role,access}
}
export function nativeProjectPerson(env:Env,id:string,allowBusinessOwner=true,sponsor?:ToolContext['ownerSponsorGuard']){
 // Sponsor-bound work always needs the live proof, even for a password-backed owner.
 if(sponsor)return projectPerson(env,id,`m.role='owner' AND b.owner_user_id=u.id AND EXISTS(${sponsor.sql})`,sponsor.params)
 const admission=`(?=1 AND m.role='owner' AND (${ownKey} OR b.owner_user_id=u.id AND EXISTS(
   SELECT 1 FROM owner_setup o JOIN bs_settings bs ON bs.singleton=1
   WHERE o.singleton=1 AND o.claim_id=u.id AND bs.stopped=0 AND bs.owner_id IS NOT NULL
   AND json_extract(bs.document,'$.email')=u.email
  ))) OR ${nativeCredential}`
 return projectPerson(env,id,admission,[Number(allowBusinessOwner)])
}
export async function nativePerson(env:Env,id:string,allowBusinessOwner=true,sponsor?:ToolContext['ownerSponsorGuard']){
 return (await nativeProjectPerson(env,id,allowBusinessOwner,sponsor))?.person??null
}
/** Native cookies stay native cookies. Business JWT email is never passed here.
 * `owes` is the second step this browser has not finished, if that is all that is missing. */
export async function nativeSessionState(env:Env,request:Request):Promise<{actor:Actor|null;owes:'verify'|'enrol'|null}>{
 const state:{actor:Actor|null;owes:'verify'|'enrol'|null}={actor:null,owes:null}
 if(request.headers.has('Authorization'))return state
 const router=new Hono<AppEnv>()
 router.all('*',async c=>{
  try{const actor=await requireActor(c);if(actor.role!=='contact')state.actor=actor}
  catch(error){if(error instanceof HTTPException&&error.res)state.owes=(await error.res.clone().json().catch(()=>null) as {twoFactor?:'verify'|'enrol'}|null)?.twoFactor??null}
  return new Response(null,{status:204})
 })
 await router.fetch(request,env)
 return state
}
export const nativeSession=async(env:Env,request:Request)=>(await nativeSessionState(env,request)).actor

function hostedOwnerAdmission(env:Env,request:Request){
 if(env.RER_DEMO==='1'||!claimedInstallation(env)||
  env.RER_OWNER_CLAIM_APP_ORIGIN!==new URL(request.url).origin)return null
 const owner=sponsorNativeOwner(env)
 return {sql:`EXISTS(SELECT 1 FROM (${owner.sql}) claimed WHERE claimed.id=u.id)`,params:owner.params}
}

function sessionOwnerAdmission(env:Env,request:Request){
 const owner=hostedOwnerAdmission(env,request)
 if(!owner)return null
 const path=new URL(request.url).pathname
 const approval=request.method==='GET'?/^\/agents\/(?:api\/)?approvals\/([^/]+)$/.exec(path):
  request.method==='POST'?/^\/agents\/api\/approvals\/([^/]+)\/(?:approve|reject)$/.exec(path):null
 if(!approval)return null
 return {sql:`${owner.sql} AND EXISTS(SELECT 1 FROM agent_door_approvals a JOIN agent_door_installer_grants g
  ON ${installerApprovalGrant}
  WHERE a.id=? AND g.sponsor=u.id AND g.project_id=p.id)`,params:[...owner.params,approval[1]!]}
}

// Independently authenticated native people keep the ordinary Agents surface.
export async function hostedManagementSession(env:Env,request:Request){
 const owner=hostedOwnerAdmission(env,request)
 if(!owner)return null
 const actor=await nativeSession(env,request)
 if(actor?.role!=='owner')return null
 if(await projectPerson(env,actor.id,nativeCredential,[])||await openedFromBusiness(env,request))return null
 const linked=await projectPerson(env,actor.id,owner.sql,owner.params)
 return linked?.projectId===actor.projectId&&linked.person.role==='owner'?linked:null
}

/** The linked owner in a session that shows control of the installation and not that it is the owner: the claim or
 * `rer signin`. Whoever holds the deployment can open one, an agent included, so it reads what waits and never decides. */
export async function unprovenOwner(env:Env,request:Request){
 const actor=await nativeSession(env,request)
 if(actor?.role!=='owner')return null
 const linked=await projectPerson(env,actor.id,`m.role='owner' AND b.owner_user_id=u.id AND NOT (${nativeCredential})`,[])
 return linked?.projectId===actor.projectId&&linked.person.role==='owner'?linked:null
}

/** Whether this very session showed its person: a password, a mailed link or a second factor, or the owner's signed Open
 * from the Business. The claim and `rer signin` show only that somebody holds the deployment. */
export async function provesPerson(env:Env,request:Request){
 const security=(await nativeSession(env,request))?.security
 if(!security)return false
 return security.installation||security.factorMethod!==null&&security.factorMethod!=='installation'||await openedFromBusiness(env,request)
}

/** A teammate's session that holds the deployment and shows nobody. */
export const showsNobody=async(env:Env,request:Request)=>!!await nativeSession(env,request)&&!await provesPerson(env,request)

async function sessionPerson(env:Env,request:Request){
 const actor=await nativeSession(env,request)
 if(!actor)return null
 // Individual installer decisions use this cookie's own workspace factor.
 const owner=actor.role==='owner'?sessionOwnerAdmission(env,request):null
 // An owner who has just opened HappyToHelp from the Business needs no password here.
 const opened=actor.role==='owner'&&await openedFromBusiness(env,request)?"(m.role='owner' AND b.owner_user_id=u.id)":'0'
 const admission=`${nativeCredential} OR ${opened}${owner?` OR ${owner.sql}`:''}`
 const linked=await projectPerson(env,actor.id,admission,owner?.params??[])
 return linked?.projectId===actor.projectId?linked.person:null
}
export function happyPeople(env:Env):PeopleAdapter {
 const read=(id:string)=>nativePerson(env,id)
 return {
  person:read,
  async accessVersion(id){
   const row=await env.DB.prepare(`SELECT ${accessVersion} version FROM h2h_business_project b JOIN users u ON u.id=?
    JOIN memberships m ON m.project_id=b.project_id AND m.user_id=u.id WHERE b.singleton=1`).bind(id).first<{version:string}>()
   return row?.version??null
  },
  async businessStopped(){
   const state=await env.DB.prepare('SELECT stopped FROM bs_settings WHERE singleton=1').first<{stopped:number}>()
   return state?.stopped!==0
  },
  async sponsor({sub}){
   const {link,owner}=await linkAndOwner(env)
   if(!link||!owner)return null
   if(owner.owner_id===sub)return read(link.owner_user_id)
   const rows=await env.DB.prepare("SELECT operator_id FROM bs_team WHERE business_id=? AND state<>'conflict'").bind(sub).all<{operator_id:string|null}>()
   return rows.results.length===1&&rows.results[0].operator_id?read(rows.results[0].operator_id):null
  },
  session:request=>sessionPerson(env,request),
  businessRole:person=>person.role==='owner'?'owner':person.role==='admin'?'editor':null,
  async businessMember(person){
   const {link,owner:state}=await linkAndOwner(env,' AND stopped=0')
   if(!link||!state||!await read(person.id))return null
   if(link.owner_user_id===person.id&&state.owner_id&&!isWaiting(state.owner_id))return {id:state.owner_id,role:'owner'}
   const rows=await env.DB.prepare("SELECT business_id,business_role FROM bs_team WHERE operator_id=? AND state IN ('active','invited') AND business_id IS NOT NULL").bind(person.id).all<{business_id:string;business_role:string}>()
   return rows.results.length===1?{id:rows.results[0].business_id,role:rows.results[0].business_role==='admin'?'editor':null}:null
  },
 }
}

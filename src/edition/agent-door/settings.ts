import {createBusinessSettings,type TeamAdapter,type ManagedMember} from '../../vendor/agent-base/modules/business-settings/index.ts'
import {SettingsError} from '../../vendor/agent-base/modules/business-settings/types.ts'
import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {acceptsOwner} from './business-owner'
import {linkedProject} from './people.ts'

/** The opaque placeholder an erasure by v0.4.19 or earlier renamed a roster address to. */
const retiredForm=async(email:string)=>'erased:'+await hashToken(email.toLowerCase())

const unconfirmedAddress=async(env:Env,userId:string)=>(await env.DB.prepare("SELECT coalesce(json_extract(detail_json,'$.confirmed'),0) confirmed FROM audit_events WHERE actor_type='user' AND actor_id=? AND action='account.email_changed' ORDER BY at DESC LIMIT 1").bind(userId).first<{confirmed:number}>())?.confirmed===0

export function nativeTeam(env:Env):TeamAdapter {
 return {
  // Lets the roster module recognise an erased person a Business lists by real address with no member id.
  async retiredForms(email){return [await retiredForm(email)]},
  async ownerEmail(){const link=await linkedProject(env);return link?(await env.DB.prepare('SELECT email FROM users WHERE id=?').bind(link.owner_user_id).first<{email:string}>())?.email??null:null},
  async prepare({members,managed,guard}){
   const link=await linkedProject(env)
   if(!link)throw new SettingsError('native_project_link_required',409)
   const statements:D1PreparedStatement[]=[],rows:ManagedMember[]=[],desired=new Set(members.map(m=>m.email))
   // Read the durable anonymized account, not an in-memory denial list. The
   // module has already projected Business IDs onto the incoming email keys.
   const erased=new Set<string>()
   for(const row of managed)if(row.operatorId&&row.operatorId!==link.owner_user_id){
    const account=await env.DB.prepare('SELECT email FROM users WHERE id=?').bind(row.operatorId).first<{email:string}>()
    if(account?.email==='erased:'+row.operatorId)erased.add(row.operatorId)
   }
   // A larger invite is the Business's explicit new invitation. Any other listing of an erased person applies as
   // retired, and so does an erased row nobody lists: both are reported gone, so the module tombstones and purges them.
   const renewed=new Set<string>(),listedErased=new Set<string>()
   for(const member of members){
    const marker=await retiredForm(member.email)
    const previous=managed.find(row=>row.email===member.email||row.email===marker)
    if(!previous?.operatorId||!erased.has(previous.operatorId))continue
    if(member.invite>previous.invite)renewed.add(previous.operatorId)
    else listedErased.add(member.email)
   }
   for(const id of renewed)erased.delete(id)
   for(const previous of managed)if(!desired.has(previous.email)){
    if(previous.operatorId&&(renewed.has(previous.operatorId)||erased.has(previous.operatorId)))continue
    rows.push({...previous,state:'inactive'})
    if(previous.operatorId&&previous.operatorId!==link.owner_user_id){
     statements.push(env.DB.prepare(`DELETE FROM memberships WHERE project_id=? AND user_id=? AND role<>'owner' AND ${guard.sql}`).bind(link.project_id,previous.operatorId,...guard.args))
     statements.push(env.DB.prepare(`UPDATE sessions SET revoked_at=? WHERE project_id=? AND actor_id=? AND ${guard.sql}`).bind(Date.now(),link.project_id,previous.operatorId,...guard.args))
    }
   }
   for(const member of members){
    if(listedErased.has(member.email))continue
    const prior=managed.find(m=>m.email===member.email)
    const previous=prior?.operatorId&&renewed.has(prior.operatorId)?undefined:prior
    // An applied Business id retains its native id across an email change/reassignment.
    const existing=previous?.operatorId?await env.DB.prepare('SELECT id,email FROM users WHERE id=?').bind(previous.operatorId).first<{id:string;email:string}>():await env.DB.prepare('SELECT id,email FROM users WHERE lower(email)=?').bind(member.email).first<{id:string;email:string}>()
    if(previous?.operatorId&&!existing){rows.push({...previous,state:'inactive'});continue}
    if(existing?.id===link.owner_user_id){rows.push({email:member.email,operatorId:existing.id,invite:member.invite,state:'conflict'});continue}
    // A first binding by address needs an address the account's own mailbox proved. Profile changes made before
    // address confirmation (v0.4.56 and earlier) audited an unconfirmed account.email_changed: such an account is not bound.
    if(!previous?.operatorId&&existing&&await unconfirmedAddress(env,existing.id)){rows.push({email:member.email,operatorId:existing.id,invite:member.invite,state:'conflict'});continue}
    const id=existing?.id??crypto.randomUUID(),now=Date.now(),role=member.role==='admin'?'admin':'operator'
    const current=existing?await env.DB.prepare('SELECT role FROM memberships WHERE project_id=? AND user_id=?').bind(link.project_id,id).first<{role:string}>():null
    // Never overwrite independent native owner/custom role authority through roster sync.
    if(current?.role==='owner'){rows.push({email:member.email,operatorId:id,invite:member.invite,state:'conflict'});continue}
    const custom=existing?await env.DB.prepare('SELECT pr.base FROM member_roles mr JOIN project_roles pr ON pr.project_id=mr.project_id AND pr.id=mr.role_key WHERE mr.project_id=? AND mr.user_id=?').bind(link.project_id,id).first<{base:string}>():null
    if(role==='operator'&&custom?.base==='admin'){rows.push({email:member.email,operatorId:id,invite:member.invite,state:'conflict'});continue}
    // Erasure between prepare and commit must roll back the entire signed
    // document, including its copied personal data and managed-ledger writes.
    if(existing)statements.push(env.DB.prepare(`INSERT INTO bs_assert(value) SELECT CASE WHEN EXISTS(SELECT 1 FROM users WHERE id=? AND email=?) THEN 1 ELSE NULL END WHERE ${guard.sql}`).bind(existing.id,existing.email,...guard.args))
    if(!existing)statements.push(env.DB.prepare(`INSERT INTO users(id,email,name,created_at) SELECT ?,?,?,? WHERE ${guard.sql}`).bind(id,member.email,member.name,now,...guard.args))
    statements.push(env.DB.prepare(`INSERT INTO memberships(project_id,user_id,role) SELECT ?,?,? WHERE ${guard.sql} AND EXISTS(SELECT 1 FROM h2h_business_project WHERE singleton=1 AND project_id=? AND owner_user_id=?) ON CONFLICT(project_id,user_id) DO UPDATE SET role=excluded.role WHERE memberships.role<>'owner'`).bind(link.project_id,id,role,...guard.args,link.project_id,link.owner_user_id))
    const admitted=existing&&await env.DB.prepare('SELECT 1 FROM credentials WHERE user_id=? UNION SELECT 1 FROM sessions WHERE actor_id=? AND revoked_at IS NULL AND expires_at>?').bind(id,id,now).first()
    rows.push({email:member.email,operatorId:id,invite:member.invite,state:admitted?'active':'invited'})
   }
   return {statements,rows,gone:[...erased],async afterCommit(){}}
  },
 }
}
export function happySettings(env:Env,team:TeamAdapter=nativeTeam(env)){return createBusinessSettings({db:env.DB,trust:typeof env.RER_BUSINESS_TRUST==='string'?env.RER_BUSINESS_TRUST:null,business:{settings:1,values:['display_name'],team:{roles:{admin:'admin',member:'operator'}}},team,acceptsOwner:acceptsOwner(env)})}

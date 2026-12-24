// The owner opens HappyToHelp from the Business. Base owns the first form post and the signed statement; the second
// post below starts the same native session as every other way in. The statement stays in the owner's browser, sealed
// to that session, and is checked again at every decision: this store never holds it.
import {businessOpen} from '../operator-auth/accounts/business-open.mjs'
import {clearedOpenCookie,openCookie,openFrom} from '../operator-auth/accounts/open-cookie.mjs'
import {AuthError} from '../operator-auth/errors.mjs'
import {constantEqual,hashToken as keyedHash} from '../operator-auth/crypto.mjs'
import {requirePost} from '../operator-auth/http.mjs'
import {readInput} from '../operator-auth/input.mjs'
import {businessOpenProof} from '../owner-claim/business-open.mjs'
import {hashToken} from '../../platform/auth.ts'
import {installationTrust} from '../../edition/agent-door/trust.ts'
import {requestLanding} from '../../edition/agent-door/open-landing.ts'
import {ownerLanding} from './owner-landing.mjs'
import {openReturn} from './open-return.ts'
import {newSession,SESSION_PROOF_MS,sessionCookie,signedInAt} from './session.ts'

export {clearedOpenCookie}
const openId=/^business_open:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const live=`FROM oa_business_opens g JOIN h2h_first_owner o ON o.id=g.operator_id AND o.version=g.operator_version
 WHERE g.consumed_at IS NULL AND g.tool_origin=? AND g.created_at<=? AND g.expires_at>? AND g.expires_at-g.created_at BETWEEN 1 AND 60000`
const invalid=()=>new AuthError('invalid_or_expired',400)

const keyed=env=>(purpose,value)=>{
 if(typeof env.SESSION_SECRET!=='string'||!env.SESSION_SECRET.trim())throw new AuthError('auth_unavailable',503)
 return keyedHash(env.SESSION_SECRET,purpose,value)
}
/** The pages at which a signed Open can land, by the name its statement gives them. They are fixed here and lie in the owner's own
 * workspace: the Business names one and never sends an address. */
const destinations={'outside-desk':projectId=>`/projects/${encodeURIComponent(projectId)}/outside-desk`}
/** What a signed Open is checked against, or null for an installation that no Business deployed. */
export function openProof(env){
 const trust=installationTrust(env,env.APP_ORIGIN)
 return trust&&businessOpenProof({db:env.DB,trust,doorKey:trust.installationId,destinations:Object.keys(destinations)})
}
/** An Open is for one waiting request or for one page. A statement that names a page beside a request counts for neither. */
const oneIntent=(proof,approval)=>!proof||approval===undefined?proof:{...proof,async verify(signed,given){
 const open=await proof.verify(signed,given)
 return open?.destination===undefined?open:null
}}
const nativeToken=request=>request.headers.get('cookie')?.match(/(?:^|;\s*)h2h_session=([^;]+)/)?.[1]

/** The Business may name the request that the owner pressed, in a field `approval` of its form. Base's step takes no other
 * field than its own, so this carries the name past it into the second form. It is an id and gives no right to anything:
 * one that is badly formed goes on as an empty name, which leads to the list of what waits. */
async function beginAt(request,begin){
 if(request.method!=='POST'||request.headers.get('content-type')?.split(';')[0]!=='application/x-www-form-urlencoded'){
  const response=await begin(request)
  if(request.method==='HEAD'&&response.headers.has('RER-Business-Open-Signed')){
   response.headers.set('RER-Business-Open-Approval','1')
   response.headers.set('RER-Business-Open-Destinations',Object.keys(destinations).join(', '))
  }
  return response
 }
 const {approval,...input}=await readInput(request),headers=new Headers(request.headers);headers.delete('content-length')
 const response=await begin(new Request(request.url,{method:'POST',headers,body:new URLSearchParams(input).toString()}),approval)
 if(approval===undefined||response.status!==200)return response
 const field=`<input type="hidden" name="approval" value="${/^[0-9a-f-]{36}$/.test(approval)?approval:''}">`
 return new Response((await response.text()).replace('</form>',field+'</form>'),response)
}

/** The two account operations of an Open, for createAuthHandler. `limit` counts one attempt of this caller. */
export function businessOpenDoor(env,limit){
 const db=env.DB,origin=env.APP_ORIGIN,local=env.H2H_LOCAL==='true'
 const config={origin,local,secure:origin?.startsWith('https://')===true},hash=keyed(env)
 const base=approval=>businessOpen({config,clock:Date.now,sessions:{hash},limit,businessOpenProof:oneIntent(openProof(env),approval),
  store:{first:(sql,args=[])=>db.prepare(sql).bind(...args).first()}})
 return {
  begin:request=>beginAt(request,(request,approval)=>base(approval).begin(request)),
  async complete(request,input){
   requirePost(request,config)
   const {businessOpen:id,signed,approval,...others}=input
   if(!config.secure||local||Object.keys(others).length||typeof id!=='string'||!openId.test(id)||'signed' in input&&typeof signed!=='string'||'approval' in input&&typeof approval!=='string')throw invalid()
   if(request.headers.get('sec-fetch-mode')!=='navigate'||request.headers.get('sec-fetch-dest')!=='document')throw new AuthError('invalid_origin',403)
   await limit()
   const grant=await db.prepare(`SELECT g.*,o.project_id ${live} AND g.id=?`).bind(origin,Date.now(),Date.now(),id).first()
   const name=`__Host-business-open-${id.slice('business_open:'.length)}=`
   const kept=(request.headers.get('cookie')??'').split(';').map(part=>part.trim()).filter(part=>part.startsWith(name))
   if(!grant||kept.length!==1||!constantEqual(kept[0].slice(name.length),await hash('business-open',JSON.stringify([grant.id,grant.token_hash,
    grant.operator_id,grant.operator_version,grant.issuer_origin,grant.tool_origin,grant.created_at,grant.expires_at]))))throw invalid()
   const token=nativeToken(request)
   const current=token&&await db.prepare('SELECT actor_id FROM sessions WHERE token_hash=? AND revoked_at IS NULL AND expires_at>?').bind(await hashToken(token),Date.now()).first()
   if(current&&current.actor_id!==grant.operator_id)throw new AuthError('account_mismatch',403)
   const now=Date.now(),{token:session,expiresAt}=newSession(now),sessionHash=await hashToken(session)
   // An Open without a statement signs in and proves nothing more. One that carries a wrong statement is refused.
   let page
   if(signed!==undefined){
    const open=await oneIntent(openProof(env),approval)?.verify(signed,{openId:id,at:Math.floor(now/1000)})
    if(!open||open.iss!==grant.issuer_origin)throw invalid()
    page=destinations[open.destination]?.(grant.project_id)
   }
   // The page or the request that the Business names, else the address under /agents that this browser came from.
   const landing=await ownerLanding(env,grant.operator_id,grant.project_id,approval===undefined?page??openReturn(request):await requestLanding(env,grant.operator_id,approval))
   const [admission]=await db.batch([
    db.prepare(`INSERT INTO sessions(token_hash,actor_id,project_id,role,expires_at) SELECT ?,o.id,o.project_id,o.role,?
      ${live} AND g.id=? AND g.token_hash=? AND o.project_id=? RETURNING actor_id`)
     .bind(sessionHash,expiresAt,origin,now,now,id,grant.token_hash,grant.project_id),
    db.prepare('UPDATE oa_business_opens SET consumed_at=? WHERE id=? AND consumed_at IS NULL AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=?)').bind(now,id,sessionHash),
    db.prepare(`INSERT INTO audit_events(id,project_id,at,category,action,outcome,actor_type,actor_id,source,target_type,target_id,detail_json)
      SELECT ?,project_id,?,'auth','sign_in.business_open_accepted','succeeded','user',actor_id,'dashboard','member',actor_id,json_object('signed',json(?))
      FROM sessions WHERE token_hash=?`).bind(crypto.randomUUID(),now,String(signed!==undefined),sessionHash),
   ])
   if(admission.results.length!==1)throw invalid()
   return {cookie:sessionCookie(session,request.url),returnTo:landing,
    proofCookie:signed===undefined?clearedOpenCookie:await openCookie({config:{sessionMaxSeconds:SESSION_PROOF_MS/1000},hash},{hash:sessionHash},id,signed)}
  },
 }
}

/** Whether a signed Open from the running Business began this very session, for the owner it links now, no longer than
 * `within` ago. The session may go on for weeks. What the Open shows ends after a day. */
export async function openedFromBusiness(env,request,within=SESSION_PROOF_MS){
 const token=nativeToken(request)
 if(!token||!request.headers.get('cookie').includes('__Host-business-open-proof='))return false
 const hash=await hashToken(token),open=await openFrom({hash:keyed(env)},request,{hash})
 if(!open)return false
 const session=await env.DB.prepare(`SELECT s.expires_at FROM sessions s JOIN h2h_first_owner o ON o.id=s.actor_id AND o.project_id=s.project_id
  WHERE s.token_hash=? AND s.role='owner' AND s.revoked_at IS NULL AND s.expires_at>?`).bind(hash,Date.now()).first()
 if(!session)return false
 // A session from before 0.4.129 has a fixed end, a day after its Open.
 const at=signedInAt(token)??session.expires_at-86400000
 return at>Date.now()-within&&await openProof(env)?.verify(open.signed,{openId:open.openId,at:Math.floor(at/1000)})!=null
}

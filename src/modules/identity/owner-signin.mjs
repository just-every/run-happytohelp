// Base owns the confirmation form, strict body parsing and redirects. Its two
// account operations below admit the same native session as the password door.
import {createAuthHandler} from '../operator-auth/routes.mjs'
import {configureBranding} from '../operator-auth/branding.mjs'
import {AuthError} from '../operator-auth/errors.mjs'
import {validToken} from '../operator-auth/crypto.mjs'
import {requireOrigin,requirePost} from '../operator-auth/http.mjs'
import {ownerSigninDigest,OWNER_SIGNIN_SECONDS} from '../operator-auth/owner-signin-grant.mjs'
import {identity} from '../../site/identity.ts'
import {clientAddress} from '../../platform/rate-limits.ts'
import {hashToken} from '../../platform/auth.ts'
import {serverSecret} from '../../platform/db.ts'
import {linkOrigin,magicLinkLimit} from './magic-link.ts'
import {sessionCookie} from './session.ts'
import {signInFactor} from './two-factor/sign-in.ts'

const lifetime=OWNER_SIGNIN_SECONDS*1000
const liveGrant=`FROM oa_owner_signins g JOIN oa_operators o
 ON o.id=g.operator_id AND o.version=g.operator_version AND o.project_id=g.project_id
 WHERE g.token_hash=? AND g.consumed_at IS NULL AND g.created_at<=?
 AND g.expires_at>? AND g.expires_at<=g.created_at+?`
const presentation=configureBranding({productName:identity.product,signInPath:identity.signInPath,accentColor:'#067b76',theme:identity.theme,mark:identity.mark})

export function handleOwnerSignin(context){
 const {env}=context
 const db=env.DB,local=env.H2H_LOCAL==='true'
 const config={origin:local?env.APP_ORIGIN:linkOrigin(env),local}
 const findGrant=(digest,now)=>db.prepare(`SELECT o.id,o.project_id,g.expires_at ${liveGrant}`).bind(digest,now,now,lifetime).first()
 return createAuthHandler({
  presentation,
  async previewOwnerSignIn(request,token){
   requireOrigin(request,config)
   if(!validToken(token))return null
   const now=Date.now()
   const grant=await findGrant(await ownerSigninDigest(token),now)
   return grant?{kind:'owner',expiresInMinutes:Math.ceil((grant.expires_at-now)/60000)}:null
  },
  async confirmOwnerSignIn(request,{token}){
   requirePost(request,config)
   const invalid=()=>new AuthError('invalid_or_expired',400)
   try{await magicLinkLimit(db,'owner-signin:'+clientAddress(context.req),60)}
   catch(error){if(error.status===429)throw new AuthError('rate_limited',429);throw error}
   if(!validToken(token))throw invalid()
   const digest=await ownerSigninDigest(token)
   const grant=await findGrant(digest,Date.now())
   if(!grant)throw invalid()
   // Prepare the native redirect before spending the link. The batch rechecks
   // owner, revision, workspace and expiry, and protected routes enforce live MFA.
   const factor=await signInFactor(db,grant.id,grant.project_id,'owner')
   const session=serverSecret(),sessionHash=await hashToken(session),now=Date.now()
   // D1 serializes the batch. The conditional insert is the admission check.
   // Only its winning session can consume the grant or record a successful login.
   const [admission]=await db.batch([
    db.prepare(`INSERT INTO sessions(token_hash,actor_id,project_id,role,expires_at)
      SELECT ?,o.id,o.project_id,o.role,? ${liveGrant} RETURNING actor_id`)
      .bind(sessionHash,now+86400000,digest,now,now,lifetime),
    db.prepare('UPDATE oa_owner_signins SET consumed_at=? WHERE token_hash=? AND consumed_at IS NULL AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=?)')
      .bind(now,digest,sessionHash),
    // An owner link is fresh primary proof. Accounts with an enrolled factor
    // still need to prove it, and this method never proves mailbox control.
    db.prepare(`INSERT INTO session_factors(token_hash,user_id,method,verified_at)
      SELECT token_hash,actor_id,'owner_link',? FROM sessions s WHERE s.token_hash=?
      AND NOT EXISTS(SELECT 1 FROM user_factors WHERE user_id=s.actor_id AND confirmed_at IS NOT NULL)`)
      .bind(now,sessionHash),
    db.prepare(`INSERT INTO audit_events(id,project_id,at,category,action,outcome,actor_type,actor_id,source,target_type,target_id,detail_json)
      SELECT ?,project_id,?,'auth','sign_in.owner_link_accepted','succeeded','user',actor_id,'dashboard','member',actor_id,'{}'
      FROM sessions WHERE token_hash=?`).bind(crypto.randomUUID(),now,sessionHash),
   ])
   if(admission.results.length!==1)throw invalid()
   return {cookie:sessionCookie(session,request.url),returnTo:factor?'/two-factor?returnTo=%2Fsetup':'/setup'}
  },
 })(context.req.raw)
}

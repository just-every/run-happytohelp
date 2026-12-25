import {verifyRerGrant} from '../../modules/import-kit/src/door/grants'
import type {Env} from '../../platform/env'
import {ownerClaimStatusResponse,type OwnerClaimStatusTrust} from '../../vendor/owner-claim-base/foundation/runtime/owner-claim-status'
import {ownerAnswer} from '../../vendor/owner-claim-base/modules/owner-claim/owner-proof.mjs'
import {signinMailReaches} from '../../modules/identity/two-factor/email-step-up'
import {mailNotLeaving} from './mail-arrival'
import {installationTrust} from './trust'
import {BUSINESS_OWNER_PAGE,businessOwner} from './business-owner'

const ownerEmail=(env:Env)=>String(env.H2H_SETUP_OWNER_EMAIL||env.OWNER_EMAIL||'').trim().toLowerCase()

export function sponsorNativeOwner(env:Env){
 const installationId=String(env.RER_OWNER_CLAIM_INSTALLATION_ID??'')
 const email=ownerEmail(env)
 return {sql:`SELECT owner.id,owner.email FROM h2h_agent_sponsor_owner owner
  WHERE owner.email=? AND owner.email<>'' AND NOT EXISTS(
   SELECT 1 FROM h2h_import_door_claim custody WHERE custody.installation_id=?
    AND (custody.owner_id<>owner.id OR custody.project_id<>owner.project_id))`,params:[email,installationId]}
}

/** Whether the owner gets in on this tool's own sign-in page now, without an agent: with a password, or with a link this installation
 * can mail to them. A passkey is only the second step here, after one of those, so by itself it opens nothing. Undefined while the
 * mail provider confirms none of the newest messages: a link may or may not arrive. */
async function ownerCanSignIn(env:Env,ownerId:string):Promise<boolean|undefined>{
 const owner=await env.DB.prepare('SELECT owner.email,owner.project_id,EXISTS(SELECT 1 FROM credentials WHERE user_id=owner.id) has_password FROM h2h_first_owner owner WHERE owner.id=?')
  .bind(ownerId).first<{email:string;project_id:string;has_password:number}>()
 if(owner?.has_password)return true
 if(!owner||!await signinMailReaches(env,owner.email))return false
 return (await mailNotLeaving(env,owner.project_id)).not_leaving?undefined:true
}

/** What the refusal of a grant means when only its owner is another than the one here: the Business has a new owner whom nobody accepted yet.
 * Every other part of it is checked first, so it says so to the Business alone. */
async function newOwner(request:Request,env:Env,trust:OwnerClaimStatusTrust){
 let email:unknown
 try{email=JSON.parse(atob((request.headers.get('authorization')??'').split('.')[1]!.replaceAll('-','+').replaceAll('_','/'))).email}catch{return null}
 if(typeof email!=='string'||email===trust.expectedEmail||!await businessOwner(env))return null
 try{await verifyRerGrant(request,{...trust,expectedEmail:email},'owner-claim-status')}catch{return null}
 const url=trust.appOrigin+BUSINESS_OWNER_PAGE
 return Response.json({error:'business_owner_changed',url,message:`HappyToHelp belongs to another owner than the one this Business names. If the Business has a new owner, HappyToHelp’s own owner first accepts them at ${url}. Nothing the Business sends can do it. Then pair HappyToHelp again.`},
  {status:403,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','rer-owner-claim-door':'seed'}})
}

export async function ownerClaimStatus(request:Request,env:Env){
 const installationId=String(env.RER_OWNER_CLAIM_INSTALLATION_ID??'')
 const trusted=()=>{
  if(env.RER_DEMO==='1')return null
  const trust=installationTrust(env,String(env.APP_ORIGIN??env.RER_OWNER_CLAIM_APP_ORIGIN??''))
  return trust&&{...trust,expectedEmail:ownerEmail(env)}
 }
 const answer=await ownerClaimStatusResponse(request,{
  trust:trusted,
  verify:verifyRerGrant,
  proof:{answer:ownerAnswer,secret:env.RER_OWNER_PROOF_SECRET as string|undefined,
   // Without a configured address the sign-in page uses its own, so the answer does too.
   canSignIn:ownerId=>ownerCanSignIn({...env,APP_ORIGIN:env.APP_ORIGIN||new URL(request.url).origin},ownerId)},
  // The operator directory can outlive a native membership. Fence the shared
  // read with the current owner and workspace in the same SQLite snapshot.
  db:{prepare:sql=>env.DB.prepare(`WITH oa_operators AS (
   SELECT directory.* FROM main.oa_operators directory
   JOIN h2h_first_owner owner ON owner.id=directory.id AND owner.project_id=directory.project_id
  ) ${sql}`)},
  doorKey:installationId,
  importDoor:env.RER_IMPORT_DOOR==='on'?undefined:{sql:'0'},
  deployment:env,
 })
 return answer.status===403&&await newOwner(request,env,trusted()!)||answer
}

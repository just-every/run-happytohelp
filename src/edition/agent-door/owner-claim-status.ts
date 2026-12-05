import {verifyRerGrant} from '../../modules/import-kit/src/door/grants'
import type {Env} from '../../platform/env'
import {ownerClaimStatusResponse} from '../../vendor/owner-claim-base/foundation/runtime/owner-claim-status'
import {installationTrust} from './trust'

const ownerEmail=(env:Env)=>String(env.H2H_SETUP_OWNER_EMAIL||env.OWNER_EMAIL||'').trim().toLowerCase()

export function sponsorNativeOwner(env:Env){
 const installationId=String(env.RER_OWNER_CLAIM_INSTALLATION_ID??'')
 const email=ownerEmail(env)
 return {sql:`SELECT owner.id,owner.email FROM h2h_agent_sponsor_owner owner
  WHERE owner.email=? AND owner.email<>'' AND NOT EXISTS(
   SELECT 1 FROM h2h_import_door_claim custody WHERE custody.installation_id=?
    AND (custody.owner_id<>owner.id OR custody.project_id<>owner.project_id))`,params:[email,installationId]}
}

export function ownerClaimStatus(request:Request,env:Env){
 const installationId=String(env.RER_OWNER_CLAIM_INSTALLATION_ID??'')
 return ownerClaimStatusResponse(request,{
  trust:()=>{
   if(env.RER_DEMO==='1')return null
   const origin=String(env.APP_ORIGIN??env.RER_OWNER_CLAIM_APP_ORIGIN??'')
   const trust=installationTrust(env,origin)
   return trust&&{...trust,expectedEmail:ownerEmail(env)}
  },
  verify:verifyRerGrant,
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
}

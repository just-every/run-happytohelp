import {verifyRerGrant} from '../../modules/import-kit/src/door/grants'
import type {Env} from '../../platform/env'
import {ownerClaimStatusResponse} from '../../vendor/owner-claim-base/foundation/runtime/owner-claim-status'
import {installationTrust} from './trust'

export function ownerClaimStatus(request:Request,env:Env){
 const installationId=String(env.RER_OWNER_CLAIM_INSTALLATION_ID??'')
 return ownerClaimStatusResponse(request,{
  trust:()=>{
   if(env.RER_DEMO==='1')return null
   const origin=String(env.APP_ORIGIN??env.RER_OWNER_CLAIM_APP_ORIGIN??'')
   const trust=installationTrust(env,origin)
   return trust&&{...trust,expectedEmail:String(env.H2H_SETUP_OWNER_EMAIL||env.OWNER_EMAIL||'').trim().toLowerCase()}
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

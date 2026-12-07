import type {Env} from '../../platform/env'
import {workspaceFactorMetSql} from '../../modules/identity/two-factor/workspace-policy'
import {installationTrust} from './trust'

// The signed Business settings and native owner membership must identify the
// same workspace. A role label, a caller's email, or the envelope alone cannot.
export async function effectOwner(env:Env,business:string,installation:string){
 const origin=String(env.APP_ORIGIN??env.RER_OWNER_CLAIM_APP_ORIGIN??'')
 const trust=installationTrust(env,origin)
 if(env.RER_DEMO==='1'||!trust||trust.installationId!==installation)return null
 const from=`FROM bs_settings bs JOIN h2h_business_project link ON link.singleton=1
  JOIN owner_setup setup ON setup.singleton=1 AND setup.claim_id=link.owner_user_id
  JOIN memberships m ON m.project_id=link.project_id AND m.user_id=link.owner_user_id AND m.role='owner'
  JOIN users owner ON owner.id=m.user_id
  LEFT JOIN project_settings ps ON ps.project_id=m.project_id
  WHERE bs.singleton=1 AND bs.stopped=0 AND bs.owner_id=json_extract(bs.document,'$.owner_id')
  AND json_extract(bs.document,'$.business')=? AND json_extract(bs.document,'$.sub')=?
  AND json_extract(bs.document,'$.iss')=? AND json_extract(bs.document,'$.aud')=?
  AND json_extract(bs.document,'$.email')=owner.email COLLATE NOCASE
  AND json_extract(ps.settings_json,'$.deleted_at') IS NULL
  AND json_extract(ps.settings_json,'$.suspended_at') IS NULL
  AND ${workspaceFactorMetSql('m.project_id','m.user_id')}`
 const values=[business,installation,trust.issuer,origin]
 const row=await env.DB.prepare('SELECT bs.owner_id owner,owner.id nativeOwner,link.project_id project '+from)
  .bind(...values).first<{owner:string;nativeOwner:string;project:string}>()
 if(!row)return null
 return {...row,guard:{sql:`EXISTS(SELECT 1 ${from} AND bs.owner_id=? AND owner.id=? AND link.project_id=?)`,
  values:[...values,row.owner,row.nativeOwner,row.project]}}
}

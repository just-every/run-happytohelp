import type {Env} from '../../platform/env'
import {workspaceFactorMetSql} from '../../modules/identity/two-factor/workspace-policy'
import {sponsorNativeOwner} from './owner-claim-status'

export function hostedOwnerScope(env:Env,ownerId:string,projectId:string){
 const owner=sponsorNativeOwner(env)
 return {sql:`EXISTS(SELECT 1 FROM (${owner.sql}) current
  JOIN h2h_business_project link ON link.singleton=1 AND link.owner_user_id=current.id
  WHERE current.id=? AND link.project_id=? AND ${workspaceFactorMetSql('link.project_id','current.id')})`,
  params:[...owner.params,ownerId,projectId]}
}

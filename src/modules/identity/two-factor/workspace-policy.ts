import {HTTPException} from 'hono/http-exception'
import type {Actor} from '../../../platform/env'
import {jsonResponse} from '../../../platform/json-response'

/** SQL: the account `user` meets workspace `project`'s two-factor policy. Sign-in checks the policy of the session's
 * own workspace only (platform/auth.ts); a read that selects another workspace's rows applies this too. An account
 * with a confirmed factor already proves it on every session, so only an account without one can miss it: when the
 * workspace's policy covers the account's role there (a collaborator role counts as collaborator). Both arguments are
 * SQL expressions supplied by code. */
export const workspaceFactorMetSql=(project:string,user:string)=>`(EXISTS(SELECT 1 FROM user_factors policy_factor WHERE policy_factor.user_id=${user} AND policy_factor.confirmed_at IS NOT NULL) OR NOT EXISTS(SELECT 1 FROM memberships policy_member JOIN project_settings policy_settings ON policy_settings.project_id=policy_member.project_id LEFT JOIN member_roles policy_assignment ON policy_assignment.project_id=policy_member.project_id AND policy_assignment.user_id=policy_member.user_id LEFT JOIN project_roles policy_role ON policy_role.project_id=policy_assignment.project_id AND policy_role.id=policy_assignment.role_key, json_each(policy_settings.settings_json,'$.two_factor_roles') policy_required WHERE policy_member.project_id=${project} AND policy_member.user_id=${user} AND policy_required.value=CASE WHEN policy_assignment.role_key='collaborator' OR policy_role.base='collaborator' THEN 'collaborator' ELSE policy_member.role END))`

/** The local installation entry is exempt, as it is from the session check. */
export const factorPolicyApplies=(actor:Actor)=>!actor.security?.installation

export function workspaceFactorRequired():never{
 throw new HTTPException(403,{res:jsonResponse({error:'This workspace requires two-factor sign-in. Set it up to continue.',code:'two_factor_required',twoFactor:'enrol'},403)})
}

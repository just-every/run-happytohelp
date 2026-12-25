import type {Env} from '../../../platform/env'
import {withOwnerAddress} from '../../../platform/owner-address'
import {refuse,type Predicate} from './common'
// Native recovery and rer grants use the same live, unambiguous setup owner.
const anchorSql='SELECT id AS user_id,project_id,email FROM h2h_first_owner'
export interface Anchor {user_id:string;project_id:string;email:string}
export function firstOwnerPredicate(env:Env,userId:string,projectId:string):Predicate{
 const email=String(env.H2H_SETUP_OWNER_EMAIL||env.OWNER_EMAIL||'').trim().toLowerCase()
 return {sql:`EXISTS(SELECT 1 FROM (${anchorSql}) a WHERE a.user_id=? AND a.project_id=? AND (?='' OR lower(a.email)=?))`,args:[userId,projectId,email,email]}
}
export async function anchorState(env:Env):Promise<{anchor:'bound'|'sentinel'|'ambiguous';owner?:Anchor}>{
 const singleton=await env.DB.prepare('SELECT claim_id FROM owner_setup WHERE singleton=1').first<{claim_id:string}>()
 if(singleton?.claim_id==='existing-installation')return {anchor:'sentinel'}
 const rows=(await env.DB.prepare(anchorSql).all<Anchor>()).results
 if(rows.length!==1)return {anchor:'ambiguous'}
 const predicate=firstOwnerPredicate(await withOwnerAddress(env),rows[0].user_id,rows[0].project_id)
 if(!(await env.DB.prepare(`SELECT 1 WHERE ${predicate.sql}`).bind(...predicate.args).first()))return {anchor:'ambiguous'}
 return {anchor:'bound',owner:rows[0]}
}
export async function firstOwner(env:Env){const state=await anchorState(env);if(!state.owner)refuse(409,'installation_owner_binding_required');return state.owner}

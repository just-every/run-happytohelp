import type {Env} from '../../../platform/env'
import {ToolRefusal,type ToolContext} from '../../../vendor/agent-base/modules/agent-door/index'
import {agentAuthority,nativeAgentAuthority,type NativeAgentAuthority} from '../../../platform/agent-authority'
import {agentImportAccess} from '../../move-in/door/agent-run'
import {firstOwnerPredicate,expectedOwnerEmail,type AdoptionPrincipal} from '../adoption/authority'
import {getCustody,CustodyError} from '../custody'
import {readCustodyManifest,requireV2Capability} from '../package-in/v2'
import {AdoptionError} from '../adoption/errors'
import {WorkerImportError} from '../worker/errors'
import {PackageError} from '../package-in/errors'
import type {RunActor,RunPackage} from '../worker/control'
import {agentPrincipal} from './principal'

export interface LegacyAgentAccess {principal:AdoptionPrincipal;actor:RunActor;authority:NativeAgentAuthority}

/** The owner's Business agent under the ordinary import grant: the door's
 * import scope and consent, the claimed import door, the original installation
 * owner as its sponsor, and the native first-owner checks every batch repeats. */
export async function legacyAgentAccess(env:Env,ctx:ToolContext,tool:string):Promise<LegacyAgentAccess>{
 const {actor,binding}=await agentImportAccess(env,ctx)
 if(actor.id!==binding.owner_id||actor.role!=='owner')throw new ToolRefusal('permission_denied')
 const authority=await agentAuthority(env,actor,ctx,tool,'data.import')
 const principal={actorId:actor.id,sessionHash:agentPrincipal(ctx.agent.id,ctx.consent!),setupProjectId:binding.project_id,expectedEmail:expectedOwnerEmail(env)}
 const owner=firstOwnerPredicate(principal),native=authority[nativeAgentAuthority]
 if(!(await env.DB.prepare(`SELECT EXISTS(${owner.sql}) AND EXISTS(${native.sql}) ok`).bind(...owner.params,...native.params).first<{ok:number}>())?.ok)throw new ToolRefusal('permission_denied')
 await refusals(()=>requireV2Capability(env))
 return {principal,actor:{project_id:binding.project_id,actor_id:actor.id,session_hash:principal.sessionHash},authority}
}

/** A v2 package held for this workspace only. Others' packages do not exist here. */
export async function agentPackage(env:Env,{actor}:LegacyAgentAccess,sha:string,readPackage=true):Promise<RunPackage>{
 const held=await getCustody(env.DB,sha)
 if(!held||held.custody_project_id!==actor.project_id||held.cleanup_only||held.mapping_policy_version!==2)throw new ToolRefusal('not_found')
 const manifest=readPackage?await refusals(()=>readCustodyManifest(env,actor.project_id,sha,{projectId:actor.project_id,actorId:actor.actor_id,sessionHash:actor.session_hash})):undefined
 return {sha,id:`legacy-package:${sha}`,version:2,manifest:manifest!,held}
}

/** Native refusals reach the agent as their stable codes. */
export async function refusals<T>(run:()=>Promise<T>):Promise<T>{
 try{return await run()}catch(error){
  if(error instanceof AdoptionError||error instanceof WorkerImportError||error instanceof CustodyError||error instanceof PackageError)throw new ToolRefusal(error.code)
  throw error
 }
}

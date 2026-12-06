import type {Actor,Env} from '../../platform/env'
import type {SqlGuard} from '../../platform/integration-authority'
import {hashToken} from '../../platform/auth'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'
import {draftCandidates} from './draft-candidates'

export interface DraftWake {wake_key:string;grant_id:string|null;conversation_id:string|null;current:number}

export async function draftWake(env:Env,key:string|null,grantId:string){
 if(!key||!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(key))return null
 const canonical=key.toLowerCase()
 const wake=await env.DB.prepare('SELECT wake_key,grant_id,conversation_id,current FROM h2h_draft_work_wakes WHERE wake_key IN (?,?)')
  .bind(canonical,await hashToken(canonical)).first<DraftWake>()
 if(wake && canonical!==key)throw new ToolRefusal('invalid_arguments')
 if(wake?.grant_id && wake.grant_id!==grantId)throw new ToolRefusal('insufficient_scope')
 return wake
}

type Candidates=AsyncIterable<{ticket:{id:string;created_at:number};check:SqlGuard}>
export async function observeDraft(env:Env,actor:Actor,guard:SqlGuard,grantId:string,candidates:Candidates=draftCandidates(env,actor)){
 for await(const {ticket,check} of candidates){
  const [access,eligible,binding]=await env.DB.batch<{wake_key?:string}>([
   env.DB.prepare(guard.sql).bind(...guard.params),
   env.DB.prepare(check.sql).bind(...check.params),
   env.DB.prepare('SELECT wake_key FROM h2h_draft_work_wakes WHERE current=1 AND grant_id=? AND conversation_id=?').bind(grantId,ticket.id),
  ])
  if(!access.results.length)throw new ToolRefusal('authority_changed')
  if(!eligible.results.length)continue
  const row=binding.results[0]
  if(typeof row?.wake_key!=='string')throw new ToolRefusal('resource_unavailable')
  return {pending:{source_utc:new Date(ticket.created_at).toISOString(),wake_key:row.wake_key}}
 }
 // The source schema and live authority must both be available to report empty.
 // D1 evaluates the two statements in one transaction, within its expression-depth limit.
 const [source,access]=await env.DB.batch([
  env.DB.prepare('SELECT 1 FROM h2h_draft_work_grants WHERE grant_id=?').bind(grantId),
  env.DB.prepare(guard.sql).bind(...guard.params),
 ])
 if(!source.results.length||!access.results.length)throw new ToolRefusal('authority_changed')
 return {pending:null}
}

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
 if(wake && canonical!==key)throw new ToolRefusal('invalid_arguments',undefined,{reason:'wake_key: write it in lower case, exactly as it was given'})
 if(wake?.grant_id && wake.grant_id!==grantId)throw new ToolRefusal('insufficient_scope')
 return wake
}

type Candidate={ticket:{id:string;created_at:number};check:SqlGuard}
type Pending={source_utc:string;wake_key:string}
/** The first `limit` conversations still waiting, in discovery order, each with this grant's
 * current wake. A limit above one also returns them all as `waiting`, so a caller holding
 * one conversation (for its own reasons or for an approval) can author the next. */
export async function observeDraft(env:Env,actor:Actor,guard:SqlGuard,grantId:string,candidates:AsyncIterable<Candidate>=draftCandidates(env,actor),limit=1){
 const waiting:Pending[]=[]
 let chunk:Candidate[]=[]
 // One batch per chunk: live authority, then each snapshot and its wake, in one transaction.
 const settle=async()=>{
  const results=await env.DB.batch<{wake_key?:string}>([env.DB.prepare(guard.sql).bind(...guard.params),...chunk.flatMap(({ticket,check})=>[
   env.DB.prepare(check.sql).bind(...check.params),
   env.DB.prepare('SELECT wake_key FROM h2h_draft_work_wakes WHERE current=1 AND grant_id=? AND conversation_id=?').bind(grantId,ticket.id),
  ])])
  if(!results[0].results.length)throw new ToolRefusal('authority_changed')
  chunk.forEach(({ticket},index)=>{
   if(!results[1+2*index].results.length)return
   const row=results[2+2*index].results[0]
   if(typeof row?.wake_key!=='string')throw new ToolRefusal('resource_unavailable')
   waiting.push({source_utc:new Date(ticket.created_at).toISOString(),wake_key:row.wake_key})
  })
  chunk=[]
 }
 for await(const candidate of candidates){
  chunk.push(candidate)
  if(chunk.length<limit-waiting.length)continue
  await settle()
  if(waiting.length===limit)break
 }
 if(chunk.length)await settle()
 const listed=limit===1?{}:{waiting}
 if(waiting.length)return {pending:waiting[0],...listed}
 // The source schema and live authority must both be available to report empty.
 // D1 evaluates the two statements in one transaction, within its expression-depth limit.
 const [source,access]=await env.DB.batch([
  env.DB.prepare('SELECT 1 FROM h2h_draft_work_grants WHERE grant_id=?').bind(grantId),
  env.DB.prepare(guard.sql).bind(...guard.params),
 ])
 if(!source.results.length||!access.results.length)throw new ToolRefusal('authority_changed')
 return {pending:null,...listed}
}

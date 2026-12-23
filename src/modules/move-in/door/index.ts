import {DoorError} from '../../import-kit/src/door/index'
import {loadSnapshot} from '../../import-kit/src/door/store'
import type {DoorRequest,DoorPlanRow} from '../../import-kit/src/door/types'
import type {Env} from '../../../platform/env'
import {createImportDoorHandler} from '../../import-kit/src/door/index'
import {claimConfiguration,claimedDestination,ownerPredicate,authorizedDatabase,newPlanSource} from './authority'
import {nativeTargetsFor} from '../targets'
import {doorVendor,importDoorSource,type DoorVendor} from './source'
import {LIMITS,RECORD_LIMITS} from '../types'
import type {D1Sql} from '../../import-kit/src/d1/types'
import {doorBody,discardUnreadRequest} from './request-body'
import {protectPlan} from './publication'
import {contactKeysClear,fillContactKeys} from '../contact-keys'
import {doorReviewDispositions} from '../staff-review'

const closed=()=>Response.json({error:'not_found'},{status:404,headers:{'Cache-Control':'no-store'}})
export async function handleImportDoor(request:Request,env:Env):Promise<Response|null>{
 const url=new URL(request.url),prefix='/api/rer/import/'
 if(!url.pathname.startsWith(prefix))return null
 const action=url.pathname.slice(prefix.length)
 const claim=claimConfiguration(env,url.origin);if(!claim){await discardUnreadRequest(request);return closed()}
 const binding=await claimedDestination(env,claim);if(!binding){await discardUnreadRequest(request);return closed()}
 const extra:D1Sql[]=[],freshIndex:D1Sql=contactKeysClear(binding.project_id);let prepared=false
 const selected:{vendor?:DoorVendor;reader?:ReturnType<typeof importDoorSource>}={}
 let sourceHash:string|undefined,uploadId:unknown
 const native=ownerPredicate(claim,binding),database=authorizedDatabase(env.DB,native,queries=>[...extra,...newPlanSource(queries,claim.installationId,selected.vendor??'',uploadId,sourceHash)])
 const targets=nativeTargetsFor(binding.owner_id)
 const handler=createImportDoorHandler({database,targets,claim,installationId:claim.installationId,ownerPrincipalId:binding.owner_id,destination:binding.project_id,format:'raw',reversalPolicy:'strict',limits:{maxBytes:LIMITS.inputBytes,maxRecords:LIMITS.records,maxRecordBytes:RECORD_LIMITS.recordBytes},
  async source(namespace){
   // A Business grant is issued for Zendesk or Help Scout. Intercom and Freshdesk come in through the company's own agent.
   if(!doorVendor(namespace)||namespace==='intercom'||namespace==='freshdesk')return null
   const reader=importDoorSource({...env,DB:database as D1Database},binding.project_id,binding.owner_id,namespace,hash=>{sourceHash=hash;prepared=true;extra.push(freshIndex)})
   selected.vendor=namespace
   selected.reader=reader
   if(action==='plan'){
    const body=await doorBody(request);uploadId=body.uploadId
    if(body.catchup===true)throw new DoorError('happytohelp_catchup_requires_proposal',409)
   }
   if(action==='apply'||action==='undo'){
    const body=await doorBody(request)
    if(typeof body.planId==='string'){
     const inspection={options:{database,destination:binding.project_id,ownerPrincipalId:binding.owner_id,targets,mapping:reader.source.mapping},access:{installationId:claim.installationId,namespace},authority:native} as DoorRequest
     extra.push(...await protectPlan(inspection,action,body.planId))
    }
   }
   return reader.source
  }})
 const input=request.clone()
 const response=await handler(request)
 await discardUnreadRequest(request)
 const {vendor:namespace,reader}=selected
 if(!response||!namespace||!reader)return response
 // A grant that was good is spent by now, so the keys an apply lacks may be worked out for its repeat.
 const conflict=action==='apply'&&response.status===409
 if(!response.ok&&(prepared||conflict)&&(await env.DB.prepare(`SELECT (${freshIndex.sql}) clear`).bind(...freshIndex.params!).first<{clear:number}>())?.clear!==1){
  if(conflict)await fillContactKeys(env.DB,binding.project_id)
  return Response.json({error:'move_in_contact_index_retry',retryable:true},{status:409,headers:response.headers})
 }
 // Base owns grant validation and all kit actions. These source-only summaries
 // expose dispositions without the reviewer-only source values or plan bodies.
 if(!response.ok&&reader.refusal){
  const code=reader.refusal
  if(['move_in_contact_index_retry','move_in_identity_index_retry'].includes(code))return Response.json({error:code,retryable:true},{status:409,headers:response.headers})
  if(code==='source_erased'){
   // An erased identity cannot leave an admitted raw upload in private custody.
   const body=await input.json().catch(()=>null) as any
   if(typeof body?.uploadId==='string')await database.batch([database.prepare('DELETE FROM ik_door_chunks WHERE upload_id IN (SELECT id FROM ik_door_uploads WHERE id=? AND installation_id=? AND namespace=?)').bind(body.uploadId,claim.installationId,namespace),database.prepare('DELETE FROM ik_door_uploads WHERE id=? AND installation_id=? AND namespace=?').bind(body.uploadId,claim.installationId,namespace)])
   return Response.json({error:'source_erased'},{status:409,headers:response.headers})
  }
 }
 if(response.ok&&(action==='plan'||action==='status')){
  const body=await response.json() as any
  const row=await database.prepare('SELECT * FROM ik_door_plans WHERE id=? AND installation_id=? AND namespace=? AND complete=1').bind(body.planId,claim.installationId,namespace).first<DoorPlanRow>()
  if(!row)return Response.json({error:'plan_not_found'},{status:404,headers:response.headers})
  const snapshot=await loadSnapshot({options:{database,destination:binding.project_id,ownerPrincipalId:binding.owner_id},access:{installationId:claim.installationId,namespace}} as DoorRequest,row).catch(error=>{if(action==='status'&&error instanceof DoorError&&error.code==='snapshot_withdrawn')return null;throw error})
  if(!snapshot)return Response.json(body,{headers:response.headers})
  const {unmapped,counts,diagnostics}=doorReviewDispositions(snapshot.plan)
  if(action==='plan')Object.assign(body,{counts,diagnostics})
  if(body.job)body.job.counts=counts
  body.unmapped=unmapped.map(entry=>({kind:entry.source.kind,sourceId:entry.source.sourceId,reason:entry.unmapped.map(item=>item.reason).join('; ')}))
  return Response.json(body,{headers:response.headers})
 }
 if(response.ok&&action==='reconcile'){
  const body=await response.json() as any,byKind:Record<string,number>={}
  for(const row of body.sourceIds??[])byKind[row.kind]=(byKind[row.kind]??0)+1
  body.counts={...body.counts,nativeByKind:body.counts.byKind,byKind}
  return Response.json(body,{headers:response.headers})
 }
 return response
}

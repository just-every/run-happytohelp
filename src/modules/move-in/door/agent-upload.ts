import type {Env} from '../../../platform/env'
import {prepareEffects} from '../../../vendor/agent-base/modules/agent-door/effect-admission'
import {withHistoryGuard} from './catchup/effect-guard'
import {ToolRefusal,type ToolContext} from '../../../vendor/agent-base/modules/agent-door/index'
import {admitDigest,digestDoor,refusedAdmission,unauthenticated} from './digest-admission'
import {classify,context} from '../../../vendor/agent-base/modules/agent-door/execution'
import {narrowPrincipal} from '../../../vendor/agent-base/modules/agent-door/principal'
import {createDoorHandler} from '../../import-kit/src/door/handler'
import {DoorError,type DoorRequest} from '../../import-kit/src/door/index'
import {sql} from '../../import-kit/src/door/store'
import {canonicalJson,sha256} from '../../import-kit/src/provenance/identity'
import {agentImportRequest,agentUploadPrefix} from './agent-run'
import {DOOR_VENDORS,doorVendor,type DoorVendor} from './source'
import {discardUnreadRequest,doorBody} from './request-body'
import {catchupUploadAdmissionTool,catchupUploadName,uploadAdmissionName,uploadAdmissionTool} from './upload-policy'
import {catchupAccess,catchupRequest,catchupUploadPrefix} from './catchup/access'
import {uploadEnvelope,uploadRefusal,type UploadEnvelope} from './upload-wire'
import {legacyStageName} from '../../legacy-import/agent/stage-tool'

const path='/api/rer/agent-import/uploads'
const headers={'Cache-Control':'no-store'}

/** The general import lane, or one signed catch-up order's lane. Each has its
 * own admission tool, custody prefix and authority; neither reaches the other. */
const lanes={
 general:{name:uploadAdmissionName,tool:uploadAdmissionTool,vendors:DOOR_VENDORS as readonly string[],
  prefix:async(_env:Env,ctx:ToolContext,installationId:string,vendor:DoorVendor)=>agentUploadPrefix(ctx,installationId,vendor),
  request:(env:Env,ctx:ToolContext,vendor:DoorVendor)=>agentImportRequest(env,ctx,vendor,'uploads')},
 catchup:{name:catchupUploadName,tool:catchupUploadAdmissionTool,vendors:['zendesk'] as readonly string[],
  prefix:async(env:Env,ctx:ToolContext)=>catchupUploadPrefix(await catchupAccess(env,ctx),ctx),
  request:(env:Env,ctx:ToolContext)=>catchupRequest(env,ctx,'uploads',catchupUploadName,undefined)},
}

async function upload(request:Request,env:Env,envelope?:UploadEnvelope){
 const url=new URL(request.url),lane=envelope?.params.name===catchupUploadName?lanes.catchup:lanes.general
 const refuse=(code:string,status:number)=>uploadRefusal(code,status,envelope)
 try{
  if(request.method!=='POST')return refuse('method_not_allowed',405)
  const origin=request.headers.get('Origin')
  if(url.search||request.headers.has('Cookie')||origin&&origin!==url.origin)return refuse('invalid_upload_request',400)
  if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return refuse('json_body_required',400)
  const door=await digestDoor(request,env,lane.tool(env)),{rt,trust,state,principal}=door
  if(!trust||!state||!principal||!door.ctx)return unauthenticated(rt,envelope,refuse)
  const options=rt.options
  const {vendor:mcpVendor,idempotency_key:_,...mcpBody}=envelope?.params.arguments??{}
  const vendor=envelope?mcpVendor:request.headers.get('X-Import-Vendor')
  if(typeof vendor!=='string'||!doorVendor(vendor)||!lane.vendors.includes(vendor))return refuse('invalid_upload_request',400)
  const body=envelope?mcpBody:await doorBody(request)
  let ctx=door.ctx
  const prefix=await lane.prefix(env,ctx,trust.installationId,vendor)
  if(body.uploadId!==undefined&&(typeof body.uploadId!=='string'||!body.uploadId.startsWith(prefix)))return refuse('not_found',404)
  let digest:string
  try{digest=sha256(canonicalJson(body))}catch{throw new DoorError('invalid_input',400)}

  // Only the digest enters the policy, pending approval and replay records,
  // even when the caller sends raw bytes.
  const idempotencyKey=`upload:${vendor}:${digest}`
  const admission=await admitDigest(request,door,envelope,lane.name,{vendor,digest,idempotency_key:idempotencyKey})
  const {decision}=admission
  if(!admission.authorized)return refusedAdmission(admission,envelope)
  // Native custody checks and their transactional fences still apply on every
  // retry. A new signed envelope between admission and staging requires a retry.
  if(lane===lanes.catchup&&principal.grant?.catalogue==='rer-agent-classes/2'){
   const current=await narrowPrincipal(rt,{...principal,operationId:ctx.operationId,idempotencyKey})
   const args={vendor,digest},tool=options.tools[0]
   ctx=context(rt,current,'mcp',[])
   const {fence}=await prepareEffects(rt,tool,args,ctx,state,current,await classify(tool,args,ctx))
   if(decision.result!.structuredContent!.admittedFingerprint!==fence.fingerprint)return refuse('approval_evidence_changed',403)
   ctx=withHistoryGuard(ctx,fence)
  }
  const {request:admitted,extra}=await lane.request(env,ctx,vendor)
  const {installationId}=admitted.access
  extra.push(sql("EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND json_extract(envelope,'$.seq')=?)",state.seq))
  body.uploadId??=prefix+sha256(JSON.stringify([body.name,body.bundleSha256,body.totalBytes]))
  if(typeof body.bundleSha256==='string')extra.push(sql(`NOT EXISTS(SELECT 1 FROM ik_door_uploads WHERE installation_id=? AND namespace=? AND bundle_sha256=? AND substr(id,1,length(?))<>?)`,installationId,vendor,body.bundleSha256,prefix,prefix))
  const handle=createDoorHandler('/api/rer/agent-import/',admitted.options.database,async():Promise<DoorRequest>=>admitted)
  const staged=await handle(new Request(url.origin+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}))
  if(!staged)throw new Error('upload_custody_unavailable')
  if(!envelope)return staged
  const result=await staged.json() as {error?:string}
  if(!staged.ok)return refuse(result.error??'upload_refused',staged.status)
  return Response.json({jsonrpc:'2.0',id:envelope.id,result:{...decision.result,structuredContent:result,content:[{type:'text',text:JSON.stringify(result)}]}},{headers})
 }catch(error){
  if(error instanceof ToolRefusal)return refuse(error.code,403)
  if(error instanceof DoorError)return refuse(error.code,error.status)
  throw error
 }finally{await discardUnreadRequest(request)}
}

export function handleAgentImportUpload(request:Request,env:Env){
 return new URL(request.url).pathname===path?upload(request,env):null
}

export async function handleAgentMcpUpload(request:Request,env:Env){
 const url=new URL(request.url)
 if(url.pathname!=='/mcp'||request.method!=='POST'||url.search||request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return null
 const envelope=uploadEnvelope(await doorBody(request).catch(()=>null))
 if(!envelope)return null
 if(envelope.params.name===legacyStageName)return (await import('../../legacy-import/agent/stage')).stageLegacyEnvelope(request,env,envelope)
 return upload(request,env,envelope)
}

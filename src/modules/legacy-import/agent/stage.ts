import {Buffer} from 'node:buffer'
import {createHash} from 'node:crypto'
import type {Env} from '../../../platform/env'
import {agentOperation} from '../../../platform/agent-authority'
import {ToolRefusal} from '../../../vendor/agent-base/modules/agent-door/index'
import {admitDigest,digestDoor,refusedAdmission,unauthenticated} from '../../move-in/door/digest-admission'
import {discardUnreadRequest} from '../../move-in/door/request-body'
import {uploadRefusal,type UploadEnvelope} from '../../move-in/door/upload-wire'
import {CustodyError,type CustodyPrincipal} from '../custody'
import {PackageError,refuse as packageRefuse} from '../package-in/errors'
import {readBody} from '../package-in/body'
import {fileLimit,intakeFile,intakeManifest,limitCode,listedFile} from '../package-in/intake'
import {exclusions,inventory} from '../package-in/manifest'
import {legacyAgentAccess} from './access'
import {INLINE_BYTES,legacyStageAdmissionTool,legacyStageName,legacyStagePath} from './stage-tool'

const rawPath=/^\/api\/rer\/agent-import\/legacy\/([a-f0-9]{64})\/([^/]+)$/
const headers={'Cache-Control':'no-store'}

/** Inline bytes: canonical base64 of at most one envelope's worth. */
function inline(value:unknown){
 if(typeof value!=='string'||!value)packageRefuse(400,'invalid_request','Send the file as base64')
 const bytes=Buffer.from(value,'base64')
 if(bytes.toString('base64')!==value)packageRefuse(400,'invalid_request','Send the file as base64')
 if(bytes.length>INLINE_BYTES)packageRefuse(413,'file_too_large_inline',`Send a file over ${INLINE_BYTES} bytes as raw bytes to ${legacyStagePath}`)
 return {bytes:new Uint8Array(bytes),sha256:createHash('sha256').update(bytes).digest('hex')}
}

/** One legacy package file into this workspace's custody, by the owner's
 * Business agent under the ordinary import grant. The bytes never enter the
 * policy engine; its admission sees the file's coordinates and digest. Custody
 * then runs the browser upload's own checks under the agent's principal. */
async function stage(request:Request,env:Env,envelope?:UploadEnvelope){
 const url=new URL(request.url),refuse=(code:string,status:number)=>uploadRefusal(code,status,envelope)
 try{
  const origin=request.headers.get('Origin')
  if(url.search||request.headers.has('Cookie')||origin&&origin!==url.origin)return refuse('invalid_upload_request',400)
  let sha:unknown,file:unknown
  if(envelope){
   const {manifestSha256,file:name,base64:_,idempotency_key:__,...rest}=envelope.params.arguments??{}
   if(Object.keys(rest).length)return refuse('invalid_request',400)
   sha=manifestSha256;file=name
  }else{
   if(request.method!=='PUT')return refuse('method_not_allowed',405)
   const match=rawPath.exec(url.pathname)
   if(!match)return refuse('not_found',404)
   ;[,sha,file]=match
   const type=request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
   if(type!==(file==='manifest.json'?'application/json':'application/octet-stream'))return refuse('unsupported_media_type',415)
  }
  if(typeof sha!=='string'||!/^[a-f0-9]{64}$/.test(sha)||typeof file!=='string')return refuse('invalid_request',400)

  const door=await digestDoor(request,env,legacyStageAdmissionTool(env))
  if(!door.trust||!door.state||!door.principal||!door.ctx)return unauthenticated(door.rt,envelope,refuse)
  // The import grant, the claimed door, the original owner and the native checks, before any byte is read.
  const access=await legacyAgentAccess(env,door.ctx,legacyStageName)
  const principal:CustodyPrincipal={projectId:access.actor.project_id,actorId:access.actor.actor_id,sessionHash:access.principal.sessionHash}
  const part=file==='manifest.json'?undefined:await listedFile(env,principal,sha,file)
  const kind=part?.kind??'manifest'
  const {bytes,sha256}=envelope?inline(envelope.params.arguments?.base64):await readBody(request,fileLimit(kind),limitCode(kind),part?.bytes)

  const admission=await admitDigest(request,door,envelope,legacyStageName,{manifestSha256:sha,file,sha256,bytes:bytes.length,idempotency_key:`legacy-stage:${sha}:${file}:${sha256}`})
  if(!admission.authorized)return refusedAdmission(admission,envelope)

  let result:Record<string,unknown>,key:string,stored:boolean
  if(part){
   const put=await intakeFile(env,principal,sha,part,bytes,sha256)
   ;({key}=put);stored=!put.alreadyPresent
   result={manifestSha256:sha,file,kind,bytes:bytes.length,sha256,alreadyPresent:put.alreadyPresent}
  }else{
   const {manifest,alreadyPresent}=await intakeManifest(env,principal,sha,bytes,sha256)
   key=`legacy-package/${sha}/manifest.json`;stored=!alreadyPresent
   // What to stage next, as the browser's status reads it: AI usage history stays omitted.
   const {files,excluded}=inventory(manifest,exclusions(undefined))
   result={manifestSha256:sha,file,kind,bytes:bytes.length,sha256,alreadyPresent,sourceProjectId:manifest.source.projectId,stageFiles:files.length,stageBytes:files.reduce((n,p)=>n+p.bytes,0),omittedRows:excluded}
  }
  // Who staged which file, beside the door's own audit. Coordinates only.
  if(stored)await agentOperation(env,access.authority,'legacy_package',sha,{sql:'EXISTS(SELECT 1 FROM legacy_package_keys WHERE manifest_sha256=? AND key=? AND cleanup_state=0)',params:[sha,key]},{file,kind}).run()
  if(!envelope)return Response.json({data:result},{status:stored?201:200,headers})
  return Response.json({jsonrpc:'2.0',id:envelope.id,result:{...admission.decision.result,structuredContent:result,content:[{type:'text',text:JSON.stringify(result)}]}},{headers})
 }catch(error){
  if(error instanceof ToolRefusal)return refuse(error.code,403)
  if(error instanceof PackageError||error instanceof CustodyError)return refuse(error.code,error.status)
  throw error
 }finally{await discardUnreadRequest(request)}
}

export function handleAgentLegacyStage(request:Request,env:Env){
 return new URL(request.url).pathname.startsWith(legacyStagePath)?stage(request,env):null
}
export const stageLegacyEnvelope=(request:Request,env:Env,envelope:UploadEnvelope)=>stage(request,env,envelope)

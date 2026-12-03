import type {Env} from '../../../platform/env'
import {installationTrust} from '../../../edition/agent-door/trust'
import {happyPeople} from '../../../edition/agent-door/people'
import {createAgentDoor,ToolRefusal,type AgentDoorOptions} from '../../../vendor/agent-base/modules/agent-door/index'
import {authenticate} from '../../../vendor/agent-base/modules/agent-door/credentials'
import {context} from '../../../vendor/agent-base/modules/agent-door/execution'
import {policyState} from '../../../vendor/agent-base/modules/agent-door/policy-store'
import {createDoorHandler} from '../../import-kit/src/door/handler'
import {DoorError,type DoorRequest} from '../../import-kit/src/door/index'
import {sql} from '../../import-kit/src/door/store'
import {canonicalJson,sha256} from '../../import-kit/src/provenance/identity'
import {agentImportRequest,agentImportScope,agentUploadPrefix} from './agent-run'
import {doorVendor} from './source'
import {discardUnreadRequest,doorBody} from './request-body'
import {uploadAdmissionName,uploadAdmissionTool} from './upload-policy'

const path='/api/rer/agent-import/uploads'
const headers={'Cache-Control':'no-store'}
type AdmissionWire={error?:{data?:{code?:string}};result?:{requestState?:string;structuredContent?:{authorized?:boolean};_meta?:{'com.runeditrun/error'?:{code?:string;approval?:unknown}}}}

/** Authorize raw ingress with the same Business principal and policy as the
 * review tools. The policy tool receives a digest only. The archive bytes
 * stay in the request and the import kit's private upload custody. */
export async function handleAgentImportUpload(request:Request,env:Env,policyResult?:(result:AdmissionWire)=>void){
 const url=new URL(request.url)
 if(url.pathname!==path)return null
 try{
  if(request.method!=='POST')return Response.json({error:'method_not_allowed'},{status:405,headers})
  const authorization=request.headers.get('Authorization'),vendor=request.headers.get('X-Import-Vendor')??''
  const origin=request.headers.get('Origin')
  if(!doorVendor(vendor)||url.search||request.headers.has('Cookie')||origin&&origin!==url.origin)return Response.json({error:'invalid_upload_request'},{status:400,headers})
  if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return Response.json({error:'json_body_required'},{status:400,headers})
  const trust=installationTrust(env,url.origin)
  if(!trust||!authorization||authorization.length>8192)return Response.json({error:'unauthenticated'},{status:401,headers})
  const options:AgentDoorOptions={seed:'happytohelp',name:'HappyToHelp',specialist:'support agent',db:env.DB,origin:url.origin,trust,people:happyPeople(env),tools:[]}
  const rt={options,tools:[],now:Date.now}
  const principal=await authenticate(options,request,(await policyState(rt)).business)
  if(principal?.source!=='business')return Response.json({error:'unauthenticated'},{status:401,headers})
  if(!principal.scopes.includes(agentImportScope))return Response.json({error:'insufficient_scope'},{status:403,headers})
  const ctx=context(rt,{...principal,operationId:crypto.randomUUID()},'mcp',[])
  const {request:admitted,extra}=await agentImportRequest(env,ctx,vendor,'uploads')
  const {installationId}=admitted.access,prefix=agentUploadPrefix(ctx,installationId,vendor),body=await doorBody(request)
  if(body.uploadId!==undefined&&(typeof body.uploadId!=='string'||!body.uploadId.startsWith(prefix)))return Response.json({error:'not_found'},{status:404,headers})
  let digest:string
  try{digest=sha256(canonicalJson(body))}catch{throw new DoorError('invalid_input',400)}
  const requestState=request.headers.get('X-Import-Request-State')
  const door=createAgentDoor({...options,tools:[uploadAdmissionTool(env)]})
  const rpc=await door.handle(new Request(url.origin+'/mcp',{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json',Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-06-18'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:uploadAdmissionName,arguments:{vendor,digest,idempotency_key:`upload:${vendor}:${digest}`},...(requestState?{requestState}:{})}})}))
  const decision=await rpc?.json() as AdmissionWire|undefined
  if(decision)policyResult?.(decision)
  if(!decision?.result?.structuredContent?.authorized){
   const refused=decision?.result?._meta?.['com.runeditrun/error'],code=refused?.code??decision?.error?.data?.code??'upload_refused'
   return Response.json({error:code,...(refused?.approval?{approval:refused.approval,requestState:decision?.result?.requestState}:{})},{status:rpc&&!rpc.ok?rpc.status:403,headers})
  }
  body.uploadId??=prefix+sha256(JSON.stringify([body.name,body.bundleSha256,body.totalBytes]))
  if(typeof body.bundleSha256==='string')extra.push(sql(`NOT EXISTS(SELECT 1 FROM ik_door_uploads WHERE installation_id=? AND namespace=? AND bundle_sha256=? AND substr(id,1,length(?))<>?)`,installationId,vendor,body.bundleSha256,prefix,prefix))
  const handle=createDoorHandler('/api/rer/agent-import/',admitted.options.database,async():Promise<DoorRequest>=>admitted)
  return await handle(new Request(request.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}))
 }catch(error){
  if(error instanceof ToolRefusal)return Response.json({error:error.code},{status:403,headers})
  if(error instanceof DoorError)return Response.json({error:error.code},{status:error.status,headers})
  throw error
 }finally{await discardUnreadRequest(request)}
}

/** The public MCP tool and the chunk endpoint use precisely the same native
 * custody path. The Base policy pipeline receives the chunk's digest only. */
export async function handleAgentMcpUpload(request:Request,env:Env){
 const url=new URL(request.url)
 if(url.pathname!=='/mcp'||request.method!=='POST'||url.search||request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return null
 const envelope=await doorBody(request).catch(()=>null) as {jsonrpc?:string;id?:string|number|null;method?:string;params?:{name?:string;arguments?:Record<string,unknown>;requestState?:string}}|null
 if(envelope?.jsonrpc!=='2.0'||envelope.method!=='tools/call'||envelope.params?.name!==uploadAdmissionName||!Object.hasOwn(envelope,'id'))return null
 const {vendor,idempotency_key:_,...body}=envelope.params.arguments??{}
 const forwarded=new Headers(request.headers)
 forwarded.delete('Content-Length')
 forwarded.set('X-Import-Vendor',String(vendor??''))
 if(typeof envelope.params.requestState==='string')forwarded.set('X-Import-Request-State',envelope.params.requestState)
 let decision:AdmissionWire|undefined
 const upload=await handleAgentImportUpload(new Request(url.origin+path,{method:'POST',headers:forwarded,body:JSON.stringify(body)}),env,result=>{decision=result})
 await discardUnreadRequest(request)
 const result=await upload!.json() as {error?:string}
 if(upload!.ok&&decision?.result)return Response.json({jsonrpc:'2.0',id:envelope.id,result:{...decision.result,structuredContent:result,content:[{type:'text',text:JSON.stringify(result)}]}},{headers})
 if(decision&&!decision.result?.structuredContent?.authorized)return Response.json({...decision,id:envelope.id},{status:upload!.status===403?200:upload!.status,headers})
 return Response.json({jsonrpc:'2.0',id:envelope.id,error:{code:-32000,message:'Import upload refused',data:{code:result.error??'upload_refused'}}},{status:upload!.status,headers})
}

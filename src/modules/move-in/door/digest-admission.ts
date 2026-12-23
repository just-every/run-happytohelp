import type {Env} from '../../../platform/env'
import {receiverDeployment} from '../../../edition/agent-door/receiver-deployment'
import {effectOwner} from '../../../edition/agent-door/effect-owner'
import {installationTrust} from '../../../edition/agent-door/trust'
import {happyPeople} from '../../../edition/agent-door/people'
import {currentGrantScopes} from '../../../edition/agent-door/local-credentials'
import {createAgentDoor,type AgentDoorOptions,type ToolDefinition} from '../../../vendor/agent-base/modules/agent-door/index'
import {authenticate} from '../../../vendor/agent-base/modules/agent-door/credentials'
import {context} from '../../../vendor/agent-base/modules/agent-door/execution'
import {policyState} from '../../../vendor/agent-base/modules/agent-door/policy-store'
import {challenge,rpcError} from '../../../vendor/agent-base/modules/agent-door/wire'
import type {UploadEnvelope} from './upload-wire'

/** A private-bytes transport's door: the bytes never enter the shared policy
 * engine. Its separate admission tool sees only a digest of them. */
export async function digestDoor(request:Request,env:Env,tool:ToolDefinition){
 const origin=new URL(request.url).origin,trust=installationTrust(env,origin)
 const options:AgentDoorOptions={seed:'happytohelp',name:'HappyToHelp',specialist:'support agent',db:env.DB,origin,trust,people:happyPeople(env),tools:[tool],receiverQualification:receiverDeployment(env),effectAuthority:(business,installation)=>effectOwner(env,business,installation),
  // The person door executes this approval under the main door's current scopes;
  // admit and save the held principal under exactly the same narrowing.
  currentScopes:principal=>currentGrantScopes(env,principal)}
 const rt={options,tools:options.tools,now:Date.now}
 const authorization=request.headers.get('Authorization')
 if(!trust||!authorization||authorization.length>8192)return {rt,trust}
 const state=await policyState(rt)
 const principal=await authenticate(options,request,state.business)
 if(principal?.source!=='business')return {rt,trust}
 return {rt,trust,state,principal,ctx:context(rt,{...principal,operationId:crypto.randomUUID()},'mcp',[]),authorization}
}
export type DigestDoor=Awaited<ReturnType<typeof digestDoor>>

export const unauthenticated=(rt:DigestDoor['rt'],envelope:UploadEnvelope|undefined,refuse:(code:string,status:number)=>Response)=>
 envelope?rpcError(null,-32001,'Unauthorized',401,undefined,challenge(rt)):refuse('unauthenticated',401)

export interface Decision {error?:{data?:{code?:string}};result?:{requestState?:string;structuredContent?:{authorized?:boolean;admittedFingerprint?:string};_meta?:{'com.runeditrun/error'?:{code?:string;reason?:unknown;approval?:unknown}}}}

/** One policy decision on digest-only arguments. Keeps the client's negotiated
 * MCP wire; a raw request carries its approval retry as X-Import-Request-State. */
export async function admitDigest(request:Request,door:DigestDoor,envelope:UploadEnvelope|undefined,name:string,args:Record<string,unknown>){
 const rpcHeaders=envelope?new Headers(request.headers):new Headers({Authorization:door.authorization!,'Content-Type':'application/json'})
 rpcHeaders.delete('Content-Length')
 const params={name,arguments:args,
  ...(envelope?{_meta:envelope.params._meta,requestState:envelope.params.requestState}:{requestState:request.headers.get('X-Import-Request-State')??undefined})}
 const rpc=await createAgentDoor(door.rt.options).handle(new Request(door.rt.options.origin+'/mcp',{method:'POST',headers:rpcHeaders,
  body:JSON.stringify({jsonrpc:'2.0',id:envelope?envelope.id:1,method:'tools/call',params})}))
 if(!rpc)throw new Error('upload_admission_unavailable')
 const decision=await rpc.clone().json() as Decision
 return {rpc,decision,params,authorized:decision.result?.structuredContent?.authorized===true}
}

/** A refused admission, on the caller's own wire. */
export async function refusedAdmission({rpc,decision}:{rpc:Response;decision:Decision},envelope:UploadEnvelope|undefined){
 if(envelope)return rpc
 const refused=decision.result?._meta?.['com.runeditrun/error']
 return Response.json({error:refused?.code??decision.error?.data?.code??'upload_refused',...(refused?.reason?{reason:refused.reason}:{}),...(refused?.approval?{approval:refused.approval,requestState:decision.result?.requestState}:{})},{status:rpc.ok?403:rpc.status,headers:{'Cache-Control':'no-store'}})
}

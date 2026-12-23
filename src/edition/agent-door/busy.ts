import type {Env} from '../../platform/env'
import {d1TemporarilyUnavailable,overloadRetryAfter} from '../../platform/d1-overload'
import {d1ErrorKind,d1ErrorMessage,observeD1} from '../../platform/d1-observer'
import {rpcError} from '../../vendor/agent-base/modules/agent-door/wire'
import {NATIVE_APPROVAL_READ_TOOL} from '../../vendor/agent-base/modules/agent-door/native-approval-wire'
import {happyTools} from './tools'

// The door can turn a storage failure into a refusal or an execution error.
// Wait at the binding so the surrounding admission and decision run once.
// Only a read with no possible writes can invite a fresh request. Door writes
// keep their original answer and their own keyed recovery contract.
const waits=[250,500,1000]
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
const mcpMethods=['server/discover','initialize','tools/list','tools/call','resources/templates/list','resources/read','prompts/list','prompts/get','subscriptions/listen']
const mcpReads=new Set(['server/discover','initialize','tools/list','resources/templates/list','resources/read','prompts/list','prompts/get'])
const httpMethods=['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS']
const maxBodyBytes=1048576
const message='The workspace is busy. Try again in a few seconds.'

/** A door path as its route: the fixed agent paths as they are, variable ones as their template. */
function route(path:string){
 if(path.startsWith('/agents/'))return '/agents/*'
 if(path.startsWith('/.well-known/oauth-protected-resource'))return '/.well-known/oauth-protected-resource*'
 return path
}
/** The request body as JSON, read from a copy and never past the transport's own bound; otherwise null. */
async function boundedJson(copy:Request):Promise<unknown>{
 if(Number(copy.headers.get('content-length'))>maxBodyBytes)return null
 const reader=copy.body?.getReader(),chunks:Uint8Array[]=[];let length=0
 if(!reader)return null
 for(;;){
  const chunk=await reader.read()
  if(chunk.done)break
  length+=chunk.value.byteLength
  if(length>maxBodyBytes){await reader.cancel();return null}
  chunks.push(chunk.value)
 }
 const bytes=new Uint8Array(length);let offset=0
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{return null}
}

interface DoorCall{read:boolean;id:string|number|null;rpc:boolean;fields:{route:string;method:string;tool?:string}}
async function doorCall(env:Env,request:Request,copy:Request):Promise<DoorCall>{
 const path=new URL(request.url).pathname
 if(request.method!=='POST'||path!=='/mcp'){
  const method=httpMethods.includes(request.method)?request.method:'other'
  return {read:request.method==='GET'||request.method==='HEAD',id:null,rpc:false,fields:{route:route(path),method}}
 }
 const body=await boundedJson(copy) as {id?:unknown;method?:unknown;params?:{name?:unknown}}|null
 const rpc=body&&typeof body==='object'&&!Array.isArray(body)?body:{}
 const id=typeof rpc.id==='string'||typeof rpc.id==='number'?rpc.id:null
 const name=typeof rpc.method==='string'?rpc.method:''
 const method=mcpMethods.includes(name)?name:name.startsWith('notifications/')?'notifications':'other'
 if(method!=='tools/call')return {read:mcpReads.has(method),id,rpc:true,fields:{route:'/mcp',method}}
 const called=typeof rpc.params?.name==='string'?rpc.params.name:''
 const tool=happyTools(env).find(tool=>tool.name===called)
 const known=tool?.name??(called==='happytohelp.events.list'||called===NATIVE_APPROVAL_READ_TOOL?called:undefined)
 return {read:Boolean(tool?.readOnly||known&&!tool),id,rpc:true,fields:{route:'/mcp',method,tool:known??'unknown'}}
}

/** A JSON answer the caller would read as done: a 2xx or 3xx without a JSON-RPC error or a refused tool result. */
async function answered(response:Response){
 if(response.status>=400)return false
 if(!response.headers.get('content-type')?.includes('application/json'))return true
 try{const body=await response.clone().json() as any;return !body?.error&&!body?.result?.isError}catch{return true}
}
function busy(call:DoorCall,mayHaveWritten:boolean){
 if(mayHaveWritten){
  const text='The outcome is unknown. Check agent activity and pending decisions. Do not repeat this request.'
  const headers={'Cache-Control':'no-store'},data={code:'outcome_unknown',retryable:false}
  return call.rpc?rpcError(call.id,-32000,text,503,data,headers):Response.json({error:text,...data},{status:503,headers})
 }
 const headers={'Retry-After':String(overloadRetryAfter),'Cache-Control':'no-store'},data={code:'database_busy',retry_after:overloadRetryAfter}
 return call.rpc?rpcError(call.id,-32000,message,503,data,headers):Response.json({error:message,...data},{status:503,headers})
}

export async function answerDoorOverloads(request:Request,env:Env,dispatch:(request:Request,env:Env)=>Promise<Response|null>){
 const copy=request.clone() as Request
 let call:Promise<DoorCall>|undefined,waited=0
 const classify=()=>call??=doorCall(env,request,copy)
 const observed=observeD1(env.DB,async(error,select)=>{
  if(!d1TemporarilyUnavailable(error,select)||!(await classify()).read)return false
  // Parallel branches share this budget. Reserve the slot without yielding.
  if(waited>=waits.length)return false
  const delay=waits[waited++]
  await sleep(delay)
  return true
 })
 const response=await dispatch(request,{...env,DB:observed.database})
 if(!response)return response
 if(!observed.failures.length){
  if(waited)console.warn('Agent door read waited for D1',{...(await classify()).fields,status:response.status,waits:waited})
  return response
 }
 const door=await classify(),refusal=observed.failures.find(error=>d1TemporarilyUnavailable(error,door.read))
 const failure=refusal??observed.failures[0]
 const fields={...door.fields,status:response.status,kind:d1ErrorKind(failure),message:d1ErrorMessage(failure),unavailable:refusal!==undefined,waits:waited}
 if(!door.read||(!observed.uncertain&&refusal===undefined)||await answered(response)){console.error('Agent door request failed',fields);return response}
 await response.body?.cancel()
 console.warn('Agent door read unavailable',{...fields,mayHaveWritten:observed.mayHaveWritten})
 return busy(door,observed.mayHaveWritten)
}

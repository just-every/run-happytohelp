import type {Env} from '../../platform/env'
import {INSTALLER_TOKEN} from '../../vendor/agent-base/modules/agent-door/installer-grants'
import {registry} from '../../vendor/agent-base/modules/agent-door/registry'
import type {AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/types'
import {ANSWER_TOOL} from './outside-desk-names'
import {TOGETHER_PAGE,freshTicket} from './together'
import {ownAnswer} from './freshdesk-review'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {toolResult} from '../../vendor/agent-base/modules/agent-door/wire'
import {markAsked} from './answer-kinds'
import {explainArguments} from './refusals'
import {PLAN_TOOL,planStillRunning} from './plan-repeat'
import {heldWords,todayRequest} from './reply-permission'
import {DRAFT_TOOL,sourcesForAgent,sourceWords,type Caller} from './draft-sources'

type Fields=Record<string,unknown>
interface Rpc {id?:unknown;method?:string;params?:{_meta?:Fields;name?:unknown;arguments?:unknown;requestState?:unknown}}
interface Result {resultType?:string;instructions?:string;isError?:boolean;content?:{type:string;text?:string}[];structuredContent?:unknown
 inputRequests?:{approval?:{params?:{message?:string}}};_meta?:Fields}

const requestKey='com.runeditrun/business-request',errorKey='com.runeditrun/error',approvalKey='com.runeditrun/approval',wordsKey='com.happytohelp/approval',unusedKey='com.happytohelp/arguments_not_used'
const start='Start with happytohelp.integrations.read: mail_arrival says whether customer mail reaches HappyToHelp and what is missing, and replies says whether a reply needs a yes and what one yes covers. Then happytohelp.conversations.list with needs_reply shows who waits. A held reply is sent by itself once it is approved. The owner does not hear by himself that a call is held: the answer says how you tell him, once. A business_request in it puts the call on his Today. What you asked the owner with ask_owner, and his yes or no, stands on the ticket: ticket.asked_owner in happytohelp.conversations.read, and with needs_reply the list names under owner_answers the answered tickets you have not acted on.'
/** Refusals the shared door gives without words, and what to do about each. */
const reasons:Readonly<Record<string,Fields>>={
 idempotency_key_required:{reason:'idempotency_key: required, a new text of 1 to 200 characters for each new action. Repeat the same one only to repeat the same call.',example:'0b6f3c1e-6d0f-4c53-9a51-6c7e0a1d2f34'},
 idempotency_conflict:{reason:'This idempotency_key was already used with other arguments. Repeat that call exactly to get its result, or use a new key for a new action.'},
 approval_superseded_by_standing:{reason:'This call was not run. The owner\'s yes to another call of this kind covers it now. Read the ticket again and make this call with a new idempotency_key. It then runs without asking.'},
}

/** The door's answer with the words an agent needs to go on. The shared door decides and records; this presents the result
 * and lets Claude Code queue a held Freshdesk answer. An installer grant keeps the exact approval envelope its caller validates. */
export async function plainAnswer(env:Env,options:AgentDoorOptions,request:Request,response:Response,caller?:Caller){
 const token=request.headers.get('Authorization')?.match(/^Bearer[ \t]+([^\s]+)$/i)?.[1]
 if(response.status!==200||response.headers.get('Content-Type')?.split(';')[0]!=='application/json')return response
 const rpc=await request.json().catch(()=>null) as Rpc|null
 if(!rpc||!['initialize','server/discover','tools/call','resources/read'].includes(String(rpc.method)))return response
 const body=await response.clone().json() as {result?:Result;error?:{data?:Fields&{approval?:{id:string}}}},result=body.result
 if(rpc.method==='resources/read'){
  // A held resource read is answered as an error, which carries the hold and so these words.
  const data=body.error?.data
  if(!data?.approval||token&&INSTALLER_TOKEN.test(token))return response
  const request=await todayRequest(env,options,data.approval.id)
  Object.assign(data,await heldWords(env,options.origin,data.approval.id,!!request),request?{business_request:request}:{})
  return Response.json(body,response)
 }
 if(!result)return response
 if(rpc.method!=='tools/call'){
  if(typeof result.instructions!=='string')return response
  result.instructions+=' '+start
  return Response.json(body,response)
 }
 let error=result._meta?.[errorKey] as Fields&{code?:string;approval?:{id:string}}|undefined
 const approval=(result._meta?.[approvalKey]??error?.approval) as {id:string}|undefined
 if(approval){
  if(token&&INSTALLER_TOKEN.test(token))return response
  if(typeof (rpc.params?.arguments as Fields|undefined)?.kind==='string')await markAsked(env,approval.id)
  const today=await todayRequest(env,options,approval.id),words=await heldWords(env,options.origin,approval.id,!!today)
  if(!words)return response
  // Claude Code holds the rest of the answers behind a URL dialog. For a single-use
  // Freshdesk answer on the owner's own key, return the usual pending result directly.
  const client=rpc.params?._meta?.['io.modelcontextprotocol/clientInfo'] as Fields|undefined
  if(!today&&rpc.params?.name===ANSWER_TOOL){
   const held=await freshTicket(env,approval.id)
   const saved:SavedApproval|null=held&&JSON.parse(held.saved)
   if(saved&&ownAnswer(saved)){
    if(client?.name==='claude-code'&&result.resultType==='input_required'){
     Object.assign(result,toolResult(saved.result,'2026-07-28',undefined,saved.result.requestState))
     delete result.inputRequests
     error=result._meta![errorKey] as Fields
    }
    // Every agent hears of the one page, so that the owner gets one link and not one per customer.
    words.tell_owner=`Leave the other drafts for review too, then give the owner this link once: ${options.origin}${TOGETHER_PAGE} . This request: ${saved.result.approval!.url} .`
   }
  }
  const sources=await sourcesForAgent(env,caller?.(),String(rpc.params?.name),rpc.params?.arguments as Fields)
  const text=[...Object.values(words),...sources?[sourceWords(sources)]:[]].filter(Boolean).join(' ')
  result._meta![wordsKey]=sources?{...words,sources}:words
  if(result.inputRequests?.approval?.params)result.inputRequests.approval.params.message=text
  // The current protocol carries no error; older ones carry the hold as one.
  if(today&&error)error.business_request=today
  else if(today)result._meta![requestKey]=today
  // Not every client shows its agent the metadata, so the text carries what is to be passed on as well.
  const carried=today?{business_request:today}:{}
  // The link comes first: when its owner declines the question, Claude Code passes on only the first 200 characters.
  const {tell_owner,...rest}=words
  result.content=error?merged(result.content,{tell_owner,...rest,...(sources?{sources}:{}),...carried}):[{type:'text',text},...(today?[{type:'text',text:JSON.stringify(carried)}]:[])]
  return Response.json(body,response)
 }
 if(!error&&rpc.params?.name===DRAFT_TOOL&&result.structuredContent){
  // Added to this answer only. The door's lasting receipt of the call keeps ids and no customer data.
  const sources=await sourcesForAgent(env,caller?.(),DRAFT_TOOL,rpc.params.arguments as Fields),saved=result.structuredContent as {draft?:Fields}
  if(!sources||!saved.draft)return response
  const answer={...saved,draft:{...saved.draft,sources}}
  Object.assign(result,{structuredContent:answer,content:[{type:'text',text:JSON.stringify(answer)}]})
  return Response.json(body,response)
 }
 if(error?.code==='reply_already_sent'||error?.code==='reply_already_scheduled'){
  const {code:_code,...sent}=error
  delete result._meta![errorKey]
  Object.assign(result,{isError:false,structuredContent:sent,content:[{type:'text',text:JSON.stringify(sent)}]})
  return Response.json(body,response)
 }
 const unused=error||!Array.isArray(result.content)?null:notUsed(options,rpc)
 if(unused){
  // A filter that does nothing would pass for a full answer to the narrower question.
  result._meta={...result._meta,[unusedKey]:unused}
  result.content!.push({type:'text',text:JSON.stringify({arguments_not_used:unused})})
  return Response.json(body,response)
 }
 if(!error||Object.keys(error).length>1)return response
 const added=error.code==='invalid_arguments'?explained(options,rpc):error.code==='call_in_progress'&&rpc.params?.name===PLAN_TOOL?planStillRunning:Object.hasOwn(reasons,error.code??'')?reasons[error.code!]:null
 if(!added)return response
 Object.assign(error,added)
 result.content=merged(result.content,added)
 return Response.json(body,response)
}
function merged(content:Result['content'],added:Fields){
 return (content??[]).map((item,index)=>index===0&&item.type==='text'?{...item,text:JSON.stringify({...JSON.parse(item.text??'{}'),...added})}:item)
}
function explained(options:AgentDoorOptions,{params={}}:Rpc){
 const tool=registry(options).find(tool=>tool.name===params.name)
 if(!tool)return null
 return explainArguments(tool,params.arguments)??(params.requestState===undefined?null:{reason:'requestState: does not belong to this call. Repeat the exact call it was given for, or leave it out'})
}
/** Arguments the tool does not know. The call ran without them. */
function notUsed(options:AgentDoorOptions,{params={}}:Rpc){
 const tool=registry(options).find(tool=>tool.name===params.name),given=params.arguments
 if(!tool||!given||typeof given!=='object')return null
 const accepted=Object.keys(tool.inputSchema.properties??{}),names=Object.keys(given).filter(name=>!accepted.includes(name)&&/^[a-z][a-z_]{0,39}$/i.test(name)).slice(0,10)
 return names.length?{names,reason:'This tool does not know these arguments, and the answer was made without them.',accepted}:null
}

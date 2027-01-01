import type {Env} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import type {AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import type {ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {hasEnded,untilColumn} from '../../vendor/agent-base/modules/agent-door/standing-end'
import {isAddress} from './address-yes'
import {isKind,nameKind} from './answer-kind-names'
import {REPLY} from './customer-kinds'
import {policyForKind} from './kind-policy'
import {ANSWER_TOOL,OUTSIDE_ANSWER} from './outside-desk-names'

/** A yes to one kind of answer, in the shared door. That door knows a lasting yes for the kinds a tool declares. Here one request at a
 * time is told which kind its call is under. Every check of a call under the wide yes stays where it is. */
const every:Readonly<Record<string,string>>={[REPLY_TOOL]:REPLY,[ANSWER_TOOL]:OUTSIDE_ANSWER}
type Surface=(all:string,args:Record<string,unknown>)=>string
/** `once`: his yes is to these words alone. */
function under(options:AgentDoorOptions,surface:Surface,once=false){
 options.tools=options.tools.map(tool=>{
  const {standing}=tool
  return !every[tool.name]||!standing?tool:{...tool,standing:{...standing,...(once?{once:true as const}:{}),
   async kind(args,ctx,classes){const all=await standing.kind({...args,ask_for_kind:false},ctx,classes);return all&&surface(all,args)}}}
 })
}

/** One call to the agent door that names the kind of its answer. */
export async function kindOfCall(env:Env,options:AgentDoorOptions,request:Request){
 const rpc=await request.json().catch(()=>null) as {method?:unknown;params?:{name?:unknown;arguments?:Record<string,unknown>}}|null
 const tool=String(rpc?.params?.name),args=rpc?.params?.arguments,all=Object.hasOwn(every,tool)?every[tool]!:null
 if(rpc?.method!=='tools/call'||!all)return
 // An exact replay of an older call must reach the door's digest and outcome
 // lookup. Discovery still requires both choices. A new call cannot pass amend
 // without them, even with an old client or a reused, expired key.
 if(tool===ANSWER_TOOL&&args&&typeof args.idempotency_key==='string'&&args.then===undefined&&args.owed===undefined){
  options.tools=options.tools.map(t=>t.name!==ANSWER_TOOL?t:{...t,inputSchema:{...t.inputSchema,
   required:(t.inputSchema.required as string[]).filter(k=>k!=='then'&&k!=='owed')}})
 }
 if(typeof args?.kind!=='string')return
 const {results}=await env.DB.prepare(`SELECT link.project_id,s.surface,s.until FROM h2h_business_project link LEFT JOIN (SELECT surface,${untilColumn} FROM agent_door_standing_approvals WHERE revoked_at IS NULL) s
  ON s.surface=? OR s.surface LIKE ?`).bind(all,tool+'.kind.%').all<{project_id:string;surface:string|null;until:string|null}>()
 if(!results.length)return
 const stands=new Set(results.filter(row=>row.surface&&!hasEnded(row,Date.now())).map(row=>row.surface!)),asks=args.ask_for_kind===true
 // A name that is no name is refused by the tool itself, with the words for it.
 const {kind_id}=await nameKind(tool,{kind:args.kind},results[0]!.project_id).catch(()=>({kind_id:undefined})) as {kind_id?:string}
 if(!kind_id)return
 const found:{asksEach?:boolean}={}
 if(stands.has(kind_id)||asks)policyForKind(options,found)
 // The yes to this kind first, then one to every ordinary answer where the policy lets it count, and only then a question.
 under(options,(all,args)=>args.kind_id===kind_id&&(stands.has(kind_id)||asks&&(found.asksEach||!stands.has(all)))?kind_id:all)
}

export interface AskedKind {id:string;surface:string;name:string}
/** A request for a yes to one kind, as its page, its JSON and his answer meet it. */
export async function kindOfRequest(options:AgentDoorOptions,row:ApprovalRecord|null,answer?:Request):Promise<AskedKind|null>{
 const saved=row&&JSON.parse(row.saved) as SavedApproval,surface=saved?.standing?.surface
 if(!saved||!isKind(surface))return null
 const once=(await answer?.json().catch(()=>null) as {yes?:unknown}|null|undefined)?.yes==='once'
 policyForKind(options)
 under(options,()=>surface,once)
 return {id:row.id,surface,name:String(saved.args?.kind??'')}
}
/** A Business shows the owner the standing approvals it has words for. A yes to one kind or one address has none there: it is seen and taken back here. */
export async function withoutKinds(response:Response){
 if(!response.ok)return response
 const body=await response.json() as {standing:{surface:string}[]}
 return Response.json({...body,standing:body.standing.filter(row=>!isKind(row.surface)&&!isAddress(row.surface))},response)
}

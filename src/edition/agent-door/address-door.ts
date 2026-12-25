import type {Actor,Env} from '../../platform/env'
import {REPLY_TOOL,START_TOOL} from '../../platform/agent-message-tools'
import {ToolRefusal,type AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import type {ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {hasEnded,untilColumn} from '../../vendor/agent-base/modules/agent-door/standing-end'
import {addressId,addressYeses,forAddress,isAddress,onlyOf} from './address-yes'
import {REPLY} from './customer-kinds'
import {policyForKind} from './kind-policy'
import {replyDraft} from './mail-shown'
import {startAudience} from './start-people'

/** A yes to one address, in the shared door, as kind-door.ts does it for a kind of answer: one request at a time is told which yes its
 * call is under, and every other check of a call stays where it is. */
const tools=[REPLY_TOOL,START_TOOL]
const swap=(options:AgentDoorOptions,name:string,change:(tool:AgentDoorOptions['tools'][number])=>AgentDoorOptions['tools'][number])=>{options.tools=options.tools.map(tool=>tool.name===name?change(tool):tool)}

/** Whom the call would write to, by what is saved now. Several, or nobody: null. The mail that is prepared after this decides. */
async function goesTo(env:Env,projectId:string,tool:string,args:Record<string,unknown>){
 const actor={id:'',projectId} as Actor
 if(tool===REPLY_TOOL)return typeof args.id==='string'?(await replyDraft(env,actor,{id:args.id,content:'',follow_up:args.follow_up===true}))?.recipients??[]:[]
 return Array.isArray(args.people)&&args.people.length===1&&typeof args.people[0]==='string'?(await startAudience(env,actor,args.people as string[])).recipients:[]
}

/** One call to the agent door that writes to an address with a lasting yes, or that asks for one. */
export async function addressOfCall(env:Env,options:AgentDoorOptions,request:Request){
 const rpc=await request.json().catch(()=>null) as {method?:unknown;params?:{name?:unknown;arguments?:Record<string,unknown>}}|null
 const name=String(rpc?.params?.name),args=rpc?.params?.arguments
 if(!options.trust||rpc?.method!=='tools/call'||!tools.includes(name)||!args)return
 const asks=args.ask_for_address===true,yeses=await addressYeses(env)
 if(!asks&&!yeses.length)return
 const projectId=await env.DB.prepare('SELECT project_id FROM h2h_business_project WHERE singleton=1').first<string>('project_id')
 const [one,...others]=projectId?await goesTo(env,projectId,name,args):[]
 if(!one||others.length)return
 const address=one.email.toLowerCase(),surface=await addressId(projectId!,address),stands=yeses.some(row=>row.surface===surface&&row.address===address)
 if(!stands&&!asks)return
 const found:{asksEach?:boolean}={}
 policyForKind(options,found)
 // Whether a yes to every ordinary reply already covers it. That one never covers a first message.
 const wide=name===REPLY_TOOL&&!stands?await env.DB.prepare(`SELECT ${untilColumn} FROM agent_door_standing_approvals WHERE surface=? AND revoked_at IS NULL`).bind(REPLY).first<{until:string|null}>():null
 swap(options,name,tool=>{
  const plain=tool.standing,own=forAddress(tool,surface)
  return {...own,standing:{...own.standing!,words:{...plain?.words,...own.standing!.words},...(name===REPLY_TOOL?{ends:plain?.ends}:{}),async kind(args,ctx,classes){
   if(wide&&!hasEnded(wide,Date.now())&&!found.asksEach)return plain?.kind(args,ctx,classes)??null
   const sends=await own.standing!.kind(args,ctx,classes)
   // The company's rule was read for this one address. Another reader who came in meanwhile is never written to under it.
   if(sends&&onlyOf(args)!==address)throw new ToolRefusal('revision_conflict',undefined,{reason:'Who gets this mail has just changed. Nothing was sent. Read the record again and call once more with a new idempotency_key'})
   return sends
  }}}
 })
}

export interface AskedAddress {id:string;surface:string;address:string}
/** A request for a yes to one address, as its page, its JSON and his answer meet it. */
export async function addressOfRequest(options:AgentDoorOptions,row:ApprovalRecord|null,answer?:Request):Promise<AskedAddress|null>{
 const saved=row&&JSON.parse(row.saved) as SavedApproval&{tombstone?:object},surface=saved?.standing?.surface
 if(!saved||saved.tombstone||!isAddress(surface))return null
 const once=(await answer?.json().catch(()=>null) as {yes?:unknown}|null|undefined)?.yes==='once'
 policyForKind(options)
 swap(options,saved.tool,tool=>forAddress(tool,surface,once))
 return {id:row.id,surface,address:String((saved.summary as {recipients?:string[]}).recipients?.[0]??'')}
}

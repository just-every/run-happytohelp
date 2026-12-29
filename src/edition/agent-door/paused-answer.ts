import {createAgentDoor} from '../../vendor/agent-base/modules/agent-door/index.ts'
import type {ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import {keepUnused} from '../../vendor/agent-base/modules/agent-door/interrupted'
import {escape} from '../../vendor/agent-base/modules/agent-door/page-frame'
import {matchingRefs} from '../../vendor/agent-base/modules/agent-door/people'
import {unproven} from '../../vendor/agent-base/modules/agent-door/person-proof'
import {policyState} from '../../vendor/agent-base/modules/agent-door/policy-store'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {isPage} from './kind-pages'

/** While agents are paused a yes carries nothing out, and the shared door would close the request with it. So the owner reads of the Pause
 * before they press, and a yes that comes all the same is not used: the request waits on, until it expires. */
export async function pauseOf(rt:Runtime){
 const state=await policyState(rt),business=state.paused?rt.options.trust?.issuer:undefined
 return state.paused||state.localPaused?{note:`Agents are paused. Nothing leaves meanwhile, and you cannot approve anything. What waits here keeps waiting until it expires. Resume agents ${state.paused?state.localPaused?'under Agents and in your Business':'in your Business':'under Agents'}, then answer.`,
  url:state.localPaused||!business?rt.options.origin+'/agents':business,where:state.localPaused||!business?'Open Agents':'Go to your Business'}:null
}
export type Pause=NonNullable<Awaited<ReturnType<typeof pauseOf>>>
export const pauseNotice=({note,url,where}:Pause)=>`<div class="field"><div class="notice" data-agents-paused><p>${escape(note).replace(/^[^.]*\./,first=>`<strong>${first}</strong>`)}</p><a href="${escape(url)}">${where}</a></div></div>`
const runtimeOf=(options:AgentDoorOptions)=>({options:options as Runtime['options'],tools:[],now:options.now??Date.now}) satisfies Runtime

const unread='Agents were paused after this page was opened. Your answer was not used, nothing was sent and the request still waits.'
/** The shared page's script knows no words for a yes that came during a Pause. It then shows the request again, as for every other yes that was not used. */
export const sayPaused=(page:string)=>page.replace('const messages = {',found=>`${found}\n  agents_paused: '${unread}',`).replace("['approval_effect_changed', 'approval_interrupted'",found=>found.replace('[',"['agents_paused', "))

/** The answer to a yes given during a Pause, or null when it goes its usual way. Who may not answer the request gets the door's own refusal. */
export async function yesWhilePaused(options:AgentDoorOptions,request:Request,row:ApprovalRecord|null):Promise<Response|null>{
 const rt=runtimeOf(options)
 if(row?.state!=='pending'||request.headers.get('origin')!==options.origin||!await pauseOf(rt))return null
 const person=await options.people.session(request),saved=JSON.parse(row.saved) as SavedApproval&{tombstone?:object}
 if(!person||saved.tombstone||!(await matchingRefs(rt,person,saved.principal.person.id,saved.approvers)).length)return null
 const url=new URL(request.url),headers=new Headers(request.headers)
 for(const name of ['content-length','content-type'])headers.delete(name)
 const read=()=>createAgentDoor(options).handle(new Request(url.origin+url.pathname.replace(/\/approve$/,''),{headers}))
 const shown=await read()
 if(!shown?.ok||(await shown.json() as {approval:{state:string}}).approval.state!=='pending'||await unproven(rt,request))return null
 await keepUnused(rt,row,'agents_paused')
 const now=await read()
 return Response.json({code:'agents_paused',reason:unread,...(now?.ok?await now.json() as object:{})},{status:409,headers:{'cache-control':'no-store'}})
}

const approve=/<form action="[^"]*\/approve(?:\?[^"]*)?"[\s\S]*?<\/form>/g
/** On a request that waits, as page or JSON. The answers that a Pause does not touch stay. */
export async function withPause(options:AgentDoorOptions,response:Response){
 if(!response.ok)return response
 if(!isPage(response)){
  const body=await response.json() as {approval?:{state?:string}},pause=body.approval?.state==='pending'?await pauseOf(runtimeOf(options)):null
  if(pause)Object.assign(body.approval!,{paused:{note:pause.note,url:pause.url}})
  return Response.json(body,response)
 }
 const page=await response.text()
 if(!page.includes('data-approval-state="pending"'))return new Response(page,response)
 const pause=await pauseOf(runtimeOf(options)),said=sayPaused(page)
 return new Response(pause?said.replace(approve,'').replace('<div data-approval-summary',found=>pauseNotice(pause)+found):said,response)
}

import type {Env} from '../../platform/env'
import {asksOnly} from '../../platform/business-ask'
import {accessSection,beginAsking,businessGate,endAsking,limitedPolicy,onlyLess,readLimits,type Ask,type Ending} from '../../vendor/agent-base/modules/business-access/index'
import {actionName} from '../../vendor/agent-base/modules/agent-door/page-words'
import type {AgentDoorOptions,Person} from '../../vendor/agent-base/modules/agent-door/index'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {accessSql,readAccess,type AccessRow} from '../../modules/access/gate'
import {emailMode} from '../../modules/integrations/email-provider'
import {rerSelected} from '../../modules/integrations/rer-mail-contract'
import {ownerSigninAddress} from '../../modules/identity/owner-signin-mail'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {ANSWER_TOOL} from './outside-desk-names'
import {DRAFT,EARLIER,LIST,READ} from './outside-desk-shared'
import {ownKeyScopes} from './own-keys'
import {ownerClaimStatus} from './owner-claim-status'
import {wordsOf} from './owner-today'
import {linkedProject} from './people'
import {happySettings,nativeTeam} from './settings'
import {askOf} from './today-request'

/** What the owner's own agent opens while the Business may only ask. Its reads take in the desk he keeps, its work the drafts there.
 * An answer to a customer is there to ask for: no yes of a policy lets one go. */
const askingKeys={look:[...ownKeyScopes.look,LIST,READ,EARLIER],work:[...ownKeyScopes.work!,DRAFT],ask:[REPLY_TOOL,ANSWER_TOOL]}

/** Whatever opened this workspace before the owner turned the setting on: every sign-in of its people, every link and invitation that
 * would make one, and every connected app. Visitors keep theirs. */
const ends=(env:Env):Ending=>only=>{
 const now=Date.now(),end=(sql:string)=>env.DB.prepare(`${sql} AND ${only.sql}`).bind(now,...only.values)
 return [end("UPDATE sessions SET revoked_at=? WHERE revoked_at IS NULL AND role<>'contact'"),
  end('UPDATE magic_signins SET consumed_at=? WHERE consumed_at IS NULL'),end('UPDATE identity_tokens SET consumed_at=? WHERE consumed_at IS NULL'),
  end('UPDATE oa_tokens SET consumed_at=? WHERE consumed_at IS NULL'),end('UPDATE oa_owner_signins SET consumed_at=? WHERE consumed_at IS NULL'),
  end('UPDATE oa_business_opens SET consumed_at=? WHERE consumed_at IS NULL'),end('UPDATE edition_grants SET revoked_at=? WHERE revoked_at IS NULL'),
  end('UPDATE edition_codes SET consumed_at=? WHERE consumed_at IS NULL'),
  env.DB.prepare(`DELETE FROM agent_door_effect_head WHERE ${only.sql}`).bind(...only.values)]
}
/** Before anything else a request, a queue or the clock does here. */
export async function startBusinessAccess(env:Env):Promise<void>{
 if(env.RER_DEMO==='1')return
 const ask=asksOnly(env)
 await(ask?beginAsking({db:env.DB,ask,now:Date.now,ends:ends(env)}):endAsking(env.DB))
}

/** The door's options under this setting: the owner's rules, his own agents, and the last limits his Business signed. */
export async function underAccess(env:Env,options:AgentDoorOptions):Promise<AgentDoorOptions>{
 if(env.RER_DEMO==='1')return options
 const ask=asksOnly(env),limits=ask?await readLimits(env.DB):null
 const asking=limits?{...options,ownKeys:options.ownKeys&&askingKeys}:options
 return {...asking,...(limits?{companyPolicy:limitedPolicy(asking,limits)}:{}),businessAccess:ask?.mode??'enter',ownerSection:()=>section(env,options,ask)}
}

async function section(env:Env,options:AgentDoorOptions,ask:Ask|null){
 if(!ask&&!options.trust)return ''
 const link=await linkedProject(env)
 const [password,paused]=await env.DB.batch<{found:number}>([env.DB.prepare('SELECT count(*) found FROM credentials WHERE user_id=?').bind(link?.owner_user_id??''),
  env.DB.prepare('SELECT count(*) found FROM agent_door_state WHERE local_paused=2')])
 const mail=!rerSelected(env)&&(emailMode(env)==='remote'||!!ownerSigninAddress(env))
 return accessSection({app:options.name,mode:ask?.mode??'enter',signin:password!.results[0]!.found?'with your password':mail?'with a link from your own mail provider':null,pausedByBusiness:!!paused!.results[0]!.found,
  check:link?[{href:`/projects/${link.project_id}/agents`,label:'the people in Team'},{href:`/projects/${link.project_id}/api-settings`,label:'API tokens'},{href:`/projects/${link.project_id}/webhook-settings`,label:'webhooks'}]:[]})
}

/** Answers whatever the Business sends, while it may only ask. Null: the request is none of its. */
export async function fromBusiness(env:Env,origin:string,door:()=>AgentDoorOptions,asOwner:(request:Request,owner:Person)=>Promise<Response|null>,request:Request){
 const ask=env.RER_DEMO==='1'?null:asksOnly(env)
 if(!ask)return null
 const options=door()
 return businessGate({ask,door:{...options,ownKeys:options.ownKeys&&askingKeys},native:['/api/rer/business-project'],asOwner,
  words:saved=>askOf(actionName({options,tools:options.tools,now:Date.now} as Runtime,saved.tool,'uri' in saved.summary?saved.summary.uri:undefined),wordsOf(saved)),
  settings:(link,request)=>happySettings({...env,...link},onlyLess(nativeTeam(env),async id=>roleOf(env,id))).handle(request),
  ownerClaimStatus:async(link,request)=>ownerClaimStatus(request,{...env,...link})},request)
}

async function roleOf(env:Env,id:string){
 const link=await linkedProject(env)
 if(!link)return null
 const access=readAccess(await env.DB.prepare(accessSql()).bind(link.project_id,id).first<AccessRow>()??undefined)
 return !access?null:id===link.owner_user_id||access.base==='owner'?'owner':access.base==='admin'?'admin':'member'
}

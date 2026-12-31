import type {Env} from '../../platform/env'
import {asksOnly} from '../../platform/business-ask'
import {accessSection,businessGate,limitedPolicy,onlyLess,readLimits,type Ask} from '../../vendor/agent-base/modules/business-access/index'
import {actionName} from '../../vendor/agent-base/modules/agent-door/page-words'
import type {AgentDoorOptions,Person} from '../../vendor/agent-base/modules/agent-door/index'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {accessSql,readAccess,type AccessRow} from '../../modules/access/gate'
import {emailMode} from '../../modules/integrations/email-provider'
import {rerSelected} from '../../modules/integrations/rer-mail-contract'
import {ownerSigninAddress} from '../../modules/identity/owner-signin-mail'
import {policyState} from '../../vendor/agent-base/modules/agent-door/policy-store'
import {businessOwnerSection} from './business-owner-page'
import {ownerClaimStatus} from './owner-claim-status'
import {wordsOf} from './owner-today'
import {linkedProject} from './people'
import {isManagedInstallation} from './trust'
import {happySettings,nativeTeam} from './settings'
import {askOf} from './today-request'

/** Only an explicit local rule for sending outside can let an own key answer without a yes. A Business policy still
 * limits an own key, but cannot give that yes. Leave the policy and approval evidence for other callers alone. */
function ownAnswerPolicy(options:AgentDoorOptions):NonNullable<AgentDoorOptions['companyPolicy']>{
 return {async decide(input,ctx){
  const rules=options.trust?null:(await policyState({options,tools:options.tools,now:ctx.now})).document
  return limitedPolicy(options,{business:null,revision:null,document:null,rules}).decide(input,ctx)
 }}
}

/** The door's options under this setting: the owner's rules, their own agents, and the last limits their Business signed. */
export async function underAccess(env:Env,options:AgentDoorOptions):Promise<AgentDoorOptions>{
 if(env.RER_DEMO==='1')return options
 const ask=asksOnly(env),limits=ask?await readLimits(env.DB):null
 const ownKeys=options.ownKeys&&!limits?{...options.ownKeys,askPolicy:ownAnswerPolicy(options)}:options.ownKeys
 return {...options,ownKeys,...(limits?{companyPolicy:limitedPolicy(options,limits)}:{}),businessAccess:ask?.mode??'enter',businessAccessEnds:alsoEnds,ownerSection:async()=>await section(env,options,ask)+await businessOwnerSection(env)}
}

/** For the owner, on the Agents page and in what rer prints before it turns the choice on. */
const alsoEnds='Paired computers end too, and replies that were scheduled are taken back. Your chat widget gets a new secret: if your website signs your customers in to the chat, it needs the new one from Settings, Chat widget.'

async function section(env:Env,options:AgentDoorOptions,ask:Ask|null){
 // Run Edit Run hosts a managed installation, so there an owner's setting would keep nobody out.
 if(!ask&&(!options.trust||isManagedInstallation(env)))return ''
 const link=await linkedProject(env)
 const [password,paused]=await env.DB.batch<{found:number}>([env.DB.prepare('SELECT count(*) found FROM credentials WHERE user_id=?').bind(link?.owner_user_id??''),
  env.DB.prepare('SELECT count(*) found FROM agent_door_state WHERE local_paused=2')])
 const mail=!rerSelected(env)&&(emailMode(env)==='remote'||!!ownerSigninAddress(env))
 return accessSection({app:options.name,mode:ask?.mode??'enter',signin:password!.results[0]!.found?'with your password':mail?'with a link from your own mail provider':null,pausedByBusiness:!!paused!.results[0]!.found,command:access=>'pnpm run business-access '+access,olderEnters:true,
  alsoEnds,
  check:link?[{href:`/projects/${link.project_id}/agents`,label:'the people in Team'},{href:`/projects/${link.project_id}/api-settings`,label:'API tokens'},{href:`/projects/${link.project_id}/webhook-settings`,label:'webhooks'},
   {href:`/projects/${link.project_id}/workflow-settings`,label:'workflows'},{href:`/projects/${link.project_id}/ais`,label:'what AI is told'},
   {href:`/projects/${link.project_id}/slack-settings`,label:'Slack'},{href:`/projects/${link.project_id}/support-channels`,label:'support channels'},{href:`/projects/${link.project_id}/plugins`,label:'plugins'},{href:'/users/profile',label:'your password and passkeys'}]:[]})
}

/** Answers whatever the Business sends, while it may only ask. Null: the request is none of its. */
export async function fromBusiness(env:Env,origin:string,door:()=>AgentDoorOptions,asOwner:(request:Request,owner:Person)=>Promise<Response|null>,request:Request){
 const ask=env.RER_DEMO==='1'?null:asksOnly(env)
 if(!ask)return null
 const options=door()
 return businessGate({ask,door:{...options,businessAccess:ask.mode},native:['/api/rer/business-project'],asOwner,
  words:saved=>askOf(actionName({options,tools:options.tools,now:Date.now} as Runtime,saved.tool,'uri' in saved.summary?saved.summary.uri:undefined),wordsOf(saved)),
  settings:async(link,request)=>{await startedAgain(env.DB);return happySettings({...env,...link},onlyLess(nativeTeam(env),async id=>roleOf(env,id))).handle(request)},
  ownerClaimStatus:async(link,request)=>ownerClaimStatus(request,{...env,...link})},request)
}

/** A Stop detaches a tool for good, and the settings of a detached one take nothing more. Here Stop is a pause the owner can end: once
 * they did, the Business is heard again, so that its next Stop stops. */
const startedAgain=(db:D1Database)=>db.batch([
 db.prepare(`UPDATE bs_settings SET stopped=0 WHERE singleton=1 AND stopped=1 AND EXISTS(SELECT 1 FROM agent_door_business_asks WHERE id=1 AND since>0 AND stopped=1)
  AND NOT EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND local_paused<>0)`),
 db.prepare('UPDATE agent_door_business_asks SET stopped=0 WHERE id=1 AND stopped=1 AND EXISTS(SELECT 1 FROM bs_settings WHERE singleton=1 AND stopped=0)'),
])

async function roleOf(env:Env,id:string){
 const link=await linkedProject(env)
 if(!link)return null
 const access=readAccess(await env.DB.prepare(accessSql()).bind(link.project_id,id).first<AccessRow>()??undefined)
 return !access?null:id===link.owner_user_id||access.base==='owner'?'owner':access.base==='admin'?'admin':'member'
}

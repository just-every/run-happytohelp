import {reminderPage} from './desk-reminders-page'
import type {Env} from '../../platform/env'
import type {AgentDoorOptions,Person} from '../../vendor/agent-base/modules/agent-door/index'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {approvalNow,canReadApproval,type approvalView} from '../../vendor/agent-base/modules/agent-door/approvals'
import {settleListed} from '../../vendor/agent-base/modules/agent-door/interrupted'
import {businessRunning} from '../../vendor/agent-base/modules/agent-door/business-state'
import {policyState} from '../../vendor/agent-base/modules/agent-door/policy-store'
import {json} from '../../vendor/agent-base/modules/agent-door/errors'
import {agentPage} from '../../vendor/agent-base/modules/agent-door/pages'
import {openProof} from '../../modules/identity/business-open.mjs'
import {rememberOpenReturn} from '../../modules/identity/open-return'
import {emailMode} from '../../modules/integrations/email-provider'
import {firstPassword} from '../../modules/identity/first-password'
import {signinMailMode} from '../../modules/identity/magic-link'
import {signedInAt} from '../../modules/identity/session'
import {signinMailReaches} from '../../modules/identity/two-factor/email-step-up'
import {withDraftSources} from './draft-sources'
import {replyMoneyPage} from './reply-money-page'
import {fileChoice} from './file-policy'
import {withMailView} from './mail-page'
import {hostedApprovals} from './hosted-approvals'
import {hostedGrantInventory} from './hosted-management-grants'
import {personProven} from '../../vendor/agent-base/modules/agent-door/person-proof'
import {OWN_KEYS_PAGE} from '../../vendor/agent-base/modules/agent-door/own-keys'
import {ownKeysPage} from '../../vendor/agent-base/modules/agent-door/own-keys-page'
import {confirmFirst} from './own-keys'
import {BUSINESS_OWNER_PAGE} from './business-owner'
import {mailsWait,TOGETHER_PAGE,togetherPage} from './together'
import {businessOwnerPage} from './business-owner-page'
import {assistantLine,linkScript,ownerAgentsPage,ownerElsewherePage,ownerRequestPage,signedOutPage,waits,wayIn,whyNot,type WayIn} from './hosted-management-page'
import {hostedManagementSession,nativeSessionState,unprovenOwner} from './people'

const requestPath=/^\/agents\/(?:api\/)?approvals\/([^/]+)$/

/** Where a signed Open comes from, once this installation is linked to its running Business. */
const businessToOpenFrom=async(env:Env,options:Runtime['options'])=>options.trust&&await openProof(env)?.available()?options.trust.issuer:null

async function wayInFor(env:Env,options:Runtime['options'],person:Person,request:Request):Promise<WayIn>{
 const email=await signinMailReaches(env,person.email)?person.email:null,business=await businessToOpenFrom(env,options)
 if(business)return {kind:'business',url:business,email}
 if(email)return {kind:'mail',email}
 const token=request.headers.get('cookie')?.match(/(?:^|;\s*)h2h_session=([^;]+)/)?.[1],state=await firstPassword(env,person,token?signedInAt(token):null)
 if(state)return {kind:'password',state}
 return {kind:emailMode(env)==='local'?'local':'off'}
}

/** What waits for the owner until he proves who he is. `installer` is every request of the agents he installed himself,
 * answered ones too; those of them that wait stand in `held` with the rest. */
async function waitingFor(env:Env,rt:Runtime,request:Request,person:Person){
 const hosted=rt.options.installer&&rt.options.trust?await hostedManagementSession(env,request):null
 const installer=hosted?await hostedApprovals(env,hosted.person.id,hosted.projectId,rt.options):[]
 const read=async()=>(await env.DB.prepare(`SELECT * FROM agent_door_approvals WHERE state IN ('pending','executing') AND json_extract(saved,'$.expires_at')>?
  AND json_extract(saved,'$.tombstone') IS NULL AND COALESCE(json_extract(saved,'$.principal.clientId'),'') NOT LIKE 'installer-grant:%'
  ORDER BY rowid DESC LIMIT 200`).bind(new Date(rt.now()).toISOString()).all<Parameters<typeof approvalView>[1]>()).results
 let rows=await read()
 if(await settleListed(rt,rows))rows=await read()
 rows=rows.filter(row=>row.state==='pending')
 const state=await policyState(rt),readable=await Promise.all(rows.map(row=>canReadApproval(rt,person,JSON.parse(row.saved))))
 const others=await Promise.all(rows.filter((_,index)=>readable[index]).map(row=>approvalNow(rt,row,state,person)))
 return {hosted,installer,held:[...installer.filter(item=>item.state==='pending'),...others]}
}

/** The state of the agents on Base's page, with what it means for the built-in assistant, and one page for several mails that wait. */
async function withAssistantLine(page:Response,mails:Awaited<ReturnType<typeof mailsWait>>,files:string,money:string){
 const total=mails.local+mails.fresh
 const reminders=mails.desk?`<p><a href="${reminderPage}" data-checks-link>Check promises and reply outcomes</a></p>`:''
 const label=mails.fresh?`Review ${total===1?'1 reply':total+' replies'}`:`Read and answer ${total} mails on one page`
 const html=(await page.text()).replace(/<p data-agents-state>Agents are (paused|on)\.<\/p>(?:<p>Paused in Business\.<\/p>)?/,(state,now)=>state+assistantLine(now==='paused'))
  .replace(/(<section aria-labelledby="policy-title">[\s\S]*?)(<details data-policy-editor>|<\/section>)/,(_,policy,end)=>policy+money+(money&&files?`<div class="field">${files}</div>`:files)+end)
  .replace('<h2 id="approvals-title">Waiting for approval</h2>',title=>title+reminders+(total>1||mails.fresh?`<p><a class="button" href="${TOGETHER_PAGE}" data-together-link>${label}</a></p>`:''))
 return new Response(html,page)
}

/** Base shows a person who may decide their page. Everyone else learns here how to get in, and the owner what waits. */
export const presentAgents=(env:Env):NonNullable<AgentDoorOptions['presentPage']>=>async(rt,request,person)=>{
 const path=new URL(request.url).pathname,shown=request.method==='GET'?requestPath.exec(path)?.[1]:undefined
 const keys=path===OWN_KEYS_PAGE,proven=!!person&&await personProven(rt,request)
 if(person&&keys&&person.role==='owner'&&proven)return ownKeysPage(rt,request,person,await confirmFirst(env,request,person.email,await businessToOpenFrom(env,rt.options)))
 if(person?.role==='owner'&&path===BUSINESS_OWNER_PAGE)return businessOwnerPage(env,rt,person)
 if(person&&path===TOGETHER_PAGE)return togetherPage(env,rt,request,person)
 if(person){
  const page=await withMailView(env,shown,await withDraftSources(env,person,shown,await agentPage(rt,request,person)))
  const said=path==='/agents'?await withAssistantLine(page,await mailsWait(env,person,proven),await fileChoice(env,proven&&person.role==='owner'),await replyMoneyPage(env,rt,proven&&person.role==='owner'?person.id:null)):page
  return proven||!await businessToOpenFrom(env,rt.options)?said:rememberOpenReturn(request,said)
 }
 const owner=await unprovenOwner(env,request)
 if(!owner){
  if((await nativeSessionState(env,request)).owes)return signedOutPage({kind:'owes'},path)
  const business=rt.options.trust&&await businessRunning(rt.options.people)?rt.options.trust.issuer:null
  const page=signedOutPage({kind:'signed-out',mail:await signinMailMode(env)==='remote',business},path)
  return business?rememberOpenReturn(request,page):page
 }
 const way=await wayInFor(env,rt.options,owner.person,request),back=(page:Response)=>way.kind==='business'?rememberOpenReturn(request,page):page
 // He sees his keys and stops them. Letting an agent in is a decision, so the way in stands where the form would.
 if(keys)return ownKeysPage(rt,request,owner.person,{html:`<section aria-label="Sign in">${wayIn(way,'make a key')}</section>`,script:linkScript})
 const {hosted,held}=await waitingFor(env,rt,request,owner.person)
 if(path==='/agents')return back(ownerAgentsPage(rt,way,held,hosted&&rt.options.installer?(await hostedGrantInventory(env,hosted.person,hosted.projectId,rt.options.installer)).grants:[],
  (state=>state.paused||state.localPaused)(await policyState(rt))))
 const item=held.find(item=>item.id===requestPath.exec(path)?.[1])
 return back(item?await withMailView(env,shown,await withDraftSources(env,owner.person,shown,ownerRequestPage(rt,way,item))):ownerElsewherePage(way,held.length))
}

/** The JSON door's 401 for that owner names the sign-in that opens it, and a read shows what waits. Nobody else gets more. */
export async function sayWhatWaits(env:Env,options:AgentDoorOptions,request:Request,refused:Response){
 const owner=await unprovenOwner(env,request)
 if(!owner)return refused
 const rt:Runtime={options:options as Runtime['options'],tools:options.tools,now:options.now??Date.now}
 const way=await wayInFor(env,rt.options,owner.person,request),path=new URL(request.url).pathname,{held,installer}=await waitingFor(env,rt,request,owner.person)
 const sign_in={code:'owner_sign_in_required',waiting:held.length,by:way.kind==='business'?'business_open':way.kind==='mail'?'email_link':way.kind==='password'?'first_password':way.kind==='local'?'local_entry':'owner_email_off',
  message:`${held.length?waits(held.length)+'. ':''}${whyNot(way,'answer')}`,url:options.origin+(requestPath.test(path)?path.replace('/api/','/'):'/agents')}
 if(request.method==='GET'){
  if(path==='/agents/api/approvals')return json({approvals:[...held,...installer.filter(item=>item.state!=='pending')],sign_in})
  const approval=held.find(item=>item.id===requestPath.exec(path)?.[1])
  if(approval)return json({approval,sign_in})
 }
 return json({code:'unauthenticated',sign_in},401)
}

import {changeReminder,remindersRequested} from './desk-reminders-page'
import {withDeskOutcome} from './desk-outcome'
import {approvePublication} from './publication-approval'
import {withPublicationView} from './publication-view'
import {publicationHistory,publicationReads} from './publication-standing'
import {catchupScope} from '../../modules/move-in/door/catchup/order'
import {receiverDeployment} from './receiver-deployment'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {BUSINESS_OWNER_API,BUSINESS_OWNER_PAGE,businessOwnerDoor} from './business-owner'
import {effectOwner} from './effect-owner'
import {holdForOwner} from './ask-owner'
import {fromBusiness,underAccess} from './business-access'
import {noteDecline} from './carried-no'
import {readHeld,todayRead} from './marked-read'
import {nativePress} from './native-press'
import {PRESS_HEADER} from './native-press-wire'
import {withTicketSince,yesToShown} from './owner-answers'
import {withLastingYes} from './lasting-yes'
import {withMailState} from './approved-mail'
import {withPause,yesWhilePaused} from './paused-answer'
import {withReach} from './yes-reach'
import {noticeStanding} from './notice-standing'
import {markDeclined} from './answer-kinds'
import {kindOfCall,kindOfRequest,withoutKinds} from './kind-door'
import {addressOfCall,addressOfRequest} from './address-door'
import {withAddress,withStandingAddresses} from './address-pages'
import {withKind,withStandingKinds} from './kind-pages'
import {kindOfStanding} from './kind-policy'
import {noteOpened,withOpened,withRunsOut} from './opened-requests'
import {withTimePassed} from './runs-out-page'
import {TOGETHER_PAGE} from './together'
import {reviseAnswer} from './freshdesk-review'
import {withOwnLines} from './request-lines'
import {replyToShown} from './external-tools'
import {draftExecutionReceipt}from './draft-execution-receipt'
import {plainAnswer} from './plain-answers'
import {planMayRunAgain} from './plan-repeat'
import {rememberCaller} from './draft-sources'
import {installerPerson,usesInstallerIdentity} from './installer-owner'
import {happyInstaller} from './installer'
import {INSTALLER_GRANT_PATH} from '../../vendor/agent-base/modules/agent-door/installer-grants'
import {handleInstallerIssue} from './installer-issue'
import {approvalPeople} from './installer-approval'
import type {AgentDoorOptions,Person} from '../../vendor/agent-base/modules/agent-door/index'
import type {ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {installationTrust} from './trust'
import {followCompanyRule,startUnderCompanyRule} from './quiet-start'
import {followStop} from './ai-stop'
import {createAgentDoor} from '../../vendor/agent-base/modules/agent-door/index.ts'
import {ASKS_PATH} from '../../vendor/agent-base/modules/business-access/asks'
import {NATIVE_APPROVAL_READ_PATH,POLICY_CHANGE_HEADER} from '../../vendor/agent-base/modules/agent-door/native-approval-wire'
import {chooseReplyMoney,MONEY_CHOICE,PRICE_CHOICE,RULE_CHOICE} from './reply-money-setting'
import {chooseFiles,FILE_POLICY,fileRule,rememberFileRule} from './file-policy'
import {fileDoor,isFilePath} from './files-door'
import {isAgentPath,ownerSponsorPath,PRESS_PATH} from './path'
import {answerDoorOverloads} from './busy'
import type {Env} from '../../platform/env'
import {withOwnerAddress} from '../../platform/owner-address'
import {namesPersonBeingErased} from './named-people'
import {happyPeople,nativePerson,provesPerson,showsNobody} from './people.ts'
import {happySettings} from './settings.ts'
import {handleHostedManagement} from './hosted-management'
import {presentAgents,sayWhatWaits} from './owner-door'
import {ownKeyScopes,provenNow} from './own-keys'
import {happyTools,notTools} from './tools.ts'
import {happyResources} from './resources.ts'
import {localCredential,currentGrantScopes} from './local-credentials.ts'
import {healImportDoor} from '../../modules/move-in/door/authority'
import {handleAgentMcpUpload} from '../../modules/move-in/door/agent-upload'
import {ownerClaimStatus,sponsorNativeOwner} from './owner-claim-status'
export function happyDoorOptions(env:Env,origin:string,installerIdentity=false):AgentDoorOptions{
 const people=happyPeople(env),trust=installationTrust(env,origin)
 // Whoever holds the deployment can open a session of the owner, and an agent may be the one: it reads and never decides.
 people.provesPerson=request=>provesPerson(env,request)
 people.provenNow=request=>provenNow(env,request)
 if(installerIdentity)people.person=id=>installerPerson(env,id)
 const tools=happyTools(env)
 return {seed:'happytohelp',name:'HappyToHelp',specialist:'support agent',presentPage:presentAgents(env),db:env.DB,origin,trust,people,tools,resources:happyResources(env),notTools,
  requireLocalPolicy:true,receiverQualification:receiverDeployment(env),
  // Every tool whose first call of a kind waits for the owner, so that his Business can read each such request.
  nativeApprovalRead:tools.filter(tool=>tool.standing).map(tool=>tool.name),
  companyHoldRead:(rt,record,lookup)=>readHeld(env,rt,record,lookup),
  effectAuthority:(business,installation)=>effectOwner(env,business,installation),
  ...(env.RER_DEMO==='1'?{}:{ownKeys:ownKeyScopes,installer:happyInstaller(env),ownerSponsor:{
   status:request=>ownerClaimStatus(request,env),
   nativeOwner:sponsorNativeOwner(env),
   doorKey:String(env.RER_OWNER_CLAIM_INSTALLATION_ID??''),
   scopes:['happytohelp.conversations.list','happytohelp.conversations.read','happytohelp.conversations.draft'],
   person:(id,guard)=>nativePerson(env,id,false,guard),
  }}),
  erasure:{secret:String(env.INTEGRATION_ENCRYPTION_KEY??''),async fenced(name,args){
   if(await namesPersonBeingErased(env,name,args))return true
   if(typeof args.id!=='string')return false
   return !!await env.DB.prepare("SELECT 1 FROM contacts contact JOIN conversations ticket ON ticket.project_id=contact.project_id AND ticket.contact_id=contact.id JOIN h2h_business_project link ON link.project_id=ticket.project_id WHERE ticket.id=? AND json_extract(contact.metadata_json,'$.is_erasing')=1").bind(args.id).first()
  }},
  localCredentials:request=>localCredential(env,request),currentScopes:principal=>currentGrantScopes(env,principal),
  prompts:[{name:'support-shift',title:'Support shift',description:'Read the selected ticket and current context, preserve private notes, prepare internal work and inspect native outcomes. Connector execution, sending and publication retain their native authority.',clauses:['CONVERSATION-001','CONTEXT-001','DELEGATION-001'],messages:()=>[{role:'user',content:{type:'text',text:'Read integrations first: mail_arrival says whether customer mail arrives and replies says what one approval covers. Find the customer ticket, read its transcript and context, then assign and add an internal note under current company policy. Read the ticket again to confirm the native effect. Never infer recovery or customer delivery from a connector claim.'}}]}],
 }
}
/** `owner`: his answer came through his own computer (business-access). It counts as his press on the approval page. */
async function handleDoor(env:Env,origin:string,request:Request,owner?:Person){
 let options=happyDoorOptions(env,origin,usesInstallerIdentity(request))
 if(owner)options.people={...options.people,session:async()=>owner,provesPerson:async()=>true}
 // The signed history contract first exists in catalogue 2. Preserve the
 // original discovery and OAuth scope lists until this installation adopts it.
 const path=new URL(request.url).pathname
 if(path!=='/api/rer/agent-policy'&&!await env.DB.prepare('SELECT id FROM agent_door_effect_head WHERE id=1').first()){
  options.tools=options.tools.filter(tool=>tool.scope!==catchupScope)
 }
 const approvalId=request.method==='POST'?/^\/agents\/api\/approvals\/([^/]+)\/approve$/.exec(path)?.[1]:undefined
 if(approvalId)options.people=approvalPeople(env,options.people,request,approvalId)
 options.companyPolicy=holdForOwner(options)
 options=await underAccess(env,options)
 if(path===TOGETHER_PAGE&&request.method==='POST'&&!owner)return remindersRequested(request)?changeReminder(env,options,request):reviseAnswer(env,options,request)
 if(path===PRESS_PATH)return nativePress(env,options,request,'press')
 if(path===NATIVE_APPROVAL_READ_PATH&&request.headers.get(PRESS_HEADER)==='v1')return nativePress(env,options,request,'read')
 const shownId=approvalId??(request.method==='GET'?/^\/agents\/(?:api\/)?approvals\/([^/]+)$/.exec(path)?.[1]:undefined)
 const asking=shownId?await env.DB.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(shownId).first<ApprovalRecord>():null
 const kind=await kindOfRequest(options,asking,approvalId?request.clone() as Request:undefined)
 const address=await addressOfRequest(options,asking,approvalId?request.clone() as Request:undefined)
 if(approvalId){
  const paused=await yesWhilePaused(options,request.clone() as Request,asking)
  if(paused)return paused
  const publication=await approvePublication(options,request,approvalId,asking)
  if(publication)return publication
  const shown=await yesToShown(env,options,request,approvalId,!!owner)
  if(shown instanceof Response)return shown
  if(shown){
   const reply=replyToShown(env,shown)
   options.tools=options.tools.map(tool=>tool.name===reply.name?reply:tool)
  }
 }
 const history=path==='/agents/api/standing'||path.startsWith('/agents/api/standing/')
 const standing=/^\/agents\/(?:api\/)?standing\/([^/]+)/.exec(path)?.[1]
 if(standing)await kindOfStanding(env,options,standing)
 if(path==='/mcp'){
  await kindOfCall(env,options,request.clone() as Request)
  await addressOfCall(env,options,request.clone() as Request)
 }
 if(path==='/mcp'||path==='/api/rer/standing-approvals-read'||path==='/agents'||path.startsWith('/agents/standing/')){
  options.db=publicationReads(options.db)
 }
 const read=path===NATIVE_APPROVAL_READ_PATH?request.clone() as Request:null
 const asked=path==='/mcp'?request.clone() as Request:null,caller=asked?rememberCaller(options):undefined
 const repeat=asked?.clone() as Request|undefined
 const noted=owner?request.clone() as Request:null
 let response=await createAgentDoor(options).handle(request)
 if(read&&response)return todayRead(env,options,read,response)
 if(path==='/api/rer/standing-approvals-read'&&response)return withoutKinds(response)
 if(repeat&&response&&await planMayRunAgain(env.DB,repeat.clone() as Request,response))response=await createAgentDoor(options).handle(repeat)
 if(asked&&response)return plainAnswer(env,options,asked,response,caller)
 if(response?.status===401&&path.startsWith('/agents/api/'))return sayWhatWaits(env,options,request,response)
 if(shownId&&response){
  if(request.method==='GET'&&response.ok&&!owner)await noteOpened(env,request,shownId)
  const current=await withPublicationView(env,options,request,asking,response)
  const shown=await withMailState(env,request,shownId,await withLastingYes(env,shownId,await withTimePassed(env,shownId,await withTicketSince(env,request,shownId,current))))
  const named=kind?await withKind(env,origin,kind,shown):address?await withAddress(address,shown):shown
  const outcome=await withDeskOutcome(env,shownId,named)
  return withOwnLines(await withPause(options,await withReach(env,options,asking&&(JSON.parse(asking.saved) as SavedApproval).standing?.surface,outcome)))
 }
 const declined=request.method==='POST'&&response?.ok?/^\/agents\/api\/approvals\/([^/]+)\/reject$/.exec(path)?.[1]:undefined
 if(declined)await markDeclined(env,declined)
 if(declined&&owner)await noteDecline(env,declined,noted!)
 if(!response?.ok||!history&&!standing&&path!=='/agents')return response
 const records=await noticeStanding(env.DB,history?await publicationHistory(env.DB,response):response,standing)
 const named=await withStandingAddresses(env,request,await withStandingKinds(env,request,records,options))
 return standing&&request.method==='GET'?withReach(env,options,(await env.DB.prepare('SELECT surface FROM agent_door_standing_approvals WHERE id=?').bind(decodeURIComponent(standing)).first<{surface:string}>())?.surface,named):named
}
const originOf=(request:Request,env:Env)=>typeof env.APP_ORIGIN==='string'?new URL(env.APP_ORIGIN).origin:new URL(request.url).origin
/** While the Business may ask and not enter, all it sends ends here. Null: the setting is off, or the request is somebody else's. */
export function handleBusinessRequest(request:Request,env:Env){
 const origin=originOf(request,env)
 return following(env,request,async path=>{
  const response=await fromBusiness(env,origin,()=>happyDoorOptions(env,origin),(answer,owner)=>handleDoor(env,origin,answer,owner),request)
  if(path==='/api/rer/agent-policy'&&response?.ok)await followCompanyRule(env,true)
  return path===ASKS_PATH&&response?withOpened(env,request,response):response
 })
}
/** Every road by which a Stop, a Pause or their end arrives. The built-in assistant follows before the answer goes out. What stood
 * before is followed first, so that an end finds what it ends. An answer that failed on its way gives nothing back. */
const stops=['/api/rer/agent-policy','/api/rer/business-settings','/agents/api/pause']
async function following(env:Env,request:Request,answer:(path:string)=>Promise<Response|null>){
 const path=new URL(request.url).pathname
 if(request.method!=='POST'||!stops.includes(path))return answer(path)
 await followStop(env)
 let answered=false
 try{const response=await answer(path);answered=true;return response}finally{await followStop(env,answered)}
}
export async function handleAgentRequest(request:Request,env:Env){
 const path=new URL(request.url).pathname
 if(!isAgentPath(path))return null
 const response=await answerDoorOverloads(request,env,(request,env)=>agentResponse(request,env,path))
 // Every answer says it, a refusal or an overload too, so Business can tell this version from one that cannot.
 if(path===NATIVE_APPROVAL_READ_PATH&&request.headers.get(POLICY_CHANGE_HEADER)==='v1')response?.headers.set(POLICY_CHANGE_HEADER,'v1')
 if(path===NATIVE_APPROVAL_READ_PATH)response?.headers.set(PRESS_HEADER,'v1')
 return response
}
async function agentResponse(request:Request,env:Env,path:string){
 const origin=originOf(request,env)
 try{
  const own=await withOwnerAddress(env),response=await following(own,request,path=>answered(request,own,path,origin))
  return path===NATIVE_APPROVAL_READ_PATH&&response?await withRunsOut(own,request,await withOpened(own,request,response)):response
 }catch{return Response.json({code:'agent_door_unavailable'},{status:503,headers:{'cache-control':'no-store'}})}
}
async function answered(request:Request,env:Env,path:string,origin:string):Promise<Response|null>{
 if(path==='/api/rer/business-settings'){
  const response=await happySettings(env).handle(request)
  // A signed retry can acknowledge a revision whose settings committed before
  // import binding. Heal that distinct second commit without an owner session.
  const acknowledged=response?.status===409&&Number.isSafeInteger((await response.clone().json() as {rev?:number}).rev)
  if(response?.ok||acknowledged)await healImportDoor(env,undefined,true)
  return response
 }
 if(path===INSTALLER_GRANT_PATH)return await handleInstallerIssue(env,happyDoorOptions(env,origin,true),request)
 if([MONEY_CHOICE,PRICE_CHOICE,RULE_CHOICE].includes(path))return chooseReplyMoney(env,happyDoorOptions(env,origin),request,path)
 if(path===FILE_POLICY)return chooseFiles(env,happyDoorOptions(env,origin),request)
 if(path===BUSINESS_OWNER_API)return businessOwnerDoor.fetch(request,env)
 if((path===BUSINESS_OWNER_PAGE||path===TOGETHER_PAGE)&&request.method==='GET'){
  const options=happyDoorOptions(env,origin) as Runtime['options']
  return presentAgents(env)({options,tools:options.tools,now:Date.now},request,await options.people.session(request))
 }
 if(isFilePath(path)){
  const options=happyDoorOptions(env,origin) as Runtime['options']
  return fileDoor(env,{options,tools:options.tools,now:Date.now},request)
 }
 if(path==='/agents'||path.startsWith('/agents/')){
  const managed=await handleHostedManagement(env,request,happyDoorOptions(env,origin))
  if(managed)return managed
 }
 if(path===ownerSponsorPath)return await handleDoor(env,origin,request)
 const setsRule=path==='/api/rer/agent-policy'||path==='/agents/api/policy'&&request.method==='PUT'
 // The company's rule decides what goes out without a yes, so setting it takes the same proof as saying yes.
 if(setsRule&&path==='/agents/api/policy'&&await showsNobody(env,request))return Response.json({code:'person_proof_required'},{status:403,headers:{'cache-control':'no-store'}})
 // What an updated store found standing is settled before another rule takes its place.
 if(setsRule)await followCompanyRule(env,true)
 const before=setsRule?await fileRule(env):null
 const response=await handleAgentMcpUpload(request,env)??await handleDoor(env,origin,request)
 if(before&&response?.ok)await rememberFileRule(env,before)
 // The Business hears that its policy is in force once the assistant follows it too, and a new installation starts quiet
 // under a rule to ask first. A signed retry heals a delivery whose second commit was lost.
 if(setsRule&&(response?.ok||path==='/api/rer/agent-policy'&&response?.status===409)){await followCompanyRule(env);await startUnderCompanyRule(env)}
 return path==='/mcp'&&response?await draftExecutionReceipt(env,request,response):response
}

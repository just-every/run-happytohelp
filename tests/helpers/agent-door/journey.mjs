import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {webcrypto,randomUUID,randomBytes} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {protectedFeedback} from './feedback.mjs'
import {supportToolsJourney} from './support-tools.mjs'
import {externalActionsJourney,externalMailEdge} from './external-actions.mjs'
import {externalSafetyJourney} from './external-safety.mjs'
import {agentDoorTicketScope} from './ticket-scope.mjs'
import {agentDoorArticleSearch} from './article-search.mjs'
import initializeReviewer from './initialize-reviewer.mjs'
import {checkAgentArtifacts} from '../../../src/vendor/agent-base/modules/agent-door/erasure.ts'
import {contactAgentArtifacts,memberAgentArtifacts} from '../../../src/edition/agent-door/artifacts.ts'
import {doorCustody,slackEdge} from './custody.mjs'
import {dayBearerJourney} from './day-bearer.mjs'
import {cutoverStatusJourney} from './cutover-status.mjs'
import {importPhaseFixture} from './import-phase-fixtures.mjs'
import {accessToken,autonomousPolicy,policyEnvelope,signJws,seconds} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

// An agent that turns milliseconds into a time of day tells a customer the wrong one: each stands beside its ISO time.
function readableTimes(value,path){
 if(!value||typeof value!=='object')return
 for(const [name,item] of Object.entries(value)){
  if(Number.isInteger(item)&&item>1e12&&item<4.1e12)assert.equal(value[name+'_iso']??value[name+'Iso'],new Date(item).toISOString(),`${path}.${name}`)
  readableTimes(item,`${path}.${name}`)
 }
}

export async function agentDoorJourney(){
 await cutoverStatusJourney()
 const pair=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']),kid=randomUUID(),issuer='https://business.example.test',installationId=randomUUID(),origin='https://app.example',email='morgan@example.test',sub=randomUUID(),publicKeys={[kid]:await webcrypto.subtle.exportKey('jwk',pair.publicKey)},token=randomUUID()
 const app=await startApp({bindings:{APP_ORIGIN:origin,H2H_SETUP_TOKEN:token,H2H_SETUP_OWNER_EMAIL:email,RER_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(publicKeys),RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installationId,email,keys:publicKeys}),INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64')},outbound:request=>externalMailEdge(request)??slackEdge(request)})
 try{
  await checkAgentArtifacts(app.db,contactAgentArtifacts)
  await checkAgentArtifacts(app.db,memberAgentArtifacts)
  const owner=await app.ok('/api/identity/bootstrap',{body:{setupToken:token,email,password:'Disposable-native-owner-892!zz',allowedOrigin:'https://store.example.test',ownerName:'Morgan Support'}})
  const native=(path,options={})=>app.ok(path,{token:owner.token,...options})
  const project=owner.projectId
  // A new installation paired to a Business starts with the assistant in draft. This owner has chosen automatic replies.
  await native(`/api/management/projects/${project}/ai`,{method:'PUT',body:{ai_reply_mode:'auto'}})
  const reviewerEmail='quality@example.test',reviewerSub=randomUUID()
  const reviewerResponse=await initializeReviewer({origin,email:reviewerEmail,owner:{cookie:'h2h_session='+owner.token},request:(url,init)=>app.request(new URL(url).pathname,{...init,raw:true})})
  const reviewerCookie=reviewerResponse.headers.getSetCookie().map(value=>value.split(';',1)[0]).join('; ')
  const reviewerSession=await app.ok('/api/identity/session',{headers:{Cookie:reviewerCookie}})
  const person=(path,body,cookie=reviewerCookie)=>app.call(path,{...(body===undefined?{}:{body}),headers:{Origin:origin,Cookie:cookie}})
  await protectedFeedback({origin,owner,allowedOrigin:'https://store.example.test',request:(url,init)=>app.request(new URL(url).pathname,{...init,raw:true})})
  const memberEmail='jordan@example.test',memberSub=randomUUID(),memberAgent=randomUUID()
  const invite=(await native(`/api/management/projects/${project}/agents`,{body:{email:memberEmail}})).data
  await app.ok('/api/identity/accept-token',{body:{token:new URL(invite.invitationUrl).searchParams.get('token'),name:'Jordan Support',password:'Disposable-native-jordan-693!zz'}})
  const member=await app.ok('/api/identity/login',{body:{email:memberEmail,password:'Disposable-native-jordan-693!zz'}})
  assert.equal((await app.first('SELECT project_id FROM h2h_business_project WHERE singleton=1')).project_id,project)
  let settingsRevision=0
  const settings=async(rev,team=null)=>{
   rev=Math.max(rev,settingsRevision+1)
   const iat=seconds(),settings=await signJws(pair.privateKey,kid,'rer-business-settings+jwt',{v:1,iss:issuer,aud:origin,sub:installationId,business:'support-company',email,owner_id:sub,jti:randomUUID(),iat,exp:iat+300,rev,values:{},logo:null,team})
   const response=await app.call('/api/rer/business-settings',{body:{settings}})
   if(response.status===200)settingsRevision=rev
   return response
  }
  const paired=await settings(1);assert.equal(paired.status,200,JSON.stringify(paired.data))
  const team=await settings(2,[{id:memberSub,email:memberEmail,name:'Jordan Support',role:'member',invite:1},{id:reviewerSub,email:reviewerEmail,name:'Riley Quality',role:'member',invite:1}]);assert.equal(team.status,200,JSON.stringify(team.data))
  assert.equal((await app.first('SELECT operator_id FROM bs_team WHERE business_id=?',memberSub)).operator_id,member.actor.id)
  const contact=(await native(`/api/management/projects/${project}/contacts`,{body:{name:'Avery Buyer',email:'avery@example.test'}})).data
  const conversation=await native('/api/conversations',{body:{projectId:project,contactId:contact.id}})
  const article=await native(`/api/knowledge/${project}/articles`,{body:{title:'Shipping answer',content:'Orders ship within two business days.',status:'draft'}})
  const context={origin,signer:{issuer,installationId,kid,privateKey:pair.privateKey},person:{email,sub},agentId:randomUUID(),business:'support-company',consent:randomUUID(),revision:0,seq:0,surface:JSON.parse(await readFile(new URL('../../../agent-surface.json',import.meta.url),'utf8'))}
  const rpc=async(method,params={},credential,headers={})=>{
   const response=await app.call('/mcp',{body:{jsonrpc:'2.0',id:randomUUID(),method,params:{...params,_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}},'io.modelcontextprotocol/clientInfo':{name:'support-native-journey',version:'1'}}}},headers:{'Mcp-Method':method,...(['tools/call','resources/read'].includes(method)?{'Mcp-Name':params.name??params.uri}:{}),Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2026-07-28',Authorization:'Bearer '+(credential??await accessToken(context)),...headers}})
   return response
  }
  const adopt=async(document=autonomousPolicy(),options={})=>{
   const envelope=await policyEnvelope(context,document,options),response=await app.call('/api/rer/agent-policy',{body:{policy:envelope.policy}})
   assert.equal(response.status,200,JSON.stringify(response.data));context.revision=envelope.payload.revision;context.seq=envelope.payload.seq
   assert.deepEqual(Object.keys(response.data).sort(),['adopted','door'])
   return response
  }
  const credential=await accessToken(context)
  const unbound=await rpc('tools/list',{},credential)
  assert.equal(unbound.status,401,JSON.stringify(unbound.data))
  assert.match(unbound.headers.get('www-authenticate')??'',/resource_metadata=/)
  const chunk=importPhaseFixture({email,now:Date.now()})
  const unboundUpload=await rpc('tools/call',{name:'happytohelp.import.upload',arguments:{
   vendor:'zendesk',name:'export.json',...chunk,totalChunks:1,index:0,chunkSha256:chunk.bundleSha256,idempotency_key:randomUUID()
  }},credential)
  assert.equal(unboundUpload.status,401,JSON.stringify(unboundUpload.data))
  assert.equal(unboundUpload.headers.get('www-authenticate'),unbound.headers.get('www-authenticate'))
  assert.equal((await app.first('SELECT count(*) n FROM ik_door_chunks')).n,0)
  await adopt(null,{revision:null})
  const catalogue=await rpc('tools/list',{},credential)
  assert.equal(catalogue.status,200,JSON.stringify(catalogue.data))
  const tools=catalogue.data.result.tools
  assert.equal(new Set(tools.map(tool=>tool.name)).size,tools.length)
  assert.equal(tools.length,0,'policy-unset tools remain unavailable')
  const call=async(name,args,credential)=>{const response=await rpc('tools/call',{name,arguments:args},credential);assert.ok(response.data.result,JSON.stringify(response.data));const result=response.data.result;readableTimes(result.structuredContent,name);return {outcome:result.resultType==='input_required'?'pending':result.isError?'refused':'done',code:result._meta?.['com.runeditrun/error']?.code,result:result.structuredContent}}
  const unset=await call('happytohelp.conversations.note',{id:conversation.id,content:'Policy unset must not create this note',idempotency_key:randomUUID()})
  assert.equal(unset.code,'policy_unset')
  const unsetAudit=JSON.parse((await app.first('SELECT row FROM agent_door_audit ORDER BY sequence DESC LIMIT 1')).row)
  assert.deepEqual(unsetAudit.resource,{kind:'conversation',id:conversation.id})
  assert.deepEqual(unsetAudit.classes,[{class:'standard',facts:{measure:1}}])
  assert.deepEqual(unsetAudit.rules,[{class:'standard',rule:null,do:'unset'}])
  assert.equal((await app.first('SELECT count(*) n FROM conversation_notes WHERE conversation_id=?',conversation.id)).n,0)
  assert.equal((await call('happytohelp.conversations.draft',{id:conversation.id,content:'Unset policy must not save a draft',draft_id:null,revision:conversation.revision,last_message_id:conversation.last_message_id,idempotency_key:randomUUID()})).code,'policy_unset')
  assert.equal((await app.first('SELECT count(*) n FROM macro_drafts')).n,0)
  await adopt()
  // Later rules here ask before customer messages. What the owner of this new workspace turned on himself stays on.
  for(const id of ['request_received','ticket_solved'])await native(`/api/management/projects/${project}/automatic-messages`,{method:'PUT',body:{id,on:true}})
  const applied=(await app.first('SELECT envelope FROM agent_door_state WHERE id=1')).envelope
  for(const overrides of [{aud:'https://another-installation.example.test'},{exp:seconds()-1}]){
   const invalid=await policyEnvelope(context,autonomousPolicy(),overrides)
   const refused=await app.call('/api/rer/agent-policy',{body:{policy:invalid.policy}})
   assert.equal(refused.status,400);assert.equal(refused.data.code,'policy_invalid')
   assert.equal((await app.first('SELECT envelope FROM agent_door_state WHERE id=1')).envelope,applied,'invalid adoption preserves the applied policy exactly')
  }
  const declared=(await rpc('tools/list')).data.result.tools
  assert.deepEqual(declared.map(t=>t.name).sort(),context.surface.tools.map(t=>t.name).sort())
  for(const tool of declared){const entry=context.surface.tools.find(item=>item.name===tool.name);assert.deepEqual(tool._meta['com.runeditrun/classes'],entry.classes);assert.deepEqual(tool._meta['com.runeditrun/clauses'],entry.clauses);assert.equal(tool._meta['com.runeditrun/scope'],entry.scope)}
  const result=await call('happytohelp.conversations.read',{id:conversation.id})
  assert.equal(result.outcome,'done',JSON.stringify(result))
  assert.equal(result.result.ticket.id,conversation.id)
  const idempotency_key=randomUUID(),note=await call('happytohelp.conversations.note',{id:conversation.id,content:'Private support investigation: verify before replying.',idempotency_key})
  assert.equal(note.outcome,'done',JSON.stringify(note))
  assert.equal((await call('happytohelp.conversations.note',{id:conversation.id,content:'Private support investigation: verify before replying.',idempotency_key})).result.note.id,note.result.note.id)
  assert.equal((await app.first('SELECT count(*) n FROM conversation_notes WHERE conversation_id=?',conversation.id)).n,1)
  const operation=await app.first('SELECT * FROM h2h_agent_operations WHERE id=?',note.result.operation)
  assert.equal(operation.agent_id,context.agentId);assert.equal(operation.sponsor_id,owner.userId)
  assert.equal((await call('happytohelp.conversations.note',{id:conversation.id,content:'Changed intent',idempotency_key})).code,'idempotency_conflict')
  const replayArgs={id:conversation.id,content:'Private support investigation: verify before replying.',idempotency_key}
  for(const [disposition,expected] of [['blocked','policy_blocked'],['approval','approval_required']]){
   await adopt({...autonomousPolicy(),rules:[{id:'all',class:'*',do:disposition,...(disposition==='approval'?{approver:['sponsor'],wait:'PT1H'}:{})}]})
   const replay=await call('happytohelp.conversations.note',replayArgs)
   assert.equal(replay.code,expected);assert.equal(replay.result,undefined,'A refused replay never exposes saved content')
  }
  await adopt()
  const missingScope=await rpc('tools/call',{name:'happytohelp.conversations.note',arguments:replayArgs},await accessToken(context,{scope:'events:read'}))
  assert.equal(missingScope.status,403);assert.equal(missingScope.data.error.data.code,'insufficient_scope')
  assert.equal((await app.first('SELECT count(*) n FROM conversation_notes WHERE conversation_id=?',conversation.id)).n,1)
  const ticket=(await call('happytohelp.conversations.read',{id:conversation.id})).result.ticket
  const change={id:conversation.id,version:ticket.ticket_version,subject:'Shipping investigation',expected_revision:ticket.ticket_version,idempotency_key:randomUUID()}
  const updated=await call('happytohelp.conversations.update',change)
  assert.equal(updated.outcome,'done',JSON.stringify(updated))
  assert.equal(updated.result.ticket.updated_at_iso,new Date(updated.result.ticket.updated_at).toISOString())
  assert.deepEqual(await call('happytohelp.conversations.update',change),updated,'a repeat reads the first answer, times included')
  assert.equal((await call('happytohelp.conversations.update',{id:conversation.id,version:ticket.ticket_version,subject:'Stale edit',expected_revision:ticket.ticket_version,idempotency_key:randomUUID()})).code,'revision_conflict')
  assert.equal((await call('happytohelp.conversations.update',{id:conversation.id,version:ticket.ticket_version,subject:'Stale native version without a door revision hint',idempotency_key:randomUUID()})).code,'revision_conflict')
  assert.equal((await native(`/api/dashboard/projects/${project}/conversations/${conversation.id}/ticket`)).data.subject,'Shipping investigation')
  const assigned=await call('happytohelp.conversations.assign',{id:conversation.id,version:updated.result.ticket.ticket_version,user_id:owner.userId,idempotency_key:randomUUID()})
  assert.equal(assigned.outcome,'done',JSON.stringify(assigned))
  assert.equal((await native(`/api/dashboard/projects/${project}/conversations/${conversation.id}/ticket`)).data.assigned_to,owner.userId)
  // An agent records what a ticket is about.
  const tag=(version,change)=>call('happytohelp.conversations.update',{id:conversation.id,version,...change,idempotency_key:randomUUID()})
  const labelled=await tag(assigned.result.ticket.ticket_version,{add_tags:['Late parcel','Delivery']})
  assert.deepEqual(labelled.result.ticket.tags.map(({name})=>name),['Delivery','Late parcel'],JSON.stringify(labelled))
  assert.equal((await tag(ticket.ticket_version,{add_tags:['Never kept']})).code,'revision_conflict')
  assert.equal((await tag(labelled.result.ticket.ticket_version,{remove_tags:['Never kept']})).code,'invalid_arguments')
  const relabelled=await tag(labelled.result.ticket.ticket_version,{add_tags:['delivery'],remove_tags:['LATE PARCEL']})
  assert.deepEqual(relabelled.result.ticket.tags.map(({name})=>name),['Delivery'])
  assert.deepEqual((await native(`/api/dashboard/projects/${project}/tags`)).data.map(({name})=>name),['Delivery','Late parcel'])
  const pairing=(await native(`/api/projects/${project}/local-agents/pairings`,{body:{}})).data
  const device=(await native('/api/local-agents/pair',{body:{code:pairing.code,provider:'codex',name:'Unconnected investigation device',capabilities:[]}})).data
  const job=(await native(`/api/projects/${project}/conversations/${conversation.id}/delegations`,{body:{request_id:randomUUID(),device_id:device.device.id,mode:'investigate',instructions:'Investigate only; no repair or customer reply authority.'}})).data
  const day=at=>new Date(at).toISOString().slice(0,10)
  for(const [name,args] of [
   ['conversations.list',{}],['context.read',{id:conversation.id}],['articles.list',{}],['jobs.read',{id:job.id}],['operations.read',{id:note.result.operation}],
   ['reports.read',{start:day(Date.now()-86400000),end:day(Date.now()+86400000)}],['people.read',{}],['workflows.read',{}],['ai.read',{}],['integrations.read',{}],['events.list',{}],
  ]){const read=await call('happytohelp.'+name,args);assert.equal(read.outcome,'done',name+': '+JSON.stringify(read))}
  await agentDoorTicketScope({app,native,call,rpc,context,owner,member,memberSub,memberEmail})
  await agentDoorArticleSearch({app,native,call,rpc,context,owner,member,memberSub,memberEmail})
  await supportToolsJourney({app,native,call,rpc,adopt,context,owner,settings,existingMemberSub:memberSub,existingMemberEmail:memberEmail,person,reviewerSub,reviewerEmail})
  await externalActionsJourney({app,native,call,rpc,adopt,context,owner,person,reviewerSub,reviewerId:reviewerSession.id})
  const observedJob=(await call('happytohelp.jobs.read',{id:job.id})).result.job
  assert.equal(observedJob.status,'queued');assert.match(observedJob.observation,/unconfirmed/)
  const report=await rpc('tools/call',{name:'happytohelp.reports.read',arguments:{start:day(Date.now()-86400000),end:day(Date.now()+86400000)}})
  assert.ok(report.data.result._meta['com.runeditrun/decision'].classes.some(item=>item.class==='sensitive'),'native protected customer feedback adds sensitive to the report read')
  await adopt({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'autonomous'},{id:'protected',class:'sensitive',do:'blocked'}]})
  const protectedReport=await call('happytohelp.reports.read',{start:day(Date.now()-86400000),end:day(Date.now()+86400000)})
  assert.equal(protectedReport.code,'policy_blocked');assert.ok(!JSON.stringify(protectedReport).includes('321-54-6789'))
  assert.equal((await call('happytohelp.reports.read',{start:'2000-01-01',end:'2000-01-02'})).outcome,'done','a native report without protected comments stays standard')
  await adopt()
  assert.equal((await call('happytohelp.articles.read',{id:article.id})).outcome,'done')
  for(const path of [`conversations/${conversation.id}`,`conversations/${conversation.id}/context`,`articles/${article.id}`,`jobs/${job.id}`,`operations/${note.result.operation}`])assert.equal((await rpc('resources/read',{uri:`happytohelp://projects/${project}/${path}`})).data.error,undefined,path)
  const absent=await rpc('resources/read',{uri:`happytohelp://projects/${project}/conversations/missing`}),foreign=await rpc('resources/read',{uri:`happytohelp://projects/foreign/conversations/${conversation.id}`})
  assert.deepEqual(absent.data.error,foreign.data.error)
  assert.equal(absent.data.error.data.code,'resource_unavailable')
  await adopt({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'blocked'}]})
  const blockedResource=await rpc('resources/read',{uri:`happytohelp://projects/${project}/conversations/${conversation.id}`})
  assert.equal(blockedResource.data.error.data.code,'policy_blocked');assert.equal(blockedResource.data.result,undefined)
  await adopt({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'approval',approver:['person:'+reviewerSub],wait:'PT1H'}]})
  const heldArgs={id:conversation.id,content:'Exact support note independently approved by Riley.',idempotency_key:randomUUID()}
  const held=await rpc('tools/call',{name:'happytohelp.conversations.note',arguments:heldArgs})
  const approval=held.data.result._meta['com.runeditrun/approval']
  assert.ok(approval.id)
  const view=(await person('/agents/api/approvals/'+approval.id)).data.approval
  assert.deepEqual(view.summary.nativeTarget,{kind:'conversation',id:conversation.id})
  assert.equal((await person('/agents/api/approvals/'+approval.id+'/approve',{revision:view.revision,summary_sha256:'stale'})).status,409)
  const approved=await person('/agents/api/approvals/'+approval.id+'/approve',{revision:view.revision,summary_sha256:view.summary_sha256,yes:view.yes})
  assert.equal(approved.data.approval.state,'executed',JSON.stringify(approved.data))
  const approvedOperation=await app.first("SELECT o.* FROM h2h_agent_operations o JOIN conversation_notes n ON n.id=json_extract(o.result_json,'$.note_id') WHERE n.conversation_id=? AND n.content=?",conversation.id,heldArgs.content)
  assert.equal(approvedOperation.sponsor_id,owner.userId);assert.equal(approvedOperation.agent_id,context.agentId)
  assert.ok(JSON.parse(approvedOperation.approvers_json).some(person=>person.id===reviewerSession.id))
  assert.equal((await person('/agents/api/approvals/'+approval.id+'/approve',{revision:view.revision,summary_sha256:view.summary_sha256,yes:view.yes})).data.approval.state,'executed')
  assert.equal((await app.first('SELECT count(*) n FROM conversation_notes WHERE conversation_id=? AND content=?',conversation.id,heldArgs.content)).n,1)
  await adopt({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'review'}],reviewers:['person:'+reviewerSub]})
  const reviewed=await rpc('tools/call',{name:'happytohelp.conversations.note',arguments:{id:conversation.id,content:'Riley reviews this native note.',idempotency_key:randomUUID()}})
  const review=reviewed.data.result._meta['com.runeditrun/review']
  const marked=await person('/agents/api/reviews/'+review.id+'/reviewed',{})
  assert.equal(marked.data.review.state,'reviewed');assert.equal(marked.data.review.marked_by,reviewerSession.id)
  await adopt()
  const invalid=await rpc('tools/list',{},await accessToken(context,{sub:randomUUID(),email}));assert.equal(invalid.status,401)
  const wrongAudience=await rpc('tools/list',{},await accessToken(context,{aud:'https://foreign.example/mcp'}));assert.equal(wrongAudience.status,401)
  // A real selected-article application credential keeps its original scope
  // through MCP. It never acquires a browser session or ticket-write authority.
  const form=(path,body,cookie)=>app.request(path,{raw:true,body:new URLSearchParams(body).toString(),headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded',...(cookie?{Cookie:'h2h_session='+cookie}:{})}})
  const registration={account_id:project,id:'support-reference',origin:'https://reference.example.test',redirect_uri:'https://reference.example.test/callback'}
  assert.equal((await form('/delegation/settings/clients',registration,owner.token)).status,303)
  const verifier='native-selected-reference-'.repeat(3),challenge=Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))).toString('base64url')
  const query=new URLSearchParams({client_id:registration.id,redirect_uri:registration.redirect_uri,response_type:'code',state:'support-reference',code_challenge:challenge,code_challenge_method:'S256',account_id:project,scope:'knowledge.article.read',targets:JSON.stringify([`projects/${project}/articles/${article.id}`])})
  const consent=(await app.ok('/delegation/authorize/request?'+query,{headers:{Cookie:'h2h_session='+owner.token}})).data
  const allowed=await form('/delegation/authorize',{decision:'approve',request:JSON.stringify(consent.request),issued:String(consent.issued),csrf:consent.csrf},owner.token)
  assert.equal(allowed.status,303)
  const exchange=await form('/api/delegation/v1/token',{grant_type:'authorization_code',client_id:registration.id,redirect_uri:registration.redirect_uri,code:new URL(allowed.headers.get('location')).searchParams.get('code'),code_verifier:verifier})
  assert.equal(exchange.status,200)
  const localToken=(await exchange.json()).access_token
  assert.deepEqual((await rpc('resources/templates/list',{},localToken)).data.result.resourceTemplates.map(resource=>resource.uriTemplate),['happytohelp://projects/{project}/articles/{id}'])
  assert.equal((await call('happytohelp.articles.read',{id:article.id},localToken)).outcome,'done')
  assert.equal((await call('happytohelp.articles.read',{id:randomUUID()},localToken)).outcome,'refused')
  // Scope admission is an HTTP authorization challenge, before tool execution.
  const scopedWrite=await rpc('tools/call',{name:'happytohelp.conversations.note',arguments:{id:conversation.id,content:'A selected article credential cannot write tickets',idempotency_key:randomUUID()}},localToken)
  assert.equal(scopedWrite.status,403)
  assert.equal(scopedWrite.data.error.data.code,'insufficient_scope')
  assert.equal((await app.call('/api/delegation/v1/revoke',{token:localToken,body:{}})).status,200)
  assert.equal((await rpc('tools/list',{},localToken)).status,401)
  // Native email reassignment does not transfer the signed Business binding,
  // and a token minted for the old address no longer admits its sponsor.
  // (A profile change waits for the new inbox to confirm it; the confirmed address change itself is the setup here.)
  await app.db.prepare('UPDATE users SET email=? WHERE id=?').bind('jordan.new@example.test',member.actor.id).run()
  const replacementInvite=(await native(`/api/management/projects/${project}/agents`,{body:{email:memberEmail}})).data
  await app.ok('/api/identity/accept-token',{body:{token:new URL(replacementInvite.invitationUrl).searchParams.get('token'),name:'Casey Support',password:'Disposable-native-casey-781!zz'}})
  const replacement=await app.ok('/api/identity/login',{body:{email:memberEmail,password:'Disposable-native-casey-781!zz'}})
  const notesBeforeStale=(await app.first('SELECT count(*) n FROM conversation_notes WHERE conversation_id=?',conversation.id)).n
  const staleToken=await accessToken(context,{sub:memberSub,email:memberEmail,act:{sub:randomUUID(),name:'Jordan helper',specialist:'support agent'}})
  const stale=await rpc('tools/call',{name:'happytohelp.conversations.note',arguments:{id:conversation.id,content:'An old-address token acts for neither Jordan nor Casey.',idempotency_key:randomUUID()}},staleToken)
  assert.equal(stale.status,401,JSON.stringify(stale.data))
  assert.equal((await app.first('SELECT count(*) n FROM conversation_notes WHERE conversation_id=?',conversation.id)).n,notesBeforeStale)
  const memberToken=await accessToken(context,{sub:memberSub,email:'jordan.new@example.test',act:{sub:memberAgent,name:'Jordan helper',specialist:'support agent'}})
  const memberNote=await call('happytohelp.conversations.note',{id:conversation.id,content:'A durable Business id still acts for Jordan after the email changes.',idempotency_key:randomUUID()},memberToken)
  assert.equal(memberNote.outcome,'done',JSON.stringify(memberNote))
  const memberOperation=await app.first('SELECT sponsor_id FROM h2h_agent_operations WHERE id=?',memberNote.result.operation)
  assert.equal(memberOperation.sponsor_id,member.actor.id);assert.notEqual(memberOperation.sponsor_id,replacement.actor.id)
  const removed=await settings(3,[]);assert.equal(removed.status,200)
  assert.equal((await rpc('tools/list',{},memberToken)).status,401,'native membership removal ends sponsorship immediately')
  await dayBearerJourney({app,context,rpc,call,conversation})
  const before=(await app.first('SELECT count(*) n FROM conversation_notes WHERE conversation_id=?',conversation.id)).n
  await adopt(autonomousPolicy(),{paused:true})
  const pausedReplay=await call('happytohelp.conversations.note',replayArgs)
  assert.equal(pausedReplay.code,'agents_paused');assert.equal(pausedReplay.result,undefined)
  const replayAudit=JSON.parse((await app.first('SELECT row FROM agent_door_audit ORDER BY sequence DESC LIMIT 1')).row)
  assert.deepEqual(replayAudit.resource,{kind:'conversation',id:conversation.id});assert.equal(replayAudit.outcome,'refused');assert.equal(replayAudit.revision,context.revision)
  assert.equal((await call('happytohelp.conversations.note',{id:conversation.id,content:'Must be paused',idempotency_key:randomUUID()})).code,'agents_paused')
  assert.equal((await app.first('SELECT count(*) n FROM conversation_notes WHERE conversation_id=?',conversation.id)).n,before)
  await native(`/api/dashboard/projects/${project}/conversations/${conversation.id}/notes`,{body:{content:'Person can still work while agents are paused'}})
  assert.equal((await app.first('SELECT count(*) n FROM conversation_notes WHERE conversation_id=?',conversation.id)).n,before+1)
  await adopt(autonomousPolicy(),{revoked:{agents:[],consents:[context.consent]}})
  assert.equal((await rpc('tools/call',{name:'happytohelp.conversations.note',arguments:{id:conversation.id,content:'Revoked consent cannot act',idempotency_key:randomUUID()}})).status,401)
  assert.equal((await app.first('SELECT count(*) n FROM conversation_notes WHERE conversation_id=?',conversation.id)).n,before+1)
  const audit=(await app.sql('SELECT row FROM agent_door_audit')).map(row=>JSON.parse(row.row))
  assert.ok(audit.some(row=>row.outcome==='done'));assert.ok(audit.some(row=>row.outcome==='refused'))
  const heldAudit=audit.find(row=>row.approval?.id===approval.id&&row.outcome==='pending')
  const executedAudit=audit.find(row=>row.decision_id===heldAudit.id)
  assert.deepEqual(executedAudit.resource,{kind:'conversation',id:conversation.id});assert.equal(executedAudit.outcome,'done')
  assert.ok(executedAudit.approval.by.includes(reviewerSession.id))
  // Each customer send was counted by its words where it was approved; nothing but mail reaches a mutating provider edge.
  const mutating=app.requests.filter(request=>!['GET','HEAD'].includes(request.method)).map(request=>request.url)
  assert.ok(mutating.length&&mutating.every(url=>url==='https://api.resend.com/emails'),'only mail reaches a mutating provider edge: '+JSON.stringify(mutating))
  await externalSafetyJourney({app,native,owner,context,rpc,call,adopt})
  await doorCustody({app,owner,project,native,person,context,call,rpc,adopt,settings,conversation})
  // The seed's real pre-authentication router exposes only signed, bounded pulls.
  const claims={v:1,iss:issuer,aud:origin,sub:installationId,business:context.business,after:0,limit:200,iat:seconds(),exp:seconds()+60,jti:randomUUID()}
  const signed=await signJws(pair.privateKey,kid,'rer-agent-decisions+jwt',claims)
  const pull=value=>app.call('/api/rer/agent-decisions',{body:{pull:value}})
  const page=await pull(signed)
  assert.equal(page.status,200,JSON.stringify(page.data));assert.ok(page.data.decisions.length>0)
  assert.deepEqual((await pull(signed)).data,page.data,'a repeated pull has identical public content')
  assert.equal((await pull('unauthorized')).status,401)
  const relayForeign=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
  assert.equal((await pull(await signJws(relayForeign.privateKey,kid,'rer-agent-decisions+jwt',claims))).status,401)
  assert.equal((await pull(await signJws(pair.privateKey,kid,'rer-agent-decisions+jwt',{...claims,business:'foreign-business'}))).status,404)
  assert.equal((await app.call('/api/rer/agent-decisions',{method:'GET'})).status,405)
  // Stop admission without losing the durable subject mapping: signed Pause
  // policy can still be adopted; native owner access stays independent.
  await app.db.prepare('UPDATE bs_settings SET stopped=1 WHERE singleton=1').run()
  assert.equal((await rpc('tools/list')).status,401)
  assert.equal((await pull(signed)).status,404)
  await adopt({...autonomousPolicy(),rules:[{id:'held-owner',class:'*',do:'approval',approver:['person:'+sub],wait:'PT1H'}]},{paused:true})
  assert.equal((await person('/agents/api/state',undefined,'h2h_session='+owner.token)).status,200)
  await app.configure({RER_OWNER_CLAIM_ISSUER:undefined,RER_OWNER_CLAIM_INSTALLATION_ID:undefined,RER_OWNER_CLAIM_APP_ORIGIN:undefined,RER_OWNER_CLAIM_PUBLIC_KEYS:undefined,RER_BUSINESS_TRUST:undefined})
  assert.equal((await rpc('tools/list')).status,401)
  assert.equal((await pull(signed)).status,404)
  const metadata=await app.call('/.well-known/oauth-protected-resource')
  assert.equal(metadata.status,200);assert.deepEqual(metadata.data.authorization_servers,[])
  assert.equal((await app.call('/api/identity/session',{token:owner.token})).status,200)
  console.log('PROBE 0.2.96: complete contact/member maps; signed relay 200, replay equality, missing/foreign signature 401, foreign Business 404, GET 405; stopped Business and unclaimed tokens refused; signed stopped policy and native owner retained')

 }finally{await app.close()}
}

import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {webcrypto,randomUUID,randomBytes} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {accessToken,autonomousPolicy,policyEnvelope,signJws,seconds} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {businessMailReplyRecovery} from './business-mail-reply-recovery.mjs'
import {businessMailboxEdge} from './business-mailbox-edge.mjs'

const reply='happytohelp.conversations.reply'
const read='happytohelp.conversations.read'
const approvalPolicy={...autonomousPolicy(),rules:[{id:'all',class:'*',do:'autonomous'},{id:'external-review',class:'external',do:'approval',approver:['sponsor'],wait:'PT1H'}]}

// A Business's HappyToHelp moves from Run Edit Run's owner-only relay to its conversation mailbox (mail.mailbox).
// Its Business agent's reply to a customer is missed on the relay, refused while the mailbox's return route is
// inactive, held while the owner's approval is missing, and sent once through the mailbox after approval.
// Only the platform's network edge is faked.
export async function businessMailboxJourney(){
 const pair=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
 const kid=randomUUID(),issuer='https://business.example.test',installationId=randomUUID(),origin='https://app.example',email='owner-mailbox@example.test',token=randomUUID(),sub=randomUUID()
 const publicKeys={[kid]:await webcrypto.subtle.exportKey('jwk',pair.publicKey)},customer='customer-mailbox@example.test'
 const edge=businessMailboxEdge({owner:email})
 const seedTokens={INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64'),INBOUND_EMAIL_TOKEN:'synthetic-seed-inbound-token'}
 const app=await startApp({captureQueue:true,outbound:(...args)=>edge.outbound(...args),bindings:{APP_ORIGIN:origin,H2H_SETUP_TOKEN:token,H2H_SETUP_OWNER_EMAIL:email,OWNER_EMAIL:email,
  RER_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(publicKeys),
  RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installationId,email,keys:publicKeys}),...seedTokens,...edge.sender}})
 try{
  const owner=await app.ok('/api/identity/bootstrap',{body:{setupToken:token,email,password:'Disposable-native-owner-563!zz',allowedOrigin:'https://kettle.example.test',ownerName:'Morgan Owner'}})
  const project=owner.projectId,native=(path,options={})=>app.ok(path,{token:owner.token,...options})
  const iat=seconds(),settings=await signJws(pair.privateKey,kid,'rer-business-settings+jwt',{v:1,iss:issuer,aud:origin,sub:installationId,business:'kettle-business',email,owner_id:sub,jti:randomUUID(),iat,exp:iat+300,rev:1,values:{},logo:null,team:null})
  assert.equal((await app.call('/api/rer/business-settings',{body:{settings}})).status,200)
  const context={origin,signer:{issuer,installationId,kid,privateKey:pair.privateKey},person:{email,sub},agentId:randomUUID(),business:'kettle-business',consent:randomUUID(),revision:0,seq:0,surface:JSON.parse(await readFile(new URL('../../../agent-surface.json',import.meta.url),'utf8'))}
  const rpc=async(name,args)=>{const response=await app.call('/mcp',{body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}},'io.modelcontextprotocol/clientInfo':{name:'business-mailbox-journey',version:'1'}}}},
   headers:{'Mcp-Method':'tools/call','Mcp-Name':name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2026-07-28',Authorization:'Bearer '+await accessToken(context)}});assert.ok(response.data.result,JSON.stringify(response.data));return response.data.result}
  const adopt=async document=>{const envelope=await policyEnvelope(context,document),response=await app.call('/api/rer/agent-policy',{body:{policy:envelope.policy}});assert.equal(response.status,200,JSON.stringify(response.data));context.revision=envelope.payload.revision;context.seq=envelope.payload.seq}
  const contact=(await native(`/api/management/projects/${project}/contacts`,{body:{name:'Kettle customer',email:customer}})).data
  const conversation=await native('/api/conversations',{body:{projectId:project,contactId:contact.id}})
  const answer=async content=>{
   const ticket=await native(`/api/conversations/${conversation.id}`)
   const result=await rpc(reply,{id:conversation.id,content,revision:ticket.revision,last_message_id:ticket.last_message_id,money:'none',idempotency_key:randomUUID()})
   await app.drainJobs();await app.scheduled();await app.drainJobs()
   return result
  }
  const last=async()=>(await native(`/api/dashboard/projects/${project}/conversations/${conversation.id}`)).data.last_message
  const managed=async()=>(await native(`/api/management/projects/${project}/email-settings`)).managed
  await adopt(autonomousPolicy())

  // The first reply waits for the owner's yes even though his policy lets replies run; his yes sends it and stands for replies.
  // Owner-only relay: the reply is committed but cannot reach the customer, and nothing is sent for it.
  const firstHeld=await answer('Your kettle ships on Monday.')
  assert.equal(firstHeld.resultType,'input_required',JSON.stringify(firstHeld))
  const ownerPage={Origin:origin,Cookie:'h2h_session='+owner.token},firstAsk='/agents/api/approvals/'+firstHeld._meta['com.runeditrun/approval'].id
  const view=(await app.call(firstAsk,{headers:ownerPage})).data.approval
  const yes=await app.call(firstAsk+'/approve',{body:{revision:view.revision,summary_sha256:view.summary_sha256,yes:view.yes},headers:ownerPage})
  assert.equal(yes.data.approval?.state,'executed',JSON.stringify(yes.data))
  await app.drainJobs();await app.scheduled();await app.drainJobs()
  assert.equal((await last()).email_status.state,'not_configured','the original reply is missed on the owner-only relay')
  assert.equal(edge.relayed.length+edge.sends.length,0)

  // The deploy installs the mailbox answer; the seed keeps its own inbound token and encryption key. The platform's
  // control is unreachable while the deploy settles: the bind keeps retrying past the eight attempts after which a
  // release before 0.4.79 gave up, and a bind such a release left failed is taken up again by the cron.
  edge.controlDown=true
  await app.configure({...edge.assigned.settings,...edge.assigned.secret,...seedTokens})
  const outbox=()=>app.first('SELECT state,error FROM rer_mailbox_outbox')
  for(const attempts of [0,8]){
   await app.sql('UPDATE rer_mailbox_outbox SET attempts=?,next_at=0',attempts);await app.scheduled();await app.drainJobs()
   const row=await outbox();assert.equal(row.state,'pending',`attempt ${attempts+1} still retries`);assert.match(row.error,/unavailable \(503\)/)
  }
  await app.sql("UPDATE rer_mailbox_outbox SET state='failed',error='Managed mailbox could not be activated. Retry the connection.'")
  edge.controlDown=false
  await app.sql('UPDATE rer_mailbox_outbox SET next_at=0');await app.scheduled();await app.drainJobs()
  assert.deepEqual(edge.controls.filter(row=>row.method==='POST').map(row=>row.payload),[{action:'bind',mailboxId:edge.mailbox.mailboxId,workspaceId:project}],'the existing workspace binds the assigned mailbox once')
  const bound=await managed()
  assert.equal(bound.address,edge.mailbox.address);assert.equal(bound.state,'active');assert.equal(bound.routeActive,false)

  // Bound but unqualified: the seed refuses customer mail before the edge, which would refuse it too.
  await answer('Here is your tracking number.')
  const inactive=await last()
  assert.equal(inactive.email_status.state,'failed')
  assert.match((await app.first('SELECT error FROM email_deliveries WHERE id=?',`message:${inactive.id}:notification`)).error,/active reply routing/)
  const toCustomer=()=>edge.sends.filter(row=>row.to.includes(customer))
  assert.equal(toCustomer().length,0,'no customer mail while routeActive is false')
  // Other mail reaches the platform, which refuses every send from an unqualified mailbox: the owner signs in another way.
  assert.equal((await app.call('/api/identity/magic-link',{body:{email}})).status,202)
  const signin=await app.until(async()=>{const row=await app.first("SELECT state,error FROM email_deliveries WHERE id LIKE 'magic-signin:%'");return row?.state!=='sending'&&row},{message:'sign-in mail outcome'})
  assert.equal(signin.state,'failed');assert.deepEqual(edge.sends.map(row=>row.to),[[email]])

  // The return route is qualified; the owner's Retry rebinds and observes it.
  edge.routeActive=true
  await native(`/api/management/projects/${project}/email-settings/managed/retry`,{body:{}})
  assert.equal((await managed()).routeActive,true)

  // Without the owner's approval the reply is held and nothing is sent.
  await adopt(approvalPolicy)
  const held=await answer('Your replacement kettle is on its way.')
  assert.equal(held.resultType,'input_required',JSON.stringify(held))
  assert.equal(toCustomer().length,0,'a reply awaiting approval sends nothing')
  const headers={Origin:app.origin,Cookie:'h2h_session='+owner.token}
  const approvalPath='/agents/api/approvals/'+held._meta['com.runeditrun/approval'].id
  const {approval}=await app.ok(approvalPath,{headers})

  // Approved: exactly one reply leaves through the mailbox, and its receipt is recorded.
  const approved=await app.ok(approvalPath+'/approve',{headers,body:{revision:approval.revision,summary_sha256:approval.summary_sha256,yes:approval.yes}})
  assert.equal(approved.approval.state,'executed')
  await app.drainJobs();await app.scheduled();await app.drainJobs()
  assert.equal(toCustomer().length,1,'one approved reply reaches the mailbox')
  const [sent]=toCustomer(),[receipt]=edge.receipts
  assert.deepEqual(sent.to,[customer]);assert.equal(sent.mailboxId,edge.mailbox.mailboxId)
  assert.match(sent.replyTo,/^hth-0123456789abcdef01234567\+r\.[a-f0-9]{32}@mail\.example\.test$/)
  assert.match(sent.text,/Your replacement kettle is on its way\./)
  const message=await last()
  assert.equal(message.email_status.state,'sent')
  const delivery=await app.first('SELECT state,provider_id FROM email_deliveries WHERE id=?',`message:${message.id}:notification`)
  assert.deepEqual(delivery,{state:'sent',provider_id:receipt.messageId})
  assert.ok((await managed()).lastOutboundAcceptanceAt)
  await app.scheduled();await app.drainJobs()
  assert.equal(toCustomer().length,1,'neither the approved reply nor the earlier ones are sent again')

  // The same conversation can contain refused, uncertain and accepted sends. Each fresh MCP read
  // must report the outcome of the matching message, including older replies when the head changes.
  await adopt(autonomousPolicy())
  const expected=new Map([[inactive.id,'failed'],[message.id,'sent']])
  const readOutcomes=async()=>{
   const result=await rpc(read,{id:conversation.id})
   assert.ok(!result.isError&&result.resultType!=='input_required','the Business can read the conversation')
   const {ticket,messages}=result.structuredContent
   assert.equal(ticket.id,conversation.id)
   const statuses=new Map(messages.map(({id,email_status})=>[id,email_status]))
   for(const [id,state] of expected)assert.equal(statuses.get(id)?.state,state,`MCP read outcome for ${id}`)
   return statuses
  }
  for(const {status,state,content} of [
   {status:403,state:'failed',content:'We have your return request.'},
   {status:503,state:'uncertain',content:'Your return label is ready.'},
   {status:202,state:'sent',content:'We received your package.'},
  ]){
   edge.routeActive=status!==403
   edge.sendDown=status===503
   const before=toCustomer().length
   const result=await answer(content)
   assert.ok(!result.isError&&result.resultType!=='input_required',`reply commits after relay HTTP ${status}`)
   const {message:replyMessage}=result.structuredContent
   assert.equal(replyMessage.email_status?.state,state,`MCP reply outcome after relay HTTP ${status}`)
   const dashboard=await last()
   assert.equal(dashboard.id,replyMessage.id)
   assert.equal(dashboard.email_status.state,state)
   expected.set(replyMessage.id,state)
   const statuses=await readOutcomes()
   for(const mailStatus of [replyMessage.email_status,statuses.get(replyMessage.id)]){
    const detail=JSON.stringify(mailStatus)
    assert.ok(!detail.includes(content),'mail status omits the reply body')
    assert.doesNotMatch(detail,/@|"(?:headers|replyTo|inReplyTo|references)"/i,'mail status omits addresses and mail headers')
   }
   assert.equal(toCustomer().length,before+1,`one send after relay HTTP ${status}, scheduler and reads`)
  }
  const sends=toCustomer().length
  await app.scheduled();await app.drainJobs()
  await readOutcomes()
  assert.equal(toCustomer().length,sends,'the recovered relay receives no replay of the uncertain message')
  await businessMailReplyRecovery({app,edge,native,project,rpc})
  const retained=JSON.stringify(await app.sql('SELECT * FROM email_deliveries'))+JSON.stringify(await app.sql('SELECT * FROM audit_events'))
  for(const key of Object.values(edge.assigned.secret))assert.ok(!retained.includes(key),'no mailbox key is retained in deliveries or audit')
 }finally{await app.close()}
}

import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from '../agent-door/sponsor-binding-fixture.mjs'
import {errorCode,resultOf} from '../agent-door/effect-workflow-assertions.mjs'
import {managedInstallation} from '../email/rer-mail.mjs'
import {mime} from '../email/rer-edge.mjs'

const [read,hold,restore]=['read','hold','restore'].map(op=>'happytohelp.notices.'+op)
const scopes=[read,hold,restore]
const writeArgs=({revision,project_id})=>({project_id,revision,idempotency_key:randomUUID()})
const admin=project=>'/api/management/projects/'+project
const claims=(app,project)=>app.sql("SELECT event,state FROM notification_trigger_claims WHERE project_id=? AND event IN ('request_received','ticket_solved') ORDER BY created_at",project)
const eventRow=(report,event,channel,brand)=>report.events.find(e=>e.event===event).effective.find(row=>row.channel===channel&&row.brand_id===brand)
const received='request_received',solved='ticket_solved'

function desk(app,native,project){
 const path=admin(project)+'/automatic-notices',ticket=id=>'/api/dashboard/projects/'+project+'/conversations/'+id
 return {
  path,state:()=>native(path),change:(action,revision)=>native(path,{method:'PUT',body:{action,revision}}),
  solve:id=>native(ticket(id),{method:'PUT',body:{resolved:true}}),
  async reply(id){
   const {data}=await native(ticket(id)+'/ticket')
   const sent=await native('/api/conversations/'+id+'/messages',{body:{localId:randomUUID(),content:'Staff answer for the synthetic request.',
    expectedRevision:data.revision,expectedLastMessageId:data.last_message_id}})
   assert.equal(sent.accepted,true)
   await app.scheduled()
  },
 }
}

export async function door(f,grants=scopes){
 const {app}=f
 const token=await f.bearer(grants)
 const rpc=(method,params={},credential=token,headers={})=>{
  const version='2026-07-28'
  return app.call('/mcp',{token:credential,headers:{'Mcp-Method':method,...(params.name&&{'Mcp-Name':params.name}),
   'MCP-Protocol-Version':version,Accept:'application/json, text/event-stream',...headers},
   body:{jsonrpc:'2.0',id:randomUUID(),method,params:{...params,_meta:{'io.modelcontextprotocol/protocolVersion':version,
    'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})
 }
 const call=(name,args={},credential,headers)=>rpc('tools/call',{name,arguments:args},credential,headers)
 const done=async(...args)=>{
  const response=await call(...args)
  assert.equal(response.status,200,JSON.stringify(response.data))
  const value=resultOf(response).structuredContent
  assert.ok(value,JSON.stringify(response.data))
  return value
 }
 return {rpc,call,done,inspect:async()=>(await done(read)).notices}
}

export async function automaticJourney(){
 const attempts=[],unexpected=[]
 let lose=false,refuse=false,waitForAcceptance
 const f=await sponsorBindingFixture({withTicket:false,outbound:async request=>{
  if(request.url.startsWith('https://cloudflare-dns.com/dns-query?'))return Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})
  if(request.url!=='https://api.resend.com/emails'){unexpected.push(request.url);return new Response(null,{status:403})}
  attempts.push(await request.json())
  if(waitForAcceptance)await waitForAcceptance
  if(lose)return new Response(null,{status:503})
  if(refuse)return Response.json({message:'Synthetic refusal'},{status:refuse})
  return Response.json({id:randomUUID()})
 }})
 const {app,owner,native}=f,project=owner.projectId,base=admin(project),d=desk(app,native,project)
 try{
  await f.connect();await f.adopt()
  const {rpc,call,done,inspect}=await door(f)
  const tools=(await rpc('tools/list')).data.result.tools
  for(const name of scopes){
   const tool=tools.find(t=>t.name===name)
   assert.equal(tool?._meta['com.runeditrun/scope'],name)
   assert.equal(tool.annotations.readOnlyHint,name===read)
  }
  const existing=await f.bearer(['happytohelp.settings.update','happytohelp.settings.read'])
  const before=await inspect()
  assert.equal(before.project_id,project)
  for(const event of before.events){
   assert.equal(event.stored.length,0)
   assert.equal(event.effective.length,10)
   assert.ok(event.effective.every(r=>r.source==='implicit'&&r.effective))
  }
  for(const tool of scopes)assert.equal(errorCode(await call(tool,tool===read?{}:writeArgs(before),existing)),'insufficient_scope')
  assert.equal(errorCode(await call(hold,writeArgs(before),await f.bearer([read]))),'insufficient_scope')
  const other=await app.seedWorkspace('isolated')
  assert.equal(errorCode(await call(hold,{...writeArgs(before),project_id:other.projectId})),'not_found')
  await app.call(d.path,{token:other.tokens.owner,status:403})
  await app.call(admin(other.projectId)+'/automatic-notices',{token:other.tokens.operator,status:403})
  const inbox='intake@desk.example.test',sender='staff@desk.example.test'
  await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic',EMAIL_FROM:sender,INBOUND_EMAIL_TOKEN:'synthetic-inbound'})
  const settings={from_name:'Support',from_address:sender,inbound_address:inbox,is_enabled:true}
  await native(base+'/email-settings',{method:'PUT',body:settings})
  const emailRows=()=>app.sql('SELECT * FROM email_settings WHERE project_id=?',project)
  const mailbox=await emailRows()
  const inbound=async(label,headers)=>app.call('/api/integrations/email/inbound',{token:'synthetic-inbound',headers,
   body:{from:label+'@sender.example.test',to:inbox,messageId:'<'+label+'@sender.example.test>',subject:'Synthetic request',text:'Please review.'}})
  const receive=async label=>{
   const result=await inbound(label)
   assert.equal(result.status,201,JSON.stringify(result.data))
   await app.scheduled()
   return result.data.conversationId
  }
  const templates=base+'/notification-triggers'
  const rows=()=>app.sql('SELECT * FROM notification_triggers WHERE project_id=? ORDER BY event,channel,brand_id',project)
  const defaults=(await native(templates)).data
  const choice=(event,channel,brand_id,enabled)=>({...defaults.find(t=>t.event===event),channel,brand_id,enabled,body:'Private template marker'})
  const save=triggers=>native(templates,{method:'PUT',body:{triggers}})
  await save([choice(received,'*','*',false),choice(received,'*',project,false),choice(received,'email','*',true),
   choice(received,'widget',project,true),choice(solved,'email','*',false),choice(solved,'email',project,true)])
  const configured=await inspect(),original=await rows()
  assert.equal(eventRow(configured,received,'email',project).source_brand_id,'*')
  assert.equal(eventRow(configured,received,'email',project).effective,true)
  assert.equal(eventRow(configured,received,'api',project).effective,false)
  assert.equal(eventRow(configured,solved,'email',project).effective,true)
  assert.equal(eventRow(configured,solved,'email','*').effective,false)
  assert.doesNotMatch(JSON.stringify(configured),/Private template|@|subject|expected_reply_time/)
  const first=await receive('before')
  await d.solve(first)
  assert.equal(attempts.length,2)
  assert.equal((await claims(app,project)).length,2)
  const args=writeArgs(configured)
  const held=await done(hold,args)
  assert.equal(held.held,true)
  assert.equal((await inspect()).can_restore,true)
  assert.equal((await done(read,{},await f.bearer([read]))).notices.can_restore,false)
  assert.deepEqual(await done(hold,args),held)
  assert.equal(errorCode(await call(hold,writeArgs(held))),'revision_conflict')
  assert.deepEqual(await rows(),original)
  const different=await f.bearer(scopes,{act:{sub:randomUUID(),name:'Second manager',specialist:'support agent'}})
  assert.equal(errorCode(await call(restore,writeArgs(held),different)),'permission_denied')
  assert.equal(errorCode(await call(restore,writeArgs(held),await f.bearer([hold]))),'insufficient_scope')
  await save([choice(solved,'form',project,true),choice(received,'api',project,true),choice(received,'email',project,true),choice(received,'*',project,true)])
  const edited=await rows()
  assert.ok((await inspect()).events.every(event=>event.effective.every(row=>!row.effective)))
  await native(base+'/settings',{method:'PUT',body:{support_hours:'Weekdays',automatic_notices:{held:false}}})
  await app.configure({})
  assert.equal((await d.state()).held,true)
  const active=await receive('held')
  assert.equal((await inbound('held')).status,200)
  await d.solve(active)
  assert.equal((await inspect()).mail.inbound_address_set,true)
  assert.equal(attempts.length,2)
  assert.equal((await claims(app,project)).length,2)
  const another=await receive('reply')
  await d.reply(another)
  assert.equal(attempts.length,3)
  assert.match(attempts.at(-1).text,/Staff answer/)
  assert.deepEqual(await emailRows(),mailbox)
  const released=await done(restore,writeArgs(held))
  assert.equal(released.held,false)
  assert.deepEqual(await rows(),edited)
  assert.deepEqual(await emailRows(),mailbox)
  assert.equal(attempts.length,3)
  const restored=await inspect()
  assert.equal(eventRow(restored,received,'api',project).effective,true)
  assert.equal(eventRow(restored,received,'form','*').effective,false)
  assert.equal(eventRow(restored,received,'form',project).effective,true)
  assert.equal(eventRow(restored,received,'email',project).source_brand_id,project)
  const fresh=await receive('after')
  await d.solve(fresh)
  assert.equal(attempts.length,5)
  assert.equal((await claims(app,project)).length,4)
  assert.equal((await app.first('SELECT count(*) n FROM h2h_agent_operations WHERE project_id=? AND sponsor_id=? AND agent_id=?',project,owner.userId,f.context.agentId)).n,2)
  assert.equal((await app.first("SELECT count(*) n FROM audit_events WHERE project_id=? AND action IN ('notifications.hold','notifications.restore')",project)).n,2)

  // Lose the response immediately after the committed hold. A client retry
  // must read the native witness, even if the door never cached its response.
  const lost=writeArgs(released)
  const interrupted=await call(hold,lost,undefined,{'x-test-fault':'db-interrupt','x-test-statement':'INSERT INTO h2h_agent_operations'})
  assert.ok(interrupted.status>=500||errorCode(interrupted))
  const recovered=await done(hold,lost)
  assert.equal(recovered.revision,(await d.state()).revision)
  assert.equal(errorCode(await call(restore,writeArgs(held))),'revision_conflict')
  // A first message committed during the hold never reached the notice
  // dispatcher. Process that real outbox only after restore and restart.
  await inbound('delayed',{'x-test-fault':'db-interrupt','x-test-statement':'INSERT INTO conversation_outbox'})
  const pending=await app.first("SELECT message_id FROM conversation_outbox WHERE project_id=? AND delivered_at IS NULL ORDER BY id DESC LIMIT 1",project)
  assert.ok(pending)
  assert.ok((await inspect()).activity.pending_outbox_messages>=1)
  await done(restore,writeArgs(recovered))
  await app.configure({});await app.scheduled()
  assert.ok((await app.first('SELECT delivered_at FROM conversation_outbox WHERE message_id=?',pending.message_id)).delivered_at)
  assert.equal(attempts.length,5)

  // A formerly empty audience becomes eligible during the next hold.
  const empty=await f.intake('No email address yet.')
  await app.scheduled()
  const contact=(await native('/api/conversations/'+empty.id)).contact_id
  assert.equal(attempts.length,5)
  const last=await done(hold,writeArgs(await inspect()))
  await native(base+'/contacts/'+contact,{method:'PUT',body:{provided_email:'recovered@sender.example.test'}})
  const replay=async()=>{
   const target=await app.first("SELECT id FROM messages WHERE conversation_id=? AND actor_role='contact' ORDER BY revision LIMIT 1",empty.id)
   await app.db.prepare('UPDATE conversation_outbox SET delivered_at=NULL WHERE message_id=?').bind(target.id).run()
   await app.scheduled()
  }
  await replay()
  await f.setPaused(true)
  assert.equal(errorCode(await call(restore,writeArgs(last))),'agents_paused')
  await f.setPaused(false)
  assert.equal((await inspect()).held,true)
  await f.revokeConsent(f.context.consent)
  assert.equal((await call(restore,writeArgs(last))).status,401)
  await f.detach()
  assert.equal((await d.state()).revision,last.revision)
  await d.change('restore',last.revision)
  await replay()
  assert.equal(attempts.length,5)
  await d.solve(empty.id)
  assert.equal(attempts.length,6)
  assert.ok([].concat(attempts.at(-1).to).includes('recovered@sender.example.test'))
  lose=true
  await receive('uncertain')
  lose=false
  assert.equal((await claims(app,project)).at(-1).state,'uncertain')
  const manual=await d.change('hold',(await d.state()).revision)
  await d.change('restore',manual.revision)
  await app.configure({});await app.scheduled()
  assert.equal((await inbound('uncertain')).status,200)
  assert.equal(attempts.length,7)
  // Hold while the synthetic edge has the request but no response has
  // returned. An already claimed attempt is never described as recalled.
  let release
  waitForAcceptance=new Promise(resolve=>{release=resolve})
  const accepted=await inbound('inflight')
  assert.equal(accepted.status,201)
  const inflight=app.scheduled()
  try{
   await app.until(()=>attempts.length===8,{message:'provider request in flight'})
   const status=await d.state()
   assert.ok(status.events[0].claims.some(c=>c.state==='claimed'&&c.total===1))
   const stop=await d.change('hold',status.revision)
   assert.equal(attempts.length,8)
   release()
   await inflight
   await d.change('restore',stop.revision)
   await app.scheduled()
   assert.equal(attempts.length,8)
  }finally{release();await inflight}
  const separate=await d.change('hold',(await d.state()).revision)
  const otherInbox='other@desk.example.test'
  await app.ok(admin(other.projectId)+'/email-settings',{token:other.tokens.owner,method:'PUT',
   body:{...settings,inbound_address:otherInbox}})
  await app.ok('/api/integrations/email/inbound',{token:'synthetic-inbound',body:{from:'other@sender.example.test',to:otherInbox,
   messageId:'other-project',subject:'Other workspace',text:'Please review.'}})
  await app.scheduled()
  assert.equal((await claims(app,other.projectId)).length,1)
  assert.equal(attempts.length,9)
  // Even a workflow action named request_received is a separate command.
  const dashboard='/api/dashboard/projects/'+project
  const {rule}=await native(dashboard+'/workflow-rules',{body:{name:'Independent requester update',kind:'event',event_kind:'customer_reply',
   conditions:{all:[{field:'subject',op:'eq',value:'Synthetic request'}]},
   actions:[{type:'notify',kind:'request_received',message:'Explicit workflow update.'}]}})
  await native(dashboard+'/workflow-rules/'+rule.id+'/publish',{body:{}})
  const scheduled=await receive('workflow')
  await app.scheduled()
  assert.equal(attempts.length,10)
  assert.equal(attempts.at(-1).text,'Explicit workflow update.')
  const {data:head}=await native(dashboard+'/conversations/'+scheduled+'/ticket')
  await native(dashboard+'/workflow-schedules',{body:{conversation_id:scheduled,kind:'reply',due_at:Date.now()+3600000,timezone:'UTC',
   body:'Private scheduled text',owner_id:owner.userId,expected_revision:head.revision,expected_last_message_id:head.last_message_id,expected_ticket_version:head.ticket_version}})
  await native('/api/outcomes/projects/'+project+'/settings',{method:'PUT',body:{enabled:true,scale:'thumbs',locale:'en',delayMinutes:60,expiresDays:7}})
  const report=await d.state()
  assert.equal(report.activity.surveys_enabled,1)
  assert.equal(report.activity.open_scheduled_replies,1)
  assert.doesNotMatch(JSON.stringify(report),/Private|Explicit workflow update|@/)
  await d.change('restore',separate.revision)
  assert.equal((await d.state()).activity.open_scheduled_replies,1)
  assert.equal(attempts.length,10)
  assert.equal((await claims(app,project)).length,7)
  // A receipt that comes to be sent after an answer is not sent and leaves no claim.
  const got=label=>attempts.filter(mail=>[mail.to].flat().includes(label+'@sender.example.test')).map(mail=>['Private template marker','Staff answer','Explicit workflow'].find(words=>mail.text.includes(words))).sort()
  const late=async label=>{
   await inbound(label,{'x-test-fault':'db-interrupt','x-test-statement':'INSERT INTO conversation_outbox'})
   return (await app.first('SELECT id FROM conversations WHERE project_id=? ORDER BY rowid DESC LIMIT 1',project)).id
  }
  await d.reply(await late('answered'));await app.scheduled();await app.scheduled()
  assert.deepEqual(got('answered'),['Staff answer'])
  // Also when the answer lands between the check and the claim. The workflow's own notice still goes.
  await late('crossed')
  await app.scheduled({'x-test-statement':'INSERT OR IGNORE INTO notification_trigger_claims','x-test-before-statement':
   `INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) SELECT 'crossing',project_id,id,'crossing','${owner.userId}','owner','Here it is.',revision+1,updated_at FROM conversations WHERE project_id='${project}' ORDER BY rowid DESC LIMIT 1`})
  await app.scheduled()
  assert.ok(await app.first("SELECT 1 FROM messages WHERE id='crossing'"))
  assert.deepEqual(got('crossed'),['Explicit workflow'])
  assert.equal((await claims(app,project)).length,7)
  const turned=async(ticket,status,ended)=>{
   refuse=status
   const {data:open}=await native(dashboard+'/conversations/'+ticket+'/ticket')
   await native('/api/conversations/'+ticket+'/messages',{body:{localId:randomUUID(),content:'Staff answer that is refused.',expectedRevision:open.revision,expectedLastMessageId:open.last_message_id}})
   await app.until(async()=>(await app.first(`SELECT 1 FROM email_deliveries d JOIN messages m ON d.id='message:'||m.id||':notification' WHERE m.conversation_id=? AND ${ended}`,ticket)),{message:'the refused answer'})
   refuse=false
  }
  // An answer that waits for the mail provider is still on its way, so no receipt goes before it.
  await turned(await late('outage'),429,"d.state='sending' AND d.error IS NOT NULL")
  await app.scheduled();await app.scheduled()
  assert.ok(got('outage').length&&!got('outage').includes('Private template marker'));assert.equal((await claims(app,project)).length,7)
  // An answer whose email was refused never reached the customer, so the receipt goes.
  const refused=await late('refused')
  await turned(refused,422,"d.state='failed'")
  await app.scheduled();await app.scheduled()
  assert.deepEqual(got('refused'),['Private template marker','Staff answer'])
  assert.equal((await claims(app,project)).length,8)
  assert.deepEqual(unexpected,[])
  console.log('Direct notice claims',await claims(app,project),'intercepted attempts including staff, workflow and other project',attempts.length)
 }finally{await app.close()}
}

export async function managedAutomaticJourney(){
 const i=await managedInstallation('notice')
 const {owner,app,edge,ingress,assigned}=i,project=owner.projectId
 const d=desk(app,(path,options={})=>app.ok(path,{token:owner.token,...options}),project)
 const relayRequests=()=>app.requests.filter(r=>r.url===assigned.MAIL_RELAY_URL&&r.method==='POST').length
 const setup=relayRequests(),attempts=()=>relayRequests()-setup
 const receive=async label=>{
  const from=label+'@sender.example.test'
  const result=await ingress(mime({id:label,from}),{deliveryId:label,envelopeFrom:from})
  assert.equal(result.status,200)
  assert.equal(result.data.state,'delivered')
  await app.scheduled()
  return result.data.conversationId
 }
 try{
  assert.equal(setup,1)
  assert.match(edge.sends[0].payload.subject,/welcome/i)
  const initial=await d.state()
  assert.equal(initial.mail.managed_route_active,true)
  const before=await receive('control')
  await d.solve(before)
  assert.equal(attempts(),2)
  const active=await d.change('hold',initial.revision)
  await app.configure({})
  assert.equal((await d.state()).held,true)
  const ticket=await receive('during')
  await d.solve(ticket)
  assert.equal(attempts(),2)
  assert.equal((await claims(app,project)).length,2)
  const reply=await receive('staff')
  await d.reply(reply)
  assert.equal(attempts(),3)
  const answer=edge.sends.find(r=>r.payload.text.includes('Staff answer'))
  assert.ok(answer?.payload.replyTo)
  const back=await ingress(mime({id:'thread',from:'staff@sender.example.test',headers:'In-Reply-To: '+edge.ledger.get(answer.authority+':'+answer.payload.messageKey).messageId+'\r\n'}),
   {deliveryId:'thread',envelopeFrom:'staff@sender.example.test',envelopeTo:answer.payload.replyTo,verdict:'unproven'})
  assert.equal(back.data.conversationId,reply)
  assert.equal((await d.state()).mail.managed_route_active,true)
  await d.change('restore',active.revision)
  await app.configure({});await app.scheduled()
  assert.equal(attempts(),3)
  const after=await receive('restored')
  await d.solve(after)
  assert.equal(attempts(),5)
  assert.equal((await claims(app,project)).length,4)
  assert.ok(app.requests.every(r=>r.url.startsWith(assigned.RER_MAIL_CONTROL_URL)||r.url===assigned.MAIL_RELAY_URL))
  console.log('Managed notice claims',await claims(app,project),'intercepted attempts including staff',attempts())
 }finally{await i.close()}
}

export async function effectNoticeJourney(){
 const {effectWorkflowFixture}=await import('../agent-door/effect-workflow-fixture.mjs')
 const f=await effectWorkflowFixture()
 try{
  const token=await f.scopedBearer(scopes)
  const run=async(name,args)=>{
   const r=await f.mcp(name,args,token)
   assert.equal(r.status,200,JSON.stringify(r.data))
   const result=resultOf(r)
   assert.deepEqual(result._meta['com.runeditrun/decision'].classes.map(c=>c.class),['own-tool-work'])
   return result.structuredContent
  }
  const state=(await run(read,{})).notices
  const held=await run(hold,writeArgs(state))
  assert.equal(held.held,true)
  assert.equal((await run(restore,writeArgs(held))).held,false)
  assert.ok((await run(read,{})).notices.events.every(e=>e.effective.every(row=>!row.effective)))
  assert.equal(f.deliveries.length,0)
  f.checkNetwork()
 }finally{await f.app.close()}
}

export async function noticeAuthorityJourney(){
 const {signJws,seconds,autonomousPolicy}=await import('../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs')
 const f=await sponsorBindingFixture({withTicket:false})
 const {native,app,context,owner}=f,project=owner.projectId,d=desk(app,native,project)
 try{
  await f.connect();await f.adopt()
  const {call,inspect}=await door(f),initial=await inspect()
  const email='operator@desk.example.test',sub=randomUUID(),password=randomUUID()
  const invite=(await native(admin(project)+'/agents',{body:{email}})).data
  await app.ok('/api/identity/accept-token',{body:{token:new URL(invite.invitationUrl).searchParams.get('token'),name:'Test operator',password}})
  const {issuer,installationId,kid,privateKey}=context.signer
  const roster=async(rev,team)=>{
   const iat=seconds(),settings=await signJws(privateKey,kid,'rer-business-settings+jwt',{v:1,iss:issuer,aud:app.origin,
    sub:installationId,business:context.business,email:f.email,owner_id:context.person.sub,jti:randomUUID(),iat,exp:iat+180,rev,values:{},logo:null,team})
   await app.call('/api/rer/business-settings',{body:{settings},status:200})
  }
  const member={id:sub,email,name:'Test operator',role:'member',invite:1}
  await roster(2,[member])
  const token=await f.bearer(scopes,{email,sub,act:{sub:randomUUID(),name:'Staff helper',specialist:'support agent'}})
  assert.equal(errorCode(await call(read,{},token)),'not_found')
  assert.equal(errorCode(await call(hold,writeArgs(initial),token)),'not_found')
  await roster(3,[{...member,role:'admin'}])
  const held=resultOf(await call(hold,writeArgs(initial),token)).structuredContent
  assert.equal(held.held,true)
  assert.equal((await inspect()).can_restore,false)
  await roster(4,[])
  assert.equal((await call(restore,writeArgs(held),token)).status,401)
  assert.equal((await d.state()).held,true)
  const released=await d.change('restore',held.revision)
  await f.advanceRevision({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'blocked'}]})
  assert.equal(errorCode(await call(hold,writeArgs(released))),'policy_blocked')
  await f.advanceRevision({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'approval',approver:['sponsor'],wait:'PT1H'}]})
  const pending=resultOf(await call(hold,writeArgs(released)))
  assert.equal(pending.resultType,'input_required')
  assert.equal((await d.state()).held,false)
  const approval='/agents/api/approvals/'+pending._meta['com.runeditrun/approval'].id
  const person=(path,body)=>app.ok(path,{body,headers:{Origin:app.origin,Cookie:'h2h_session='+owner.token}})
  const {approval:{revision,summary_sha256,yes}}=await person(approval)
  await person(approval+'/approve',{revision,summary_sha256,yes})
  assert.equal((await d.state()).held,true)
  const current=await d.state()
  await d.change('restore',current.revision)
  const own=await d.change('hold',(await d.state()).revision)
  await f.advanceRevision(autonomousPolicy())
  assert.equal(errorCode(await call(restore,writeArgs(own))),'permission_denied')
  await app.call(d.path,{method:'PUT',token:owner.token,status:409,body:{action:'restore',revision:current.revision}})
  assert.equal((await d.state()).revision,own.revision)
  assert.deepEqual(app.requests,[])
 }finally{await app.close()}
}

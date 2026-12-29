import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {autonomousPolicy,seconds,signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const reply='happytohelp.conversations.reply',publish='happytohelp.articles.publish'
const update='happytohelp.conversations.update'
const resend='https://api.resend.com/emails'
const day=24*60*60*1000
const inbound='support-inbound@example.test'

/** An owner who is away for weeks still decides the exact words he is shown, and they go out once. */
export async function firstAskWaitJourney(t){
 const f=await sponsorBindingFixture({document:autonomousPolicy(),withTicket:false,
  outbound:request=>Response.json(request.url===resend?{id:'fixture-'+randomUUID()}:{Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})})
 const {app,owner,native,context,email,password}=f
 t.after(()=>app.close())
 const clock=Date.now
 let ahead=0
 t.mock.method(Date,'now',()=>clock()+ahead)
 // The signer, the Worker and its database all move to the same later day, and only forward.
 const later=days=>{ahead=days*day;app.ahead=ahead}
 const signIn=()=>app.ok('/api/identity/login',{body:{email,password}})
 let session=owner.token
 await f.connect()
 await f.adopt()
 await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:'support@example.test',INBOUND_EMAIL_TOKEN:'synthetic-inbound'})
 await app.db.prepare("INSERT OR REPLACE INTO email_settings VALUES(?,'Support','support@example.test',?,1,1)").bind(owner.projectId,inbound).run()

 // The preparing agent's grant ends within minutes, long before the owner answers. Each call here carries a new one.
 const call=async(name,args)=>{
  const version='2026-07-28',scopes=[reply,publish,update,'happytohelp.conversations.read','happytohelp.articles.read']
  const response=await app.call('/mcp',{token:await f.boundBearer(scopes,context.consent),headers:{'Mcp-Method':'tools/call','Mcp-Name':name,'MCP-Protocol-Version':version,Accept:'application/json, text/event-stream'},
   body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})
  assert.ok(response.data.result,JSON.stringify(response.data))
  const {structuredContent,_meta}=response.data.result
  return {content:structuredContent,code:_meta['com.runeditrun/error']?.code,approval:_meta['com.runeditrun/approval']?.id,stands:_meta['com.runeditrun/approval']?.standing_approval,receipt:_meta['com.runeditrun/receipt']}
 }
 const person=(path,body,headers)=>app.call(path,{body,headers:{Origin:app.origin,Cookie:'h2h_session='+session,...headers}})
 const ask=async(name,args)=>{
  const {approval,code}=await call(name,args)
  assert.ok(approval,code)
  const path='/agents/api/approvals/'+approval,view=async()=>(await person(path)).data.approval
  // His answer carries what the page he has open says a yes does. `open` is that page read again.
  let page
  const open=async()=>page=await view()
  const {summary,expires_at,decision_id}=await open()
  const answer=async(action='approve',headers)=>{const {revision,summary_sha256,yes,returned}=page,{data}=await person(path+'/'+action,{revision,summary_sha256,yes,again_from:returned?.again_from},headers);return data.code?data:data.approval}
  // Business reads the ask with its own signed pull: as it always has, or on the owner's authority.
  const read=async(headers={})=>{
   const {issuer,installationId,kid,privateKey}=context.signer,iat=seconds()
   const pull=await signJws(privateKey,kid,'rer-native-approval-read+jwt',{v:1,iss:issuer,aud:app.origin,sub:installationId,business:context.business,
    manager:context.agentId,owner:context.person.sub,approval,decision:decision_id,jti:randomUUID(),iat,exp:iat+60})
   return app.call('/api/rer/native-approval-read',{body:{pull},headers})
  }
  const lasting=()=>read({'Rer-Native-Approval-Owner-Authority':'v1'})
  const following=()=>read({'Rer-Native-Approval-Owner-Authority':'v1','Rer-Native-Approval-Policy-Change':'v1'})
  return {id:approval,args,summary,read,lasting,following,expires:Date.parse(expires_at),view,open,answer,collect:()=>call(name,args)}
 }
 const stands=async(ask,state)=>{const {status,data}=await ask.lasting();assert.deepEqual([status,data.state],[200,state],JSON.stringify(data));return data}
 const unavailable=async(...reads)=>{for(const read of reads){const {status,data}=await read();assert.deepEqual([status,data],[404,{code:'native_approval_unavailable'}])}}
 const settle=async()=>{await app.drainJobs();await app.scheduled()}
 const mail=text=>app.requests.filter(request=>request.url===resend).map(request=>JSON.parse(request.body)).filter(item=>item.text?.includes(text))
 const write=async(from,subject,messageId=`<${randomUUID()}@example.test>`,headers={})=>
  (await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},body:{from,to:inbound,messageId,subject,text:'Where is my order?',...headers}})).conversationId
 const answerTo=async(name,content)=>{
  const from=name+'@example.test',id=await write(from,'Order for '+name)
  const {ticket}=(await call('happytohelp.conversations.read',{id})).content
  return {from,...await ask(reply,{id,content,revision:ticket.revision,last_message_id:ticket.last_message_id,money:'none',idempotency_key:randomUUID()})}
 }
 const guide=async slug=>{
  const body={title:'Guide to '+slug,slug,content:`Open Orders to check ${slug}.`,status:'draft'}
  const save=body=>app.ok(`/api/knowledge/${owner.projectId}/articles`,{token:session,body})
  const {id}=await save(body),{article}=(await call('happytohelp.articles.read',{id})).content
  return {id,body,edit:()=>save({...body,id,content:'Rewritten while the owner was away.'}),
   page:()=>app.call(`/api/knowledge/public/${owner.projectId}/articles/${slug}`),
   ...await ask(publish,{id,source_revision:article.source_revision,idempotency_key:randomUUID()})}
 }
 const takeBack=async()=>{
  const {standing}=(await person('/agents/api/standing')).data
  for(const row of standing.filter(row=>!row.revoked_at))await person('/agents/api/standing/'+row.id+'/take-back',{})
 }

 const refund=await answerTo('avery','Your order of 40 mugs is on its way.')
 const parcel=await answerTo('bailey','Your parcel is at the depot.'),replaced=await answerTo('corin','We are looking into it.')
 const [shipping,edited,stopped,declined,other]=[await guide('shipping'),await guide('edited'),await guide('stopped'),await guide('declined'),await guide('other')]
 assert.ok(shipping.expires>clock()+20*day&&refund.expires>clock()+20*day,'both kinds wait for an owner who is away')
 const {data:brief}=await refund.read(),opened=await stands(refund,'pending')
 assert.equal(brief.state,'pending')
 assert.deepEqual(Object.keys(opened).sort(),[...Object.keys(brief),'owner_authority'].sort())
 assert.equal(opened.owner_authority,'native_owner')
 assert.deepEqual(Object.keys((await refund.read({'Rer-Native-Approval-Owner-Authority':'v2'})).data),Object.keys(brief),'only the exact header changes the answer')

 later(6)
 session=(await signIn()).token
 // The policy has run out: no yes is used up or allows a kind, and each request waits for a new one.
 for(const waiting of [refund,shipping]){
  assert.deepEqual(await waiting.answer(),{code:'policy_unavailable'})
  assert.equal((await waiting.answer()).code,'approval_interrupted','the yes of that page never counts later')
  assert.ok((await waiting.open()).returned)
 }
 assert.deepEqual((await person('/agents/api/standing')).data.standing,[])
 await f.setPaused(true)
 assert.equal((await stopped.answer()).code,'agents_paused','a yes while stopped publishes nothing')
 await unavailable(refund.lasting,stopped.lasting)
 await f.setPaused(false)
 await stands(refund,'pending')
 await stands(stopped,'pending')
 await stopped.open();assert.equal((await stopped.answer('reject')).state,'rejected','it waited for another answer')
 await unavailable(refund.read,stopped.read)
 assert.equal((await declined.answer('reject')).state,'rejected')
 await stands(declined,'rejected')
 await edited.edit()
 await stands(edited,'ended')
 await unavailable(declined.read,edited.read)
 await settle()
 assert.deepEqual([mail(refund.args.content).length,(await shipping.page()).status],[0,404],'nothing goes out before the yes')

 later(20)
 session=(await signIn()).token
 await unavailable(refund.lasting,declined.lasting,edited.lasting)
 await f.renew()
 await settle()
 for(const waiting of [refund,shipping]){
  const read=await stands(waiting,'pending')
  assert.ok(Date.parse(read.grant_expires_at)<Date.now(),'the grant it was prepared under is long over')
  assert.equal(read.act_by,read.lease_expires_at)
  assert.equal(Date.parse(read.approval_expires_at),waiting.expires)
  assert.deepEqual(read.policy,opened.policy)
  await unavailable(waiting.read)
 }
 // Two hundred newer requests do not push a waiting one off the owner's page.
 const busy=[...Array(201)].map(()=>app.db.prepare("INSERT INTO agent_door_approvals(id,state,saved) SELECT ?,'rejected',saved FROM agent_door_approvals WHERE id=?").bind(randomUUID(),declined.id))
 await app.db.batch(busy)
 const page=(await person('/agents')).data
 for(const waiting of [refund,shipping])assert.ok(page.includes(`data-approval-id="${waiting.id}"`),'still listed for the owner')
 for(const held of [stopped,declined])assert.equal((await held.collect()).code,'approval_rejected')
 assert.equal((await edited.answer()).code,'revision_conflict')
 for(const held of [edited,stopped,declined])assert.equal((await held.page()).status,404)

 assert.ok(shipping.summary.items.some(item=>item.includes(shipping.body.content)))
 assert.equal((await shipping.answer()).state,'executed')
 assert.equal((await shipping.page()).data.content,shipping.body.content)
 assert.ok(refund.summary.items.some(item=>item.includes(refund.args.content)))
 // Each yes sends its own words. One the agent has answered afresh meanwhile cannot send a second reply.
 for(const waiting of [refund,parcel])assert.equal((await waiting.answer()).state,'executed')
 const [grant]=(await person('/agents/api/standing')).data.standing.filter(row=>row.surface.startsWith(reply))
 const still=await replaced.collect()
 assert.deepEqual([still.approval,still.stands],[replaced.id,grant.id])
 assert.equal((await call(reply,{...replaced.args,content:'Your order has shipped.',idempotency_key:randomUUID()})).receipt.standing_approval,grant.id)
 assert.equal((await replaced.answer()).code,'revision_conflict')
 const once=async()=>{
  await settle()
  for(const sent of [refund,parcel])assert.deepEqual(mail(sent.args.content).map(item=>item.to),[[sent.from]])
  assert.deepEqual([mail(replaced.args.content).length,mail('Your order has shipped.').length],[0,1])
  assert.deepEqual(await app.sql('SELECT tool,count(*) n FROM h2h_agent_operations GROUP BY tool ORDER BY tool'),[{tool:publish,n:1},{tool:reply,n:3}])
 }
 await once()
 await stands(other,'pending')
 assert.equal((await other.answer('reject')).state,'rejected')
 assert.equal((await other.page()).status,404)
 for(const sent of [shipping,refund]){
  await stands(sent,'executed')
  await unavailable(sent.read)
  assert.equal((await sent.answer()).state,'executed','a repeated yes changes nothing')
  assert.equal((await sent.collect()).receipt.approval_id,sent.id,'the agent collects the same result')
 }
 await once()

 // A changed recipient and a ticket the customer wrote on again refuse the old words.
 await takeBack()
 const moved=await answerTo('blake','Your parcel left today.')
 const {contact_id}=await app.ok('/api/conversations/'+moved.args.id,{token:session})
 later(33)
 session=(await signIn()).token
 await f.renew()
 await app.ok(`/api/management/projects/${owner.projectId}/contacts/${contact_id}`,{token:session,method:'PUT',body:{provided_email:'blake.new@example.test'}})
 await stands(moved,'ended')
 assert.equal((await moved.answer()).code,'approval_evidence_changed')
 await takeBack()
 const stale=await answerTo('casey','Your replacement ships on Monday.')
 await app.db.prepare('UPDATE conversations SET revision=revision+1 WHERE id=?').bind(stale.args.id).run()
 await stands(stale,'ended')
 assert.equal((await stale.answer()).code,'revision_conflict')
 await takeBack()
 const closed=await answerTo('ellis','Your exchange is booked.')
 await app.db.prepare("UPDATE conversations SET status_category='closed' WHERE id=?").bind(closed.args.id).run()
 await stands(closed,'ended')

 // The wait does end, and a shorter wait in the company's own policy ends sooner.
 const expired=async ask=>{
  assert.equal((await ask.answer()).code,'approval_expired')
  assert.equal((await ask.collect()).code,'approval_expired')
 }
 const lapsed=[await answerTo('drew','Your invoice is attached.'),await guide('late')]
 const over=Math.ceil((Math.max(...lapsed.map(ask=>ask.expires))-clock())/day)
 later(over)
 session=(await signIn()).token
 await f.renew()
 for(const ask of lapsed){await unavailable(ask.lasting);await expired(ask)}
 for(const ask of lapsed){const {status,data}=await ask.following();assert.deepEqual([status,data.state],[200,'expired'])}
 // A newer policy decides what a waiting request's yes does. It neither ends the request nor moves its deadline.
 const revised=await guide('revised'),carried=await answerTo('finley','Your order leaves tomorrow.')
 const single=await answerTo('gray','Your repair is done.'),before=await stands(revised,'pending')
 const policy=autonomousPolicy()
 policy.rules.push({id:'own-ask',class:'external',do:'approval',approver:['person:'+context.person.sub],wait:'PT1H'})
 await f.advanceRevision(policy)
 await stands(revised,'ended')
 const follows=async(ask,state,standing)=>{
  const {status,data,headers}=await ask.following()
  assert.deepEqual([status,data.state,data.standing,headers.get('Rer-Native-Approval-Policy-Change')],[200,state,standing,'v1'],JSON.stringify(data))
  assert.deepEqual([data.policy,Date.parse(data.approval_expires_at)],[before.policy,ask.expires])
  assert.ok(data.decided_under.revision>data.policy.revision)
 }
 for(const ask of [revised,carried]){
  await follows(ask,'pending',false)
  assert.equal((await ask.collect()).approval,ask.id,'the agent finds it still waiting')
 }
 const short=await guide('own-wait')
 later(over+1)
 session=(await signIn()).token
 await f.renew()
 await expired(short)
 for(const guide of [lapsed[1],short])assert.equal((await guide.page()).status,404)
 await once()
 const blocked=structuredClone(policy)
 blocked.rules[blocked.rules.length-1]={id:'none',class:'external',do:'blocked'}
 await f.advanceRevision(blocked)
 await follows(revised,'ended',false)
 await f.advanceRevision(policy)
 // The page he has open says the kind would be allowed. It is not any more, so he reads it again before a yes counts.
 const unused=async(ask,headers)=>{
  assert.equal((await ask.answer('approve',headers)).code,'approval_effect_changed')
  await settle()
  assert.deepEqual([(await ask.view()).state,(await person('/agents/api/standing')).data.standing.filter(row=>!row.revoked_at)],['pending',[]])
  const now=await ask.open()
  assert.ok(now.returned,'his Business can tell it from a request nobody answered')
  return now.yes
 }
 for(const ask of [revised,carried]){
  assert.equal(await unused(ask),'once')
  for(let times=0;times<2;times++)assert.equal((await ask.answer()).state,'executed')
 }
 await settle()
 assert.deepEqual([(await revised.page()).data.content,mail(carried.args.content).length],[revised.body.content,1])
 const {standing}=(await person('/agents/api/standing')).data
 assert.ok(standing.every(row=>row.revoked_at),'a policy that asks him each time gets no lasting yes')
 // Shown as one answer only: a policy that allows the kind meanwhile cannot make it a lasting one.
 await single.open()
 await f.advanceRevision(autonomousPolicy())
 assert.equal(await unused(single),'standing')
 // The same when the policy lands after his yes was recorded and before anything went out.
 const lands=`UPDATE agent_door_state SET envelope=json_set(envelope,'$.seq',json_extract(envelope,'$.seq')+1,'$.revision',json_extract(envelope,'$.revision')+1,'$.document',json('${JSON.stringify(policy)}'))`
 assert.equal(await unused(single,{'x-test-statement':'INSERT INTO agent_door_usage','x-test-before-statement':lands}),'once')
 assert.equal(mail(single.args.content).length,0)
 for(let times=0;times<2;times++)assert.equal((await single.answer()).state,'executed')
 await settle()
 assert.equal(mail(single.args.content).length,1)
 assert.ok((await person('/agents/api/standing')).data.standing.every(row=>row.revoked_at))
}

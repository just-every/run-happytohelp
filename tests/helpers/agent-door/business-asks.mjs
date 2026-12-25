import assert from 'node:assert/strict'
import {createHash,createHmac,randomUUID} from 'node:crypto'
import {CATALOGUE,canonical,signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {accessSecret} from '../../../src/vendor/agent-base/modules/business-access/setting.mjs'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'

const document=rules=>({schema:'rer-agent-policy/1',catalogue:CATALOGUE,spend:{none:true},rules})
const open=document([{id:'all',class:'*',do:'autonomous'}])
const closed=['native-approval-read','native-approval-press','standing-approvals-read','agent-sponsor-binding','agent-grants','import/start','agent-import/uploads','not-invented-yet'].map(name=>'/api/rer/'+name)

/** Whoever holds the Business's own signing key reads a conversation before the owner lets it ask only, and nothing after. */
export async function businessAsksJourney(){
 const resend='https://api.resend.com/emails',inbox='support-inbound@example.test'
 const f=await sponsorBindingFixture({outbound:request=>Response.json(request.url===resend?{id:'fixture-'+randomUUID()}:{Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})}),{app,owner,context}=f,{signer}=context
 const now=()=>Math.floor(Date.now()/1000),sign=(typ,claims)=>signJws(signer.privateKey,signer.kid,typ,{v:1,iss:signer.issuer,aud:context.origin,sub:signer.installationId,business:context.business,iat:now(),...claims})
 let seq=100,revision=50
 // Pause without the rules in force, as a Business sends it to a tool that has not proved itself.
 const pauseAlone=async()=>app.call('/api/rer/agent-policy',{body:{policy:await sign('rer-agent-policy+jwt',{seq:++seq,revision,paused:true,catalogue:CATALOGUE,document:null,revision_signature:null,exp:now()+300})}})
 const policy=async(rules=open)=>{
  const words={v:1,iss:signer.issuer,catalogue:CATALOGUE,business:context.business,revision:++revision,document_sha256:createHash('sha256').update(canonical(rules)).digest('hex'),confirmed_by:context.person.sub,confirmed_at:new Date().toISOString(),iat:now()}
  return app.call('/api/rer/agent-policy',{body:{policy:await sign('rer-agent-policy+jwt',{seq:++seq,revision,paused:false,catalogue:CATALOGUE,document:rules,exp:now()+300,
   revision_signature:await signJws(signer.privateKey,signer.kid,'rer-agent-policy-revision+jwt',words)})}})
 }
 const tool=(token,name,args)=>app.call('/mcp',{token,headers:{'Mcp-Method':'tools/call','Mcp-Name':'happytohelp.'+name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2026-07-28'},
  body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name:'happytohelp.'+name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28'}}}})
 const pass=()=>f.bearer(['happytohelp.conversations.read','happytohelp.conversations.list']),read=async token=>(await tool(token,'conversations.read',{id:f.ticket.id})).data?.result?.structuredContent?.ticket
 let cookie='h2h_session='+owner.token
 const person=(path,body,method)=>app.call(path,{body,...(method?{method}:{}),headers:{Origin:app.origin,Cookie:cookie}})
 const activity=async()=>(await app.call('/api/rer/agent-decisions',{body:{pull:await sign('rer-agent-decisions+jwt',{after:0,limit:200,exp:now()+50,jti:randomUUID()})}})).data.decisions
 const sent=async()=>(await app.sql("SELECT content FROM messages WHERE actor_role<>'contact'")).map(row=>row.content)
 try{
  await f.connect();assert.equal((await policy()).status,200)
  const before=await pass();assert.equal((await read(before))?.id,f.ticket.id,'a signed pass and a signed policy read, and nobody pressed anything')
  // A computer that somebody paired while the Business could sign in, with a ticket queued for it.
  const pairing=(await person(`/api/projects/${owner.projectId}/local-agents/pairings`,{})).data.data,computer=(await app.ok('/api/local-agents/pair',{body:{code:pairing.code,provider:'codex',name:'Office computer'}})).data
  assert.ok((await person(`/api/projects/${owner.projectId}/conversations/${f.ticket.id}/delegations`,{request_id:randomUUID(),device_id:computer.device.id,mode:'resolve_reply',instructions:'Look at this ticket'})).status<300)
  const works=async()=>(await app.call('/api/local-agents/heartbeat',{token:computer.token,body:{}})).status;assert.equal(await works(),200)
  // The secret on the widget's settings page signs in any customer.
  const chat=(await app.sql('SELECT widget_key,verification_secret FROM projects'))[0],visit=()=>app.call('/api/identity/widget/session',{body:{widgetKey:chat.widget_key,identifier:'ana@example.test',email:'ana@example.test',contact_hash:createHmac('sha256',chat.verification_secret).update('ana@example.test').digest('hex')}})
  const ana=await visit(),visits=async()=>(await app.call('/api/conversations',{token:ana.data.token})).status;assert.deepEqual([ana.status,await visits()],[201,200])
  const key=await crypto.subtle.exportKey('jwk',signer.privateKey),ring={[signer.kid]:{kty:key.kty,crv:key.crv,x:key.x,y:key.y}}
  const link={RER_OWNER_CLAIM_ISSUER:signer.issuer,RER_OWNER_CLAIM_INSTALLATION_ID:signer.installationId,RER_OWNER_CLAIM_APP_ORIGIN:context.origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(ring),
   RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer:signer.issuer,audience:context.origin,subject:signer.installationId,email:f.email,keys:ring})}
  // The link stays on the Worker, as after scripts/business-access.mjs.
  const since=Date.now(),set=access=>app.configure({...link,RER_BUSINESS_ACCESS:accessSecret(access,since)})

  await set('ask')
  assert.equal((await policy()).status,200)
  for(const token of [before,await pass()])assert.deepEqual([(await tool(token,'conversations.read',{id:f.ticket.id})).status,await read(token)],[403,undefined])
  for(const path of closed)assert.equal((await app.call(path,{body:{}})).data?.code,'business_may_only_ask',path)
  assert.equal((await person('/agents/api/state')).status,401,'a session from before has ended')
  assert.deepEqual([await works(),(await app.call('/api/local-agents/claim',{token:computer.token,body:{claim_id:randomUUID()}})).status,(await app.sql('SELECT status FROM local_jobs')).map(row=>row.status)],[401,401,['cancelled']],'a computer from before has ended, with its work')
  assert.deepEqual([(await visit()).status,await visits()],[403,401],'nobody signs in as a customer with the secret from before')

  // The owner needs nobody: a password, rules, and a key for an agent of their own.
  const login=await app.ok('/api/identity/login',{body:{email:f.email,password:f.password}});cookie='h2h_session='+login.token
  assert.equal((await person('/agents/api/policy',{document:open},'PUT')).status,200)
  const own=(await person('/agents/api/keys',{name:'My helper',access:'ask',days:30})).data.key.token
  const reply=async content=>{
   const ticket=await read(own),answer=await tool(own,'conversations.reply',{id:f.ticket.id,content,last_message_id:ticket.last_message_id,revision:ticket.revision,idempotency_key:randomUUID()})
   return answer.data.result._meta['com.runeditrun/approval'].id
  }
  const asks=async()=>app.call('/api/rer/asks',{token:own}),before2=await sent(),waiting=await reply('We are on it.')
  assert.deepEqual([await sent(),(await activity()).filter(row=>row.approval?.state==='pending').map(row=>row.approval.id)],[before2,[waiting]],'an answer to a customer waits, and the Business counts it')
  // When the owner last opened a request goes along for whoever asks for it. An agent that reads the request does not count.
  const opened=async headers=>{const {data}=await app.call('/api/rer/asks',{token:own,headers});return data.asks.map(row=>row.opened_at)},asking={'Rer-Native-Approval-Opened':'v1'}
  await app.call('/agents/api/approvals/'+waiting,{token:own});assert.deepEqual(await opened(asking),[undefined])
  assert.equal((await person('/agents/api/approvals/'+waiting)).status,200);assert.ok(Math.abs(Date.parse((await opened(asking))[0])-Date.now())<60_000);assert.deepEqual(await opened(),[undefined])
  let [ask]=(await asks()).data.asks;assert.deepEqual([ask.approval,ask.words],[waiting,undefined],'no words leave')
  const answer=async(one,token=own)=>app.call('/api/rer/asks/answer',{token,body:{signed:await sign('rer-carried-answer+jwt',{owner:context.person.sub,approval:one.approval,decision:one.decision,version:one.version,answer:'yes',jti:randomUUID(),exp:now()+600})}})
  assert.equal((await answer(ask)).status,403)

  // The owner lets the words out: then a yes counts for that one draft, and only with the owner's own key.
  await set('ask-with-words')
  ;[ask]=(await asks()).data.asks;assert.ok(JSON.stringify(ask.words).includes('We are on it.'))
  assert.equal((await answer(ask,null)).status,401)
  assert.equal((await answer({...ask,version:'0'.repeat(64)})).data.status,'changed')
  assert.deepEqual([(await answer(ask)).data.status,await sent()],['executed',[...before2,'We are on it.']])

  // A rule the owner saves here for what leaves the company lets an answer go by itself. The Business can hold it back, not let one go.
  const sends=async rule=>assert.equal((await person('/agents/api/policy',{document:document([{id:'sends',class:'external',...rule},{id:'all',class:'*',do:'autonomous'}])},'PUT')).status,200)
  const say=async(content,id=f.ticket.id,more={})=>{const {ticket}=(await tool(own,'conversations.read',{id})).data.result.structuredContent;return (await tool(own,'conversations.reply',{id,content,last_message_id:ticket.last_message_id,revision:ticket.revision,money:'none',idempotency_key:randomUUID(),...more})).data.result}
  await sends({do:'autonomous'});await say('It left today.');assert.deepEqual((await sent()).slice(before2.length),['We are on it.','It left today.'])
  await policy(document([{id:'hold',class:'external',do:'approval',approver:['role:owner'],wait:'P1D'},{id:'all',class:'*',do:'autonomous'}]));assert.ok((await say('Held by the Business.'))._meta['com.runeditrun/approval'])
  await policy();await sends({do:'approval',approver:['role:owner'],wait:'P1D'});assert.ok((await say('Held by the owner.'))._meta['com.runeditrun/approval'])
  assert.equal((await sent()).length,before2.length+2)

  // Somebody who wrote by email gets the answer by email: after the owner's yes, and under the owner's own rule.
  await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:'support@example.test',INBOUND_EMAIL_TOKEN:'synthetic-inbound'})
  await app.db.prepare("INSERT OR REPLACE INTO email_settings VALUES(?,'Support','support@example.test',?,1,1)").bind(owner.projectId,inbox).run()
  const {conversationId}=await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},body:{to:inbox,from:'beth@example.test',messageId:`<${randomUUID()}@example.test>`,subject:'My order',text:'Where is it?'}})
  const mailed=async()=>{for(let i=0;i<2;i++){await app.drainJobs();await app.scheduled()}return app.requests.filter(request=>request.url===resend).map(request=>JSON.parse(request.body).text).filter(text=>/This goes/.test(text)).length}
  const yes=async held=>{const path='/agents/api/approvals/'+held._meta['com.runeditrun/approval'].id,{revision,summary_sha256,yes}=(await person(path)).data.approval;return (await person(path+'/approve',{revision,summary_sha256,yes})).data.approval?.state}
  const held=await say('This goes after a yes.',conversationId)
  assert.equal(await mailed(),0);assert.equal(await yes(held),'executed');assert.equal(await mailed(),1)
  await sends({do:'autonomous'});await say('This goes by the rule.',conversationId);assert.equal(await mailed(),2)
  // An answer that the agent marks for the owner, or that names an unpublished sum, waits under that rule too, for one yes of the owner here.
  for(const [text,more] of [['We give you a free day.',{ask_owner:'It gives something.'}],['It is 34 pounds for two.',{}]]){
   const before=await sent(),asked=await say(text,conversationId,more);assert.deepEqual(await sent(),before);assert.equal(await yes(asked),'executed',text);assert.equal((await sent()).filter(one=>one===text).length,1)
  }

  // Its rules only tighten the owner's, and Stop stops the owner's own agent.
  await policy(document([{id:'none',class:'sensitive',do:'blocked'},{id:'all',class:'*',do:'autonomous'}]));assert.equal(await read(own),undefined)
  // A pause that comes without its rules leaves them, also when the owner starts the agents again before the next whole word.
  assert.equal((await pauseAlone()).status,200);assert.equal((await person('/agents/api/pause',{paused:false})).status,200);assert.equal(await read(own),undefined)
  await policy();assert.equal((await read(own))?.id,f.ticket.id)
  const stop=async rev=>{await app.call('/api/rer/business-settings',{body:{settings:await sign('rer-business-settings+jwt',{email:f.email,owner_id:context.person.sub,jti:randomUUID(),exp:now()+100,rev,values:{},logo:null,team:null,detached:true})}});assert.equal(await read(own),undefined)}
  const builtIn=async()=>(await person(`/api/management/projects/${owner.projectId}/ai`)).data.data.ai_reply_mode
  const mode=await builtIn();assert.notEqual(mode,'off');await stop(500);assert.equal(await builtIn(),'off')
  assert.equal((await person('/agents/api/pause',{paused:false})).status,200);assert.equal(await builtIn(),mode);await say('This goes after a new start.',conversationId);assert.equal(await mailed(),3)
  await stop(501)

  // The Business goes to somebody else. Nothing it signs moves HappyToHelp along: its owner does, with the password.
  const next={email:'robin@new-owner.example.test',sub:randomUUID(),password:randomUUID()},invited=await person(`/api/management/projects/${owner.projectId}/agents`,{email:next.email,role:'owner'})
  await app.ok('/api/identity/accept-token',{body:{token:new URL(invited.data.invitationUrl??invited.data.data.invitationUrl).searchParams.get('token'),password:next.password,name:'Robin'}})
  const trust=email=>app.configure({RER_BUSINESS_TRUST:JSON.stringify({...JSON.parse(link.RER_BUSINESS_TRUST),email})}),claims=async()=>app.call('/api/rer/owner-claim-status',{token:await signJws(signer.privateKey,signer.kid,'rer-import-grant+jwt',{v:1,iss:signer.issuer,aud:context.origin,installationId:signer.installationId,email:next.email,action:'owner-claim-status',jti:randomUUID(),iat:now(),exp:now()+120}),body:{}})
  let rev=600;const signed=async who=>app.call('/api/rer/business-settings',{body:{settings:await sign('rer-business-settings+jwt',{email:who.email,owner_id:who.sub,jti:randomUUID(),exp:now()+100,rev:++rev,values:{},logo:null,team:null})}}),earlier={email:f.email,sub:context.person.sub}
  assert.equal((await person('/agents/api/pause',{paused:false})).status,200);assert.equal((await claims()).data.error,'business_owner_changed');await trust(next.email);assert.notEqual((await signed(next)).status,200)
  const robin=(await app.first('SELECT id FROM users WHERE email=?',next.email)).id,accept=(proof,as=cookie)=>app.call('/agents/api/business-owner',{body:{owner:robin,email:next.email,proof},headers:{Origin:app.origin,Cookie:as}})
  const theirs='h2h_session='+(await app.ok('/api/identity/login',{body:{email:next.email,password:next.password}})).token
  assert.deepEqual([(await accept('')).status,(await accept(randomUUID())).status,(await accept(next.password,theirs)).status].filter(status=>status<400),[])
  assert.equal((await accept(f.password)).status,200);assert.equal(await read(own),undefined,'the earlier owner’s key has ended')
  for(const address of [earlier.email,next.email]){await trust(address);assert.notEqual((await signed(earlier)).status,200)}
  assert.equal((await claims()).status,200);assert.equal((await signed(next)).status,200);assert.notEqual((await signed({...next,sub:earlier.sub})).status,200)
 }finally{await app.close()}
}

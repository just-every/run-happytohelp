import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {sha,startApp} from '../../journeys/kit/app.mjs'
import {issueGrant} from '../../../scripts/hosted-signin/grant.mjs'
import {ownerSigninDigest} from '../../../src/modules/operator-auth/owner-signin-grant.mjs'
import {seconds,signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const cookies=response=>response.headers.getSetCookie().map(value=>value.split(';')[0])
/** The Business's side of an Open: its one-time row, and the two form posts of the owner's browser. */
export async function businessOpen({app,context:{signer,person}},{signed={},key=signer.privateKey,approval}={}){
 const id='business_open:'+randomUUID(),token=randomBytes(32).toString('base64url'),now=Date.now(),iat=seconds()
 await app.db.prepare(`INSERT INTO oa_business_opens(id,token_hash,operator_id,operator_version,created_at,expires_at,issuer_origin,tool_origin)
  SELECT ?,?,o.id,o.version,?,?,?,? FROM oa_operators o JOIN oa_bootstrap b ON b.singleton=1 AND b.claim_id=o.id`)
  .bind(id,await ownerSigninDigest(token),now-1000,now+59000,signer.issuer,app.origin).run()
 const statement=signed&&{signed:await signJws(key,signer.kid,'rer-business-open+jwt',{v:1,iss:signer.issuer,aud:app.origin,
  installationId:signer.installationId,sub:person.sub,jti:id,iat,exp:iat+60,...signed})}
 const post=(path,origin,fields,Cookie='')=>app.request(path,{raw:true,method:'POST',body:new URLSearchParams({...fields,...statement}).toString(),
  headers:{Origin:origin,Cookie,'Content-Type':'application/x-www-form-urlencoded','x-test-navigation':new URL(app.origin).host}})
 const begin=(origin=signer.issuer)=>post('/auth/business-open',origin,{token,...(approval===undefined?{}:{approval})})
 const complete=(proof,origin=app.origin,named={})=>post('/auth/owner-signin',origin,{businessOpen:id,...named},proof)
 return {begin,complete,async session(){
  const page=await begin();assert.equal(page.status,200,await page.clone().text())
  const named=/name="approval" value="([^"]*)"/.exec(await page.clone().text())?.[1]
  const done=await complete(cookies(page)[0],undefined,named===undefined?{}:{approval:named});assert.equal(done.status,303)
  return {cookie:cookies(done).filter(value=>!value.endsWith('=')).join('; '),proof:cookies(page)[0],location:done.headers.get('location')}
 }}
}

/** Mail is off and the owner has no password here. Opening HappyToHelp from his Business is enough for his first yes;
 * a session that shows only custody of the deployment reads, pauses and never decides, also beside a password. */
export async function firstYesFromBusinessJourney({f,person,opened}){
 const {app,owner,context}=f,page='/agents/approvals/'+opened.id,pause='/agents/api/pause'
 const as=(Cookie,path,body)=>person(path,body,{Cookie}),answer=(Cookie,verb='approve')=>opened.answer(verb,{Cookie})
 const offered=async()=>{const response=await app.request('/auth/business-open',{method:'HEAD',headers:{'x-test-navigation':new URL(app.origin).host}});return [response.status,response.headers.get('rer-business-open'),response.headers.get('rer-business-open-signed'),response.headers.get('rer-business-open-approval'),response.headers.get('rer-business-open-destinations')]}
 assert.deepEqual(await offered(),[204,'1','1','1','outside-desk'])

 // The one-time link of whoever holds the deployment, while the account has a password.
 const custody=(await (await businessOpen(f,{signed:null})).session()).cookie
 assert.match((await as(custody,page)).data,/data-person-proof/)
 assert.doesNotMatch((await as(custody,page)).data,/data-approval-action/)
 for(const verb of ['approve','reject']){const refused=await answer(custody,verb);assert.deepEqual([refused.status,refused.data.code],[403,'person_proof_required'])}
 assert.equal((await as(custody,pause,{paused:true})).status,200)
 assert.deepEqual([(await as(custody,pause,{paused:false})).status,(await app.first('SELECT local_paused FROM agent_door_state')).local_paused],[403,1])
 assert.equal((await person(pause,{paused:false})).status,200)

 for(const table of ['credentials','session_factors'])await app.sql(`DELETE FROM ${table} WHERE user_id=?`,owner.userId)
 const waiting=await as(custody,page)
 assert.match(waiting.data,/data-way-in="business"/);assert.ok(waiting.data.includes(`href="${context.signer.issuer}"`))
 assert.equal((await as(custody,'/agents/api/approvals')).data.sign_in.by,'business_open')
 assert.equal((await as(custody,pause,{paused:true})).status,200)
 assert.deepEqual([(await as(custody,pause,{paused:false})).status,(await answer(custody)).status],[401,401])
 await app.sql('UPDATE agent_door_state SET local_paused=0')

 // A statement that is wrong in one respect, a second use, and a post from elsewhere start no session.
 const stranger=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
 for(const wrong of [{key:stranger.privateKey},{signed:{sub:'another-owner'}},{signed:{aud:'https://other.example.test'}},{signed:{jti:'business_open:'+randomUUID()}},
  {signed:{destination:'move-in'}},{signed:{destination:'/projects/'+owner.projectId+'/outside-desk'}},{signed:{destination:'outside-desk',sub:'another-owner'}},{signed:{destination:'outside-desk'},approval:opened.id}]){
  const refused=await (await businessOpen(f,wrong)).begin()
  assert.equal(refused.status,400);assert.deepEqual(cookies(refused),[])
 }
 const open=await businessOpen(f)
 assert.equal((await open.begin('https://elsewhere.example.test')).status,400)
 const {cookie,proof,location}=await open.session()
 assert.equal(location,`/projects/${owner.projectId}/conversations`)
 // An Open that names no request takes him back to the one he was reading in this browser, once.
 const kept=cookies(await app.request(page)).find(value=>value.includes('open-return='))
 const back=async cookie=>{const again=await businessOpen(f),begun=await again.begin(),done=await again.complete(cookies(begun)[0]+cookie);return [done.headers.get('location'),cookies(done).some(value=>/open-return=$/.test(value))]}
 assert.deepEqual([await back('; '+kept),await back('; __Host-h2h-open-return=%2F%2Felsewhere.example.test')],[[page,true],[location,false]])
 assert.deepEqual([(await open.begin()).status,(await open.complete(proof)).status],[400,400])
 assert.equal((await answer(custody+'; '+cookie.split('; ')[1])).status,401,'a statement beside a session its Open did not begin')

 // The Business names the request he pressed. He lands at it while it waits, else at the list, signed in as ever.
 for(const [approval,place] of [[opened.id,page],[randomUUID(),'/agents'],['//elsewhere.example.test','/agents']]){
  const at=await (await businessOpen(f,{approval})).session()
  assert.equal(at.location,place);assert.match((await as(at.cookie,at.location)).data,/data-approval-(?:action="approve"|id=)/)
 }

 // Or it names the page of the desk he keeps. He lands there in his own workspace, after his second factor where one is needed.
 const desk=`/projects/${owner.projectId}/outside-desk`,there=await (await businessOpen(f,{signed:{destination:'outside-desk'}})).session()
 assert.equal(there.location,desk);assert.match((await as(there.cookie,page)).data,/data-approval-action="approve"/)
 await app.sql("UPDATE project_settings SET settings_json=json_set(settings_json,'$.two_factor_roles',json_array('owner')) WHERE project_id=?",owner.projectId)
 assert.equal((await (await businessOpen(f,{signed:{destination:'outside-desk'}})).session()).location,'/two-factor?returnTo='+encodeURIComponent(desk))
 await app.sql("UPDATE project_settings SET settings_json=json_remove(settings_json,'$.two_factor_roles') WHERE project_id=?",owner.projectId)

 assert.match((await as(cookie,page)).data,/data-approval-action="approve"/)
 // His yes stands for the day of this sign-in. A key outlives it, so twenty minutes later he opens again to make one.
 const makesKeys=async()=>/data-own-key-form/.test((await as(cookie,'/agents/keys')).data)
 assert.equal(await makesKeys(),true)
 app.ahead=20*60000
 assert.match((await as(cookie,page)).data,/data-approval-action="approve"/)
 assert.equal(await makesKeys(),false)
 assert.equal((await as(cookie,'/agents/api/keys',{name:'Late',access:'look',days:7})).data.code,'step_up_required')
 // The session goes on after that day. What the Open showed does not.
 app.ahead=20*3600000;assert.match((await as(cookie,page)).data,/data-approval-action="approve"/)
 app.ahead=25*3600000
 const nextDay=await as(cookie,page);assert.match(nextDay.data,/data-way-in="business"/);assert.doesNotMatch(nextDay.data,/data-approval-action/)
 assert.equal((await answer(cookie)).status,401)
 app.ahead=0
 await app.sql('UPDATE bs_settings SET stopped=1')
 assert.equal((await answer(cookie)).status,401,'a stopped Business vouches for nobody')
 await app.sql('UPDATE bs_settings SET stopped=0')
 const yes=await answer(cookie)
 assert.equal(yes.data.approval?.state,'executed',JSON.stringify(yes.data))
 assert.deepEqual(app.requests,[],'no mail was sent for it')
 const left=await app.request('/auth/signout',{method:'POST',headers:{Origin:app.origin,Cookie:cookie}})
 assert.deepEqual([left.status,cookies(left)],[204,['h2h_session=','__Host-business-open-proof=']])
 assert.equal((await as(cookie,'/agents/api/state')).status,401)
}

/** An owner without a Business makes a key for his own agent, sees it once, and stops it. The key is held to what it
 * opens, to his policy, to Pause and to his own access. */
export async function ownKeyJourney(){
 const origin='https://support.example.test',email='owner@support.example.test',setupToken=randomUUID(),password=randomUUID()
 const app=await startApp({origin,cf:{country:'AU'},captureQueue:true,bindings:{APP_ORIGIN:origin,H2H_SETUP_TOKEN:setupToken,H2H_SETUP_OWNER_EMAIL:email,
  SESSION_SECRET:randomBytes(32).toString('hex'),INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64')}})
 try{
  const owner=await app.ok('/api/identity/bootstrap',{body:{setupToken,email,password,allowedOrigin:origin}}),project=owner.projectId
  const native=(path,options={})=>app.ok(path,{token:owner.token,...options}),Cookie='h2h_session='+owner.token
  const person=(path,body,method)=>app.call(path,{body,...(method?{method}:{}),headers:{Origin:origin,Cookie}})
  const policy=async standard=>assert.equal((await person('/agents/api/policy',{document:{schema:'rer-agent-policy/1',catalogue:'rer-agent-classes/1',spend:{none:true},
   rules:[{id:'work',class:'standard',...standard},{id:'read',class:'sensitive',do:'autonomous'},{id:'rest',class:'*',do:'blocked'}]}},'PUT')).status,200)
  const rpc=(token,method,params,extra={})=>app.call('/mcp',{token,headers:{...extra,'Mcp-Method':method,...(params.name?{'Mcp-Name':params.name}:{}),Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2026-07-28'},
   body:{jsonrpc:'2.0',id:randomUUID(),method,params:{...params,_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})
  const call=(token,name,args)=>rpc(token,'tools/call',{name:'happytohelp.'+name,arguments:args})
  const code=response=>response.data.result?._meta?.['com.runeditrun/error']?.code
  const contact=(await native(`/api/management/projects/${project}/contacts`,{body:{name:'Avery Buyer',email:'avery@example.test'}})).data
  const ticket=await native('/api/conversations',{body:{projectId:project,contactId:contact.id}})
  const draft=(content)=>({id:ticket.id,content,draft_id:null,revision:ticket.revision,last_message_id:ticket.last_message_id??null,idempotency_key:randomUUID()})
  await policy({do:'autonomous'})

  assert.match((await person('/agents')).data,/href="\/agents\/keys"/)
  assert.match((await person('/agents/keys')).data,/data-own-key-form/)
  const make=(access,extra={})=>person('/agents/api/keys',{name:'Night helper',access,days:30,...extra})
  // An open browser alone does not make a key that outlives it.
  await app.sql('UPDATE session_factors SET verified_at=verified_at-3600000 WHERE user_id=?',owner.userId)
  assert.match((await person('/agents/keys')).data,/data-own-key-confirm/)
  assert.deepEqual([(await make('look')).data.code,(await app.first('SELECT count(*) n FROM agent_door_installer_grants')).n],['step_up_required',0])
  assert.equal((await person('/api/identity/step-up',{password})).status,200)
  const made=await make('look'),look=made.data.key
  assert.equal(made.status,201,JSON.stringify(made.data));assert.match(look.token,/^rerk_[0-9a-f]{64}$/);assert.equal(made.data.connect.address,origin+'/mcp')
  const work=(await make('work')).data.key
  const page=(await person('/agents/keys')).data,listed=JSON.stringify((await person('/agents/api/keys')).data)
  for(const {id,token} of [look,work]){assert.ok(page.includes(`data-own-key="${id}"`));for(const text of [page,listed,JSON.stringify(await app.sql('SELECT * FROM agent_door_installer_grants'))])assert.ok(!text.includes(token.slice(5)))}

  assert.equal((await call(look.token,'conversations.read',{id:ticket.id})).data.result.structuredContent.ticket.id,ticket.id)
  const drafts=async()=>(await app.first('SELECT count(*) n FROM macro_drafts WHERE conversation_id=?',ticket.id)).n
  const refused=await call(look.token,'conversations.draft',draft('Not from this key.'))
  assert.deepEqual([refused.status,refused.data.error?.data.code,await drafts()],[403,'insufficient_scope',0])
  assert.equal((await call(work.token,'conversations.reply',{id:ticket.id,content:'Your refund is on its way.',idempotency_key:randomUUID()})).status,403,'a work key cannot send to a customer')
  const written=await call(work.token,'conversations.draft',draft('We are looking into it.'))
  assert.deepEqual([written.data.result?.structuredContent?.draft?.conversation_id,await drafts()],[ticket.id,1],JSON.stringify(written.data))

  // What somebody outside wrote is listed while it waits, by ids and times. The owner writing the same is not.
  const {widget_key:widgetKey}=await native('/api/identity/projects/'+project),since=new Date(Date.now()-60000).toISOString()
  const write=async(name,address)=>{
   const visitor=await app.ok('/api/identity/widget/session',{body:{widgetKey,name,email:address},headers:{Origin:origin}}),thread=await app.ok('/api/conversations',{body:{projectId:project},token:visitor.token})
   await app.ok(`/api/conversations/${thread.id}/messages`,{body:{localId:randomUUID(),content:'Where is parcel 4711?',expectedRevision:0},token:visitor.token})
   return thread.id
  }
  const asked=await write('Robin Reader','robin@example.test');await write('Owner testing',email)
  const outside=async(from=since)=>{const {data}=await call(look.token,'outside.list',{since:from});assert.ok(data.result?.structuredContent,JSON.stringify(data));return data.result.structuredContent}
  const queue=async()=>(await call(look.token,'conversations.list',{needs_reply:true})).data.result.structuredContent.conversations
  const seen=await outside(),row=(await queue()).find(({id})=>id===asked)
  assert.deepEqual(seen,{events:[{id:row.needs_reply_message_id,kind:'wrote',at:row.waiting_since_iso,waits:true,open:{tool:'happytohelp.conversations.read',args:{id:asked}}}],more:false})
  // A program looks every half minute, day and night: a look that finds nothing writes nothing, and one that finds somebody is on record.
  const calls=async()=>(await app.first("SELECT count(*) n FROM agent_door_audit WHERE json_extract(row,'$.tool')='happytohelp.outside.list'")).n,recorded=await calls()
  const nothing=await rpc(look.token,'tools/call',{name:'happytohelp.outside.list',arguments:{since:new Date(Date.now()+60000).toISOString()}},{'x-test-meter-d1':'1'})
  assert.deepEqual([nothing.data.result.structuredContent,nothing.headers.get('x-test-d1-rows-written'),await calls()],[{events:[],more:false},'0',recorded])
  await outside();assert.equal(await calls(),recorded+1)
  const [event]=seen.events,opened=await call(look.token,event.open.tool.slice('happytohelp.'.length),event.open.args)
  assert.match(JSON.stringify(opened.data.result.structuredContent.messages),/parcel 4711/)
  await native(`/api/conversations/${asked}/messages`,{body:{localId:randomUUID(),content:'It arrives today.',expectedRevision:row.revision,expectedLastMessageId:row.needs_reply_message_id}})
  assert.deepEqual((await outside()).events,[],'an answered question waits no more')

  // The policy asks first: the call waits for the owner, and runs on his yes.
  await policy({do:'approval',approver:['role:owner'],wait:'P1D'})
  const note={id:ticket.id,content:'Avery asked twice.',idempotency_key:randomUUID()}
  const ask=async args=>{const result=(await call(work.token,'conversations.note',args)).data.result;assert.equal(result.resultType,'input_required',JSON.stringify(result));return result._meta['com.runeditrun/approval'].id}
  const answer=async id=>{const {approval:{revision,summary_sha256,yes}}=(await person('/agents/api/approvals/'+id)).data;return person(`/agents/api/approvals/${id}/approve`,{revision,summary_sha256,...(yes?{yes}:{})})}
  const held=(await call(work.token,'conversations.note',note)).data.result,link=held._meta['com.runeditrun/approval'].url
  // A client that opens links is asked once, and repeats by itself. While nobody has answered, its agent reads where the owner does.
  assert.equal(held.inputRequests.approval.params.url,link)
  const waits=(await rpc(work.token,'tools/call',{name:'happytohelp.conversations.note',arguments:note,requestState:held.requestState})).data.result
  assert.deepEqual([waits.resultType,waits._meta['com.runeditrun/error'].code,waits._meta['com.runeditrun/approval'].url],['complete','approval_required',link])
  assert.ok(JSON.parse(waits.content[0].text).tell_owner.includes(link),waits.content[0].text)
  const asks=await ask(note),{revision,summary_sha256}=(await person('/agents/api/approvals/'+asks)).data.approval
  // An agent on the computer that deployed this can make the owner's one-time link. It reads, pauses and stops there.
  const oneTimeLink=async()=>{
   const {token}=await issueGrant(app.db,{projectId:project,userId:owner.userId}),entered=await app.call('/api/identity/magic-link/consume',{body:{token}})
   assert.equal(entered.data.signedIn,true)
   return (path,body,method)=>app.call(path,{body,...(method?{method}:{}),headers:{Origin:origin,Cookie:cookies(entered)[0]}})
  }
  const deployer=await oneTimeLink()
  assert.match((await deployer('/agents/approvals/'+asks)).data,/data-person-proof/)
  assert.deepEqual([(await deployer(`/agents/api/approvals/${asks}/approve`,{revision,summary_sha256})).data.code,(await deployer('/agents/api/keys',{name:'Mine',access:'work',days:90})).data.code],['person_proof_required','person_proof_required'])
  const {document,revision:ruled}=(await person('/agents/api/policy')).data,open={...document,rules:[{id:'all',class:'*',do:'autonomous'}]}
  assert.deepEqual([(await deployer('/agents/api/policy',{document:open},'PUT')).data.code,(await person('/agents/api/policy')).data.revision],['person_proof_required',ruled])
  assert.deepEqual([(await deployer('/agents/api/pause',{paused:true})).status,(await deployer('/agents/api/pause',{paused:false})).status],[200,403])
  assert.equal((await person('/agents/api/pause',{paused:false})).status,200)
  const first=await answer(asks)
  assert.equal(first.data.approval?.state,'executed',JSON.stringify(first.data))
  assert.equal((await app.first('SELECT content FROM conversation_notes WHERE conversation_id=?',ticket.id)).content,note.content)
  const waiting=await ask({...note,content:'Never saved.',idempotency_key:randomUUID()})

  assert.equal((await person('/agents/api/pause',{paused:true})).status,200)
  assert.equal(code(await call(look.token,'conversations.read',{id:ticket.id})),'agents_paused')
  assert.equal((await person('/agents/api/pause',{paused:false})).status,200)

  // Stop ends the key and what it still asked for. A key nobody made opens nothing.
  assert.equal((await person(`/agents/api/agents/${encodeURIComponent(work.agent)}/revoke`,{})).status,200)
  for(const token of [work.token,'rerk_'+'0'.repeat(64),'rerk_short'])assert.equal((await call(token,'conversations.read',{id:ticket.id})).status,401)
  await answer(waiting)
  assert.equal((await app.first('SELECT count(*) n FROM conversation_notes WHERE conversation_id=?',ticket.id)).n,1)
  assert.match((await person('/agents/keys')).data,/data-own-key-state="stopped"/)

  // Its owner's password changed, so the key made before it ends. An owner without one has a key that outlives his sign-in.
  await app.sql('DELETE FROM credentials WHERE user_id=?',owner.userId)
  assert.equal((await call(look.token,'conversations.read',{id:ticket.id})).status,401)
  await policy({do:'autonomous'})
  const kept=(await make('look')).data.key
  await app.sql('UPDATE sessions SET revoked_at=? WHERE actor_id=?',Date.now(),owner.userId)
  assert.equal((await person('/agents/keys')).data.includes('data-own-key='),false)
  const later=await call(kept.token,'conversations.read',{id:ticket.id})
  assert.equal(later.data.result?.structuredContent?.ticket.id,ticket.id,JSON.stringify(later.data))
  // Without a password the one-time link sets none either. The page names the owner's own sign-in email.
  const again=await oneTimeLink(),agents=(await again('/agents')).data
  assert.match(agents,/data-way-in="off"/);assert.match(agents,/href="\/docs\/email#send-only-the-owners-sign-in-link"/)
  assert.equal((await again('/agents/api/keys',{name:'Mine',access:'look',days:7})).status,401)
  assert.equal((await again('/api/identity/password',{password:randomUUID()})).data.code,'step_up_required')
  await app.sql("UPDATE memberships SET role='admin' WHERE user_id=?",owner.userId)
  assert.equal((await call(kept.token,'conversations.read',{id:ticket.id})).status,401)
 }finally{await app.close()}
}

/** The owner in a session that proves nothing about them (the claim, or a sign-in link made by whoever holds the deployment)
 * sees what waits and how to get in, and cannot answer. Nobody else learns that anything waits. */
export async function unprovenOwnerJourney({app,owner,person,opened,waiting}){
 const title=opened.summary.target?.name??opened.summary.items[0],page='/agents/approvals/'+opened.id,list='/agents/api/approvals'
 const now=Date.now(),insert=async(table,rows)=>{for(const row of rows)await app.db.prepare(`INSERT INTO ${table}(${Object.keys(row)}) VALUES(${Object.keys(row).map(()=>'?')})`).bind(...Object.values(row)).run()}
 const saved={credentials:await app.sql('SELECT * FROM credentials WHERE user_id=?',owner.userId),session_factors:await app.sql('SELECT * FROM session_factors WHERE user_id=?',owner.userId)}
 assert.ok(saved.credentials.length+saved.session_factors.length)
 await insert('users',[{id:'teammate',email:'teammate@support.example.test',name:'Teammate',created_at:now}])
 await insert('memberships',[{project_id:owner.projectId,user_id:'teammate',role:'operator'}])
 await insert('sessions',[{token_hash:sha('teammate-session'),actor_id:'teammate',project_id:owner.projectId,role:'operator',expires_at:now+3600000}])
 for(const table of Object.keys(saved))await app.sql(`DELETE FROM ${table} WHERE user_id=?`,owner.userId)

 const [agents,request,answer,one,state]=await Promise.all([person('/agents'),person(page),person(list),person(list+'/'+opened.id),person('/agents/api/state')])
 assert.ok(agents.data.includes(`data-waiting="${waiting}"`));assert.ok(agents.data.includes(`data-approval-id="${opened.id}"`));assert.ok(agents.data.includes(title))
 for(const html of [agents.data,request.data]){assert.match(html,/data-way-in=/);assert.doesNotMatch(html,/data-approval-action/)}
 assert.ok(request.data.includes(title))
 assert.equal(answer.status,200);assert.equal(answer.data.approvals.length,waiting);assert.equal(answer.data.sign_in.waiting,waiting)
 assert.equal(answer.data.sign_in.code,'owner_sign_in_required')
 assert.equal(one.data.approval.id,opened.id);assert.equal(one.data.sign_in.url,app.origin+page)
 assert.equal(state.status,401);assert.equal(state.data.sign_in.waiting,waiting)
 for(const action of ['approve','reject'])assert.equal((await opened.answer(action)).status,401)

 for(const Cookie of ['','h2h_session=teammate-session','h2h_session='+(await app.seedWorkspace('elsewhere')).tokens.owner]){
  for(const path of [list,list+'/'+opened.id]){const refused=await person(path,undefined,{Cookie});assert.equal(refused.status,401);assert.deepEqual(refused.data,{code:'unauthenticated'})}
  for(const path of ['/agents',page]){
   const html=(await person(path,undefined,{Cookie})).data
   assert.ok(html.includes('returnTo='+encodeURIComponent(path)));assert.ok(!html.includes(title));assert.doesNotMatch(html,/data-waiting|data-approval-id/)
  }
 }
 for(const [table,rows] of Object.entries(saved))await insert(table,rows)
 assert.equal((await opened.view()).state,'pending')
}

import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {sha} from '../../journeys/kit/app.mjs'
import {ownerSigninDigest} from '../../../src/modules/operator-auth/owner-signin-grant.mjs'
import {seconds,signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const cookies=response=>response.headers.getSetCookie().map(value=>value.split(';')[0])
/** The Business's side of an Open: its one-time row, and the two form posts of the owner's browser. */
export async function businessOpen({app,context:{signer,person}},{signed={},key=signer.privateKey}={}){
 const id='business_open:'+randomUUID(),token=randomBytes(32).toString('base64url'),now=Date.now(),iat=seconds()
 await app.db.prepare(`INSERT INTO oa_business_opens(id,token_hash,operator_id,operator_version,created_at,expires_at,issuer_origin,tool_origin)
  SELECT ?,?,o.id,o.version,?,?,?,? FROM oa_operators o JOIN oa_bootstrap b ON b.singleton=1 AND b.claim_id=o.id`)
  .bind(id,await ownerSigninDigest(token),now-1000,now+59000,signer.issuer,app.origin).run()
 const statement=signed&&{signed:await signJws(key,signer.kid,'rer-business-open+jwt',{v:1,iss:signer.issuer,aud:app.origin,
  installationId:signer.installationId,sub:person.sub,jti:id,iat,exp:iat+60,...signed})}
 const post=(path,origin,fields,Cookie='')=>app.request(path,{raw:true,method:'POST',body:new URLSearchParams({...fields,...statement}).toString(),
  headers:{Origin:origin,Cookie,'Content-Type':'application/x-www-form-urlencoded','x-test-navigation':new URL(app.origin).host}})
 const begin=(origin=signer.issuer)=>post('/auth/business-open',origin,{token})
 const complete=(proof,origin=app.origin)=>post('/auth/owner-signin',origin,{businessOpen:id},proof)
 return {begin,complete,async session(){
  const page=await begin();assert.equal(page.status,200,await page.clone().text())
  const done=await complete(cookies(page)[0]);assert.equal(done.status,303)
  return {cookie:cookies(done).filter(value=>!value.endsWith('=')).join('; '),proof:cookies(page)[0],location:done.headers.get('location')}
 }}
}

/** Mail is off and the owner has no password here. Opening HappyToHelp from his Business is enough for his first yes;
 * a session that shows only custody of the deployment reads, pauses and never decides, also beside a password. */
export async function firstYesFromBusinessJourney({f,person,opened}){
 const {app,owner,context}=f,page='/agents/approvals/'+opened.id,pause='/agents/api/pause'
 const as=(Cookie,path,body)=>person(path,body,{Cookie}),answer=(Cookie,verb='approve')=>opened.answer(verb,{Cookie})
 const offered=async()=>{const response=await app.request('/auth/business-open',{method:'HEAD',headers:{'x-test-navigation':new URL(app.origin).host}});return [response.status,response.headers.get('rer-business-open'),response.headers.get('rer-business-open-signed')]}
 assert.deepEqual(await offered(),[204,'1','1'])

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
 for(const wrong of [{key:stranger.privateKey},{signed:{sub:'another-owner'}},{signed:{aud:'https://other.example.test'}},{signed:{jti:'business_open:'+randomUUID()}}]){
  const refused=await (await businessOpen(f,wrong)).begin()
  assert.equal(refused.status,400);assert.deepEqual(cookies(refused),[])
 }
 const open=await businessOpen(f)
 assert.equal((await open.begin('https://elsewhere.example.test')).status,400)
 const {cookie,proof,location}=await open.session()
 assert.equal(location,`/projects/${owner.projectId}/conversations`)
 assert.deepEqual([(await open.begin()).status,(await open.complete(proof)).status],[400,400])
 assert.equal((await answer(custody+'; '+cookie.split('; ')[1])).status,401,'a statement beside a session its Open did not begin')

 assert.match((await as(cookie,page)).data,/data-approval-action="approve"/)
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

import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {applyMigrations,startApp} from '../../journeys/kit/app.mjs'
import {expectedSchema} from '../upgrade-schema-expectations.mjs'
import {OWNER_SIGNIN_PATH,OWNER_SIGNIN_SECONDS,ownerSigninDigest} from '../../../src/modules/operator-auth/owner-signin-grant.mjs'

// Match the INSERT ... SELECT used by preview and hosted rer signin.
async function mintOwnerSignin(db,{created=Date.now(),expires=created+OWNER_SIGNIN_SECONDS*1000}={}){
 const token=randomBytes(32).toString('base64url')
 await db.prepare(`INSERT INTO oa_owner_signins(id,token_hash,operator_id,operator_version,created_at,expires_at)
   SELECT ?,?,o.id,o.version,?,? FROM oa_operators o LEFT JOIN oa_bootstrap b ON b.claim_id=o.id
   WHERE o.role='owner' AND o.status='active' ORDER BY b.claim_id IS NULL,o.created_at,o.id LIMIT 1`)
  .bind(randomUUID(),await ownerSigninDigest(token),created,expires).run()
 return token
}

export async function hostedOwnerSigninJourney(){
 const email='owner@reed.test',setupToken=randomUUID()
 const app=await startApp({listen:true,bindings:{OWNER_EMAIL:email,H2H_SETUP_TOKEN:setupToken}})
 try{
  const origin=app.url
  await app.configure({APP_ORIGIN:origin})
  assert.equal((await app.request('/auth/bootstrap',{base:origin,body:{token:setupToken},headers:{Origin:origin}})).status,303)
  assert.equal((await app.ok('/api/identity/sign-in-options')).mailMode,'unavailable')
  const confirm=token=>app.request(OWNER_SIGNIN_PATH,{base:origin,body:{token},headers:{Origin:origin}})
  const admitted=await confirm(await mintOwnerSignin(app.db))
  assert.equal(admitted.status,303)
  const headers={Cookie:admitted.headers.get('set-cookie').split(';')[0],Origin:origin}
  const profile=await app.ok('/api/management/profile',{headers})
  assert.equal(profile.data.has_password,0)
  assert.equal(profile.data.mailbox_confirmed,false)

  const password=randomBytes(24).toString('base64url'),stale=await mintOwnerSignin(app.db)
  const installed=await app.call('/api/identity/password',{base:origin,body:{password},headers})
  assert.equal(installed.status,200,'the hosted first owner can set their first password without mail')
  assert.equal((await app.call('/api/identity/session',{base:origin,headers})).status,401,'setting a password revokes the old session')
  assert.equal((await confirm(stale)).status,400,'setting a password retires outstanding owner grants')
  const login=await app.ok('/api/identity/login',{body:{email,password}})
  assert.equal(login.actor.role,'owner')

  const another=await app.seedWorkspace('another')
  await app.sql("INSERT INTO memberships(project_id,user_id,role) VALUES(?,?,'owner')",another.projectId,login.actor.id)
  const next=await confirm(await mintOwnerSignin(app.db))
  assert.equal(next.status,303)
  const nextHeaders={Cookie:next.headers.get('set-cookie').split(';')[0],Origin:origin}
  const reset=await app.call('/api/identity/password',{base:origin,body:{password,mailboxReset:true},headers:nextHeaders})
  assert.equal(reset.status,403,'an owner grant does not prove mailbox control')
  assert.deepEqual(reset.data.methods,['email_link'])
  const switched=await app.ok('/api/identity/switch-project',{base:origin,body:{projectId:another.projectId},headers:nextHeaders})
  assert.equal(switched.actor.projectId,another.projectId)
  const separate=await app.ok('/api/identity/two-factor',{base:origin,token:switched.token})
  assert.equal(separate.stepUp,false,'the grant does not supply fresh proof in a different workspace')
  assert.deepEqual(app.requests,[])
 }finally{await app.close()}
}

export async function ownerSigninJourney(){
 // Local import loads this historical inventory even for a current archive.
 const {default:historical}=await import('../../../scripts/installer/r4-archive-policy.mjs')
 assert.ok(Object.keys(historical.acceptedSchemas).length,'the owner proof migration preserves the supported historical archive inventory')
 const email='owner@reed.test',setupToken=randomUUID()
 const migrations=new Set(['350_native_owner_signin.sql','351_owner_signin_proof.sql'])
 const app=await startApp({listen:true,migrate:name=>!migrations.has(name),bindings:{OWNER_EMAIL:email,H2H_SETUP_TOKEN:setupToken}})
 try{
  // Exercise the listener with its real HTTP Host, as a browser and rer do.
  const origin=app.url
  await app.configure({APP_ORIGIN:origin})
  const request=(path,options={})=>app.request(path,{base:origin,...options})
  const claim=await app.ok('/api/identity/bootstrap',{body:{email,setupToken,password:randomBytes(24).toString('base64url'),allowedOrigin:'https://reed.test'}})
  const other=await app.seedWorkspace('other')
  // Upgrade a populated installation whose oldest account belongs to another workspace.
  await app.sql('UPDATE users SET created_at=0 WHERE id=?',other.users.owner)
  const proofSchema=async()=>({session_factors:await app.first("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name='session_factors'")})
  const beforeSchema=await proofSchema()
  const priorProofs=await app.sql('SELECT rowid,* FROM session_factors ORDER BY token_hash')
  assert.ok(priorProofs.length)
  await applyMigrations(app.db,name=>migrations.has(name))
  assert.deepEqual(await app.sql('SELECT rowid,* FROM session_factors ORDER BY token_hash'),priorProofs)
  assert.deepEqual(expectedSchema(beforeSchema,await proofSchema(),[...migrations]),[],'the upgrade verifier accepts only the declared proof-method change')
  const {db}=app
  const mint=options=>mintOwnerSignin(db,options)
  const count=async()=>Number((await app.first('SELECT count(*) n FROM sessions')).n)
  const preview=(token,method='GET')=>request(OWNER_SIGNIN_PATH+'?token='+token,{method})
  const confirm=(token,extra={})=>request(OWNER_SIGNIN_PATH,{body:{token},headers:{Origin:origin},...extra})
  const token=await mint(),before=await count()
  const publicLogin=await request('/signin?login_hint=owner%40reed.test')
  assert.equal(publicLogin.status,302)
  assert.equal(publicLogin.headers.get('location'),'/login?login_hint=owner%40reed.test')
  assert.deepEqual(await app.sql('SELECT id,email,project_id FROM oa_operators'),[{id:claim.userId,email,project_id:claim.projectId}])
  for(const method of ['HEAD','GET']){
   const page=await preview(token,method)
   assert.equal(page.status,200)
   assert.equal(page.headers.get('cache-control'),'no-store')
   assert.equal(page.headers.get('referrer-policy'),'strict-origin')
   assert.equal(page.headers.has('set-cookie'),false)
   const html=await page.text()
   if(method==='HEAD')assert.equal(html,'')
   else assert.ok(html.includes('method="post" action="/auth/owner-signin"'))
  }
  assert.equal((await confirm(token,{headers:{Origin:'https://elsewhere.test'}})).status,403)
  assert.equal((await confirm(token,{headers:{Origin:origin,'Sec-Fetch-Site':'cross-site'}})).status,403)
  assert.equal((await confirm(token,{headers:{}})).status,403)
  assert.equal((await request(OWNER_SIGNIN_PATH+'?token='+token,{body:{token},headers:{Origin:origin}})).status,400)
  assert.equal(await count(),before)
  const results=await Promise.all([confirm(token),confirm(token)])
  assert.deepEqual(results.map(r=>r.status).sort(),[303,400])
  const admitted=results.find(r=>r.status===303)
  assert.equal(admitted.headers.get('location'),'/setup')
  const owner=await app.ok('/api/identity/session',{headers:{Cookie:admitted.headers.get('set-cookie').split(';')[0]}})
  assert.deepEqual([owner.id,owner.projectId,owner.role],[claim.userId,claim.projectId,'owner'])
  assert.equal((await preview(token)).status,400)
  assert.equal(await count(),before+1)
  assert.equal((await app.first("SELECT count(*) n FROM audit_events WHERE action='sign_in.owner_link_accepted'")).n,1)

  const now=Date.now(),lifetime=OWNER_SIGNIN_SECONDS*1000
  for(const bad of [await mint({created:now-lifetime-1000}),await mint({expires:now+2*lifetime}),await mint({created:now-lifetime,expires:now+lifetime/2}),await mint({created:now+lifetime}),randomBytes(32).toString('base64url')]){
   assert.equal((await preview(bad)).status,400)
   assert.equal((await confirm(bad)).status,400)
  }
  // A corrected installation binding cannot move an existing grant between two
  // workspaces owned by the same person, even at the same credential revision.
  await app.sql("INSERT INTO memberships(project_id,user_id,role) VALUES(?,?,'owner')",other.projectId,claim.userId)
  const originalWorkspace=await mint()
  const rebind=async project=>{
   await app.sql('UPDATE h2h_business_project SET project_id=? WHERE owner_user_id=?',project,claim.userId)
   await app.sql('UPDATE h2h_import_door_claim SET project_id=? WHERE owner_id=?',project,claim.userId)
  }
  await rebind(other.projectId)
  assert.equal((await app.first('SELECT project_id FROM oa_operators')).project_id,other.projectId)
  assert.equal((await confirm(originalWorkspace)).status,400)
  await rebind(claim.projectId)
  await app.sql('DELETE FROM memberships WHERE project_id=? AND user_id=?',other.projectId,claim.userId)

  const wrongOwner=await mint()
  await db.prepare('UPDATE oa_owner_signins SET operator_id=? WHERE token_hash=?').bind(other.users.owner,await ownerSigninDigest(wrongOwner)).run()
  assert.equal((await confirm(wrongOwner)).status,400)
  const stale=await mint()
  for(const role of ['admin','owner']){
   await db.prepare('UPDATE memberships SET role=? WHERE project_id=? AND user_id=?').bind(role,claim.projectId,claim.userId).run()
   assert.equal((await preview(stale)).status,400)
   assert.equal((await confirm(stale)).status,400)
  }
  const suspended=await mint()
  await db.prepare("UPDATE project_settings SET settings_json=json_set(settings_json,'$.suspended_at',?) WHERE project_id=?").bind(now,claim.projectId).run()
  assert.equal((await preview(suspended)).status,400)
  assert.equal((await confirm(suspended)).status,400)
  await db.prepare("UPDATE project_settings SET settings_json=json_remove(settings_json,'$.suspended_at') WHERE project_id=?").bind(claim.projectId).run()
  assert.equal(await count(),before+1)

  await db.prepare("UPDATE project_settings SET settings_json=json_set(settings_json,'$.two_factor_roles',json('[\"owner\"]')) WHERE project_id=?").bind(claim.projectId).run()
  const pending=await request(OWNER_SIGNIN_PATH,{raw:true,body:new URLSearchParams({token:await mint()}).toString(),headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'}})
  assert.equal(pending.status,303)
  assert.equal(pending.headers.get('location'),'/two-factor?returnTo=%2Fsetup')
  const restricted=await app.call('/api/management/bootstrap',{headers:{Cookie:pending.headers.get('set-cookie').split(';')[0]}})
  assert.equal(restricted.status,401)
  assert.equal(restricted.data.code,'two_factor_required')
  await db.prepare("INSERT INTO user_factors(id,user_id,kind,label,created_at,confirmed_at) VALUES(?,?,'totp','Owner authenticator',?,?)").bind(randomUUID(),claim.userId,now,now).run()
  const withFactor=await confirm(await mint())
  assert.equal(withFactor.status,303)
  const challenged=await app.call('/api/management/bootstrap',{headers:{Cookie:withFactor.headers.get('set-cookie').split(';')[0]}})
  assert.equal(challenged.status,401)
  assert.equal(challenged.data.twoFactor,'verify')

  // A successor erasing the former owner also retires that member's grants.
  const retired=await mint()
  await db.batch([
   db.prepare("INSERT INTO memberships(project_id,user_id,role) VALUES(?,?,'owner')").bind(claim.projectId,other.users.owner),
   db.prepare("UPDATE memberships SET role='operator' WHERE project_id=? AND user_id=?").bind(claim.projectId,claim.userId),
   db.prepare("UPDATE project_settings SET settings_json=json_remove(settings_json,'$.two_factor_roles') WHERE project_id=?").bind(claim.projectId),
  ])
  const successor=await app.ok('/api/identity/switch-project',{body:{projectId:claim.projectId},token:other.tokens.owner})
  const erased=await app.call(`/api/management/projects/${claim.projectId}/agents/${claim.userId}/erase`,{body:{},token:successor.token})
  assert.equal(erased.status,200)
  assert.equal(await app.first('SELECT 1 FROM oa_owner_signins WHERE token_hash=?',await ownerSigninDigest(retired)),null)
 }finally{await app.close()}
}

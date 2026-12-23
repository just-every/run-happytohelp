import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {OWNER_SIGNIN_PATH,OWNER_SIGNIN_SECONDS,ownerSigninDigest} from '../../../src/modules/operator-auth/owner-signin-grant.mjs'

export async function ownerSigninJourney(){
 const email='owner@reed.test',setupToken=randomUUID()
 const app=await startApp({listen:true,bindings:{OWNER_EMAIL:email,H2H_SETUP_TOKEN:setupToken}})
 try{
  // Exercise the listener with its real HTTP Host, as a browser and rer do.
  const origin=app.url
  await app.configure({APP_ORIGIN:origin})
  const request=(path,options={})=>app.request(path,{base:origin,...options})
  const claim=await app.ok('/api/identity/bootstrap',{body:{email,setupToken,password:'reed-studio-test-password',allowedOrigin:'https://reed.test'}})
  const other=await app.seedWorkspace('other')
  let db=app.db
  // Use the same INSERT ... SELECT as both the preview exchange and hosted rer signin.
  async function mint({created=Date.now(),expires=created+OWNER_SIGNIN_SECONDS*1000}={}){
   const token=randomBytes(32).toString('base64url')
   await db.prepare(`INSERT INTO oa_owner_signins(id,token_hash,operator_id,operator_version,created_at,expires_at)
     SELECT ?,?,o.id,o.version,?,? FROM oa_operators o LEFT JOIN oa_bootstrap b ON b.claim_id=o.id
     WHERE o.role='owner' AND o.status='active' ORDER BY b.claim_id IS NULL,o.created_at,o.id LIMIT 1`)
    .bind(randomUUID(),await ownerSigninDigest(token),created,expires).run()
   return token
  }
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

  const now=Date.now(),lifetime=OWNER_SIGNIN_SECONDS*1000
  for(const bad of [await mint({created:now-lifetime-1000}),await mint({expires:now+2*lifetime}),randomBytes(32).toString('base64url')]){
   assert.equal((await preview(bad)).status,400)
   assert.equal((await confirm(bad)).status,400)
  }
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

  // Managed Open follows the same owner grant into the company workspace.
  const installationId=randomUUID(),companyInbox=`/projects/${claim.projectId}/conversations`
  await app.configure({RER_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_INSTALLATION_ID:installationId})
  db=app.db
  const opened=await confirm(await mint())
  assert.equal(opened.status,303)
  assert.equal(opened.headers.get('location'),companyInbox)
  const openedWorkspace=await app.ok(`/api/management/bootstrap?inbox=project&projectId=${claim.projectId}`,{
   base:origin,headers:{Cookie:opened.headers.get('set-cookie').split(';')[0]},
  })
  assert.equal(openedWorkspace.currentAgent.id,claim.userId)
  assert.equal(openedWorkspace.project.id,claim.projectId)
  assert.equal(openedWorkspace.project.is_company_owner,true)

  await db.prepare("UPDATE project_settings SET settings_json=json_set(settings_json,'$.two_factor_roles',json('[\"owner\"]')) WHERE project_id=?").bind(claim.projectId).run()
  const pending=await request(OWNER_SIGNIN_PATH,{raw:true,body:new URLSearchParams({token:await mint()}).toString(),headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'}})
  assert.equal(pending.status,303)
  assert.equal(pending.headers.get('location'),`/two-factor?returnTo=${encodeURIComponent(companyInbox)}`)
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
  await db.prepare("INSERT INTO oa_business_opens(id,token_hash,operator_id,operator_version,created_at,expires_at,issuer_origin,tool_origin) SELECT 'open','unused',id,version,?,?,'https://business.test',? FROM oa_operators WHERE id=?").bind(now,now+60000,origin,claim.userId).run()
  await db.batch([
   db.prepare("INSERT INTO memberships(project_id,user_id,role) VALUES(?,?,'owner')").bind(claim.projectId,other.users.owner),
   db.prepare("UPDATE memberships SET role='operator' WHERE project_id=? AND user_id=?").bind(claim.projectId,claim.userId),
   db.prepare("UPDATE project_settings SET settings_json=json_remove(settings_json,'$.two_factor_roles') WHERE project_id=?").bind(claim.projectId),
  ])
  const successor=await app.ok('/api/identity/switch-project',{body:{projectId:claim.projectId},token:other.tokens.owner})
  const erased=await app.call(`/api/management/projects/${claim.projectId}/agents/${claim.userId}/erase`,{body:{},token:successor.token})
  assert.equal(erased.status,200)
  assert.equal(await app.first('SELECT 1 FROM oa_owner_signins WHERE token_hash=?',await ownerSigninDigest(retired)),null)
  assert.equal(await app.first('SELECT 1 FROM oa_business_opens'),null)
 }finally{await app.close()}
}

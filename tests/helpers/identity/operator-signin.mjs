import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {hashToken} from '../../../src/modules/operator-auth/crypto.mjs'

export async function operatorSigninJourney(){
 const secret=randomUUID(),setupToken=randomUUID(),email='operator@rer.invalid',operator=randomUUID()
 const ownerEmail='owner@reed.test'
 const app=await startApp({listen:true,bindings:{SESSION_SECRET:secret,H2H_SETUP_TOKEN:setupToken,OWNER_EMAIL:ownerEmail}})
 try{
  const origin=app.url
  await app.configure({APP_ORIGIN:origin})
  const request=(path,options={})=>app.request(path,{base:origin,...options})
  const {projectId,userId}=await app.ok('/api/identity/bootstrap',{body:{email:ownerEmail,setupToken,
   password:'reed-studio-test-password',allowedOrigin:'https://reed.test'}})
  const {db}=app
  const now=Date.now()
  await db.prepare(`INSERT INTO oa_operators(id,email,display_name,role,status,created_at)
   SELECT ?,?,'rer operator','member','active',? WHERE EXISTS(SELECT 1 FROM oa_operators WHERE role='owner' AND status='active')
   ON CONFLICT(email) DO NOTHING RETURNING id`).bind(operator,email,now).run()
  assert.equal(await app.first('SELECT 1 FROM users WHERE id=?',operator),null)

  async function mint(id=operator){
   const token=randomBytes(32).toString('base64url'),issued=Date.now()
   await db.prepare(`INSERT INTO oa_tokens(id,token_hash,kind,operator_id,operator_version,return_to,created_at,expires_at)
    SELECT ?,?,'magic',id,version,'/app',?,? FROM oa_operators WHERE id=?`)
    .bind(randomUUID(),await hashToken(secret,'link',token),issued,issued+900000,id).run()
   return token
  }
  const peek=token=>request('/auth/confirm?token='+token)
  const accept=token=>request('/auth/confirm',{body:{token},headers:{Origin:origin}})
  const token=await mint()
  assert.equal((await peek(token)).status,200)
  assert.equal(await app.first('SELECT 1 FROM memberships WHERE user_id=?',operator),null)
  const ownerGrant=await mint(userId)
  assert.equal((await accept(ownerGrant)).status,400)
  const responses=await Promise.all([accept(token),accept(token)])
  assert.deepEqual(responses.map(response=>response.status).sort(),[303,400])
  const success=responses.find(response=>response.status===303)
  assert.equal(success.headers.get('location'),'/conversations')
  const cookie=success.headers.get('set-cookie').split(';')[0]
  const session=await app.ok('/api/identity/session',{headers:{Cookie:cookie}})
  assert.deepEqual([session.id,session.projectId,session.role],[operator,projectId,'operator'])
  assert.equal((await peek(token)).status,400)

  const revoked=await mint()
  await db.prepare("UPDATE memberships SET role='admin' WHERE project_id=? AND user_id=?").bind(projectId,operator).run()
  assert.equal((await accept(revoked)).status,400)
 }finally{await app.close()}
}

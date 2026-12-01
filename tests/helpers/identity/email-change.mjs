import assert from 'node:assert/strict'
import {startApp} from '../../journeys/kit/app.mjs'

// A new sign-in email takes effect only once its own inbox confirms it, and the change spends the old address's links.
export async function emailChangeJourney(){
 const sent=[]
 const app=await startApp({bindings:{APP_ORIGIN:'https://app.example',EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-fixture-mail-provider',EMAIL_FROM:'support@example.test'},outbound:async request=>{if(request.url.includes('resend'))sent.push(JSON.parse(await request.text()));return Response.json({id:'mail-'+sent.length})}})
 try{
  const w=await app.seedWorkspace('change'),token=w.tokens.operator,user=w.users.operator,email=async()=>(await app.first('SELECT email FROM users WHERE id=?',user)).email
  const before=await email()
  const saved=await app.ok(`/api/management/profile?projectId=${w.projectId}`,{token,method:'PUT',body:{name:'Changed Name',email:'moved@elsewhere.example'}})
  assert.equal(saved.data.pending_email,'moved@elsewhere.example')
  assert.equal(await email(),before,'the address waits for its inbox')
  const mail=sent.find(message=>[message.to].flat().includes('moved@elsewhere.example'))
  const link=mail?.text.match(/https:\/\/app\.example\/confirm-email\?token=([a-f0-9]{64})/)?.[1]
  assert.ok(link,'the new inbox receives the confirmation link')
  // The pending change is never a sign-in link, and a reset mailed to the old address dies with the change.
  assert.equal((await app.call('/api/identity/magic-link/consume',{body:{token:link},headers:{Origin:'https://app.example'}})).status,400)
  await app.db.prepare("INSERT INTO identity_tokens VALUES('old-reset',?,NULL,?,'operator','reset',?,NULL)").bind(user,before,Date.now()+3600000).run()
  assert.equal((await app.ok('/api/identity/email-change/status',{body:{token:link}})).state,'valid')
  await app.ok('/api/identity/email-change/confirm',{body:{token:link}})
  assert.equal(await email(),'moved@elsewhere.example')
  assert.notEqual((await app.first("SELECT consumed_at FROM identity_tokens WHERE token_hash='old-reset'")).consumed_at,null)
  assert.equal((await app.call('/api/identity/email-change/confirm',{body:{token:link}})).status,400,'a link confirms once')
 }finally{await app.close()}
}

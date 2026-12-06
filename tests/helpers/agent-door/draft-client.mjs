import assert from 'node:assert/strict'
import {createHash, randomBytes, randomUUID} from 'node:crypto'

// Exercise native registration, selection, consent and PKCE. Credentials remain in memory.
export async function connectDraftClient({request,origin,cookie,registrationCookie=cookie,project,
 clientId='draft-'+randomUUID(),scope='support.drafts.prepare',targets=[`projects/${project}/draft-jobs/next`],decision='approve'}) {
 const form=(path,fields,cookie)=>request(origin+path,{method:'POST',redirect:'manual',
  headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded',...(cookie?{Cookie:cookie}:{})},
  body:new URLSearchParams(fields).toString()})
 const appOrigin='https://support-specialist.example.test'
 const callback=appOrigin+'/callback'
 const registered=await form('/delegation/settings/clients',{id:clientId,account_id:project,origin:appOrigin,redirect_uri:callback},registrationCookie)
 assert.equal(registered.status,303)
 const verifier=randomBytes(32).toString('base64url'),state=randomUUID()
 const params=new URLSearchParams({client_id:clientId,account_id:project,redirect_uri:callback,
  response_type:'code',state,scope,targets:JSON.stringify(targets),code_challenge_method:'S256',
  code_challenge:createHash('sha256').update(verifier).digest('base64url')})
 const response=await request(origin+'/delegation/authorize/request?'+params,{headers:{Cookie:cookie}})
 assert.equal(response.status,200)
 const {data}=await response.json()
 const approved=await form('/delegation/authorize',{decision,request:JSON.stringify(data.request),issued:String(data.issued),csrf:data.csrf},cookie)
 assert.equal(approved.status,303)
 const redirect=new URL(approved.headers.get('location'),origin)
 if(decision!=='approve'){
  assert.equal(redirect.origin,origin)
  assert.ok(!redirect.searchParams.has('code'))
  return null
 }
 assert.equal(redirect.origin,appOrigin)
 assert.equal(redirect.searchParams.get('state'),state)
 const exchange=await form('/api/delegation/v1/token',{grant_type:'authorization_code',client_id:clientId,
  redirect_uri:callback,code:redirect.searchParams.get('code'),code_verifier:verifier})
 assert.equal(exchange.status,200)
 const {access_token:token}=await exchange.json()
 const identity=await request(origin+'/api/delegation/v1/identity',{headers:{Authorization:'Bearer '+token}})
 assert.equal(identity.status,200)
 const grant=await identity.json()
 assert.deepEqual(grant.scopes,[scope])
 assert.deepEqual(grant.targets,targets)
 return {token,clientId:'edition:'+grant.grantId,agent:{id:'edition:'+clientId,name:'Connected application '+clientId,
  ...(['support.drafts.prepare','support.drafts.write'].includes(scope)?{specialist:'support agent'}:{})}}
}

import assert from 'node:assert/strict'
import {randomUUID,webcrypto} from 'node:crypto'
import {seconds,signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {startApp} from '../../journeys/kit/app.mjs'

export async function ownerClaimStatusJourney(){
 const origin='https://support.example.test',issuer='https://business.example.test',email='owner@support.example.test'
 const installationId=randomUUID(),setupToken=randomUUID(),kid=randomUUID(),revokedKid=randomUUID()
 const key=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
 const stranger=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
 const jwk=await webcrypto.subtle.exportKey('jwk',key.publicKey)
 const pairing={
  RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installationId,
  RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify({[kid]:jwk,[revokedKid]:jwk}),
 }
 const app=await startApp({origin,bindings:{
  ...pairing,APP_ORIGIN:origin,OWNER_EMAIL:email,H2H_SETUP_TOKEN:setupToken,RER_IMPORT_DOOR:'on',
 }})
 const path='/api/rer/owner-claim-status'
 const iat=seconds()
 const payload={v:1,iss:issuer,aud:origin,installationId,email,jti:randomUUID(),iat,exp:iat+120,action:'owner-claim-status'}
 const sign=(fields={},keyId=kid,signer=key.privateKey)=>signJws(signer,keyId,'rer-import-grant+jwt',{...payload,...fields})
 const read=(token,body={})=>app.call(path,{body,token,headers:{'x-test-meter-d1':'1'}})
 const refuse=(status,error,answer)=>{
  assert.equal(answer.status,status)
  assert.deepEqual(answer.data,{error})
 }
 try{
  const grant=await sign()
  refuse(409,'native_owner_unavailable',await read(grant))
  const claim=await app.call('/auth/bootstrap',{headers:{Origin:origin},body:{token:setupToken},status:303})
  const cookie=claim.headers.get('set-cookie').split(';')[0]
  const owner=await app.ok('/api/identity/session',{headers:{Cookie:cookie}})
  const health=await app.ok('/health')
  const admitted=await read(grant)
  assert.equal(admitted.status,200)
  assert.equal(admitted.headers.get('cache-control'),'no-store')
  assert.equal(admitted.headers.get('x-test-d1-writes'),'0')
  assert.deepEqual(admitted.data,{
   v:1,installationId,appOrigin:origin,email,challenge:payload.jti,
   owner:{id:owner.id,role:'owner',status:'active'},importDoor:{enabled:true},deployment:health.deployment,
  })
  assert.deepEqual((await read(grant)).data,admitted.data)
  refuse(401,'grant_required',await read())
  for(const token of await Promise.all([
   sign({action:'cutover-status'}),sign({aud:'https://other.example.test'}),sign({email:'other@support.example.test'}),
   sign({installationId:randomUUID()}),sign({iat:iat-400,exp:iat-100}),sign({},kid,stranger.privateKey),
  ]))refuse(403,'invalid_grant',await read(token))
  refuse(400,'invalid_input',await read(grant,{owner:owner.id}))
  const wrongMethod=await app.call(path)
  refuse(405,'method_not_allowed',wrongMethod)
  assert.equal(wrongMethod.headers.get('allow'),'POST')

  const settings=`/api/move-in/projects/${owner.projectId}/business-imports`
  await app.ok(settings,{headers:{Cookie:cookie,Origin:origin},body:{enabled:false,revokedKids:[revokedKid]}})
  refuse(403,'invalid_grant',await read(await sign({},revokedKid)))
  const closed=await read(grant)
  assert.equal(closed.status,200)
  assert.deepEqual(closed.data.importDoor,{enabled:false})
  await app.ok(settings,{headers:{Cookie:cookie,Origin:origin},body:{enabled:true}})
  await app.configure({RER_IMPORT_DOOR:'off'})
  const switchedOff=await read(grant)
  assert.equal(switchedOff.status,200)
  assert.deepEqual(switchedOff.data.importDoor,{enabled:false})

  await app.db.prepare("UPDATE project_settings SET settings_json=json_set(settings_json,'$.suspended_at',?) WHERE project_id=?")
   .bind(Date.now(),owner.projectId).run()
  refuse(409,'native_owner_unavailable',await read(grant))
  await app.configure({RER_OWNER_CLAIM_PUBLIC_KEYS:'invalid-json'})
  refuse(503,'owner_verification_unavailable',await read(grant))
  await app.configure(Object.fromEntries(Object.keys(pairing).map(name=>[name,undefined])))
  refuse(404,'not_found',await read(grant))
 }finally{await app.close()}
}

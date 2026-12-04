import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {appendFile,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {MAIL_PROOF_PATH,MAIL_PROOF_PROTOCOL,mailProofSignature} from '@runeditrun/rer/internal/modules/operator-auth/mail-proof.mjs'
import {client} from '../../journeys/kit/http.mjs'
import {createRuntime} from '../emitted-runtime.mjs'

const owner='owner@managed-mail.example.test'
const relay='https://platform.example.test/api/managed-mail/send'
const relayKey='synthetic-managed-owner-mail-key'
const outbox='managed-owner-mail.jsonl'

// Miniflare intercepts all outbound requests here. The hosted-shaped URL
// selects managed relay mode while the test records delivery locally.
export default async function recordMail(request){
 const message=await request.json().catch(()=>null)
 const accepted=request.url===relay&&request.method==='POST'&&
  request.headers.get('authorization')===`Bearer ${relayKey}`&&message?.to===owner
 const messageId=accepted?`<${randomUUID()}@relay.example.test>`:null
 await appendFile(outbox,JSON.stringify({message,accepted,messageId})+'\n',{mode:0o600})
 return Response.json({accepted,messageId},{status:accepted?202:403})
}

async function recordedMail(directory){
 const source=await readFile(join(directory,outbox),'utf8').catch(error=>{
  if(error.code==='ENOENT')return ''
  throw error
 })
 return source.trim().split('\n').filter(Boolean).map(line=>JSON.parse(line))
}

export async function managedOwnerMailProof(){
 const origin='https://happytohelp.example.test'
 const setupToken=randomUUID(),secret=randomBytes(32).toString('hex')
 const fingerprint=randomBytes(32).toString('hex'),versionId=randomUUID()
 const runtime=await createRuntime({upstreamOrigin:origin,outboundFixture:import.meta.url,vars:{
  APP_ORIGIN:origin,OWNER_EMAIL:owner,H2H_SETUP_TOKEN:setupToken,SESSION_SECRET:secret,
  MAIL_MODE:'rer',MAIL_PROVIDER:'rer',MAIL_RECIPIENTS:'owner',MAIL_FROM:'support@example.test',
  MAIL_RELAY_URL:relay,MAIL_API_KEY:relayKey,RER_DEPLOY_FINGERPRINT:fingerprint,RER_VERSION:{id:versionId},
 }})
 let passed=false
 try{
  const {call}=client(runtime.origin)
  const post=(path,body,options={})=>call(path,{...options,body,headers:{Origin:origin,...options.headers}})
  const proofHeaders={'rer-mail-proof':MAIL_PROOF_PROTOCOL}
  const proof=async()=>{
   const nonce=randomBytes(32).toString('base64url'),expiresAt=Date.now()+45_000
   const signature=await mailProofSignature(secret,{origin,fingerprint,versionId,nonce,expiresAt})
   const {data}=await post(MAIL_PROOF_PATH,{nonce,expiresAt,signature},{headers:proofHeaders,status:200})
   return {nonce,data}
  }

  await post('/auth/bootstrap',{token:setupToken},{status:303})
  const capability=await call(MAIL_PROOF_PATH,{method:'HEAD',headers:proofHeaders,status:200})
  assert.equal(capability.headers.get('rer-mail-proof-availability'),'available')
  assert.equal((await proof()).data.status,'unverified','bootstrap alone does not prove the owner mailbox')
  assert.equal((await recordedMail(runtime.directory)).length,0)

  await post('/api/identity/magic-link',{email:owner},{status:202})
  const deadline=Date.now()+10_000
  let deliveries=await recordedMail(runtime.directory)
  while(!deliveries.length&&Date.now()<deadline){
   await delay(50)
   deliveries=await recordedMail(runtime.directory)
  }
  assert.equal(deliveries.length,1,'one sign-in email reaches the recording relay')
  const [signIn]=deliveries
  assert.equal(signIn.accepted,true)
  assert.equal(signIn.message.to,owner)
  const deliveredUrl=signIn.message.text.match(/https?:\/\/\S+/)?.[0]
  assert.ok(deliveredUrl,'the relay received a sign-in link')
  const link=new URL(deliveredUrl)
  assert.equal(link.origin,origin)
  assert.equal(link.pathname,'/login/magic')
  const token=new URLSearchParams(link.hash.slice(1)).get('token')
  assert.ok(token,'the delivered link contains the sign-in token')

  assert.equal((await proof()).data.status,'unverified','delivery without consumption does not prove the mailbox')
  assert.equal((await recordedMail(runtime.directory)).length,1,'no proof email before the owner consumes the link')

  const entered=await post('/api/identity/magic-link/consume',{token},{status:200})
  assert.equal(entered.data.signedIn,true)
  const cookie=entered.headers.get('set-cookie')?.split(';')[0]
  assert.ok(cookie,'the consumed link issues a native session')
  const headers={Cookie:cookie}
  const {data:session}=await call('/api/identity/session',{headers,status:200})
  assert.equal(session.role,'owner')
  const {data:{data:profile}}=await call('/api/management/profile',{headers,status:200})
  assert.equal(profile.email,owner)

  const {nonce,data}=await proof()
  assert.equal(data.status,'accepted','consuming a delivered owner link enables managed mail proof')
  assert.equal(data.mode,'rer')
  deliveries=await recordedMail(runtime.directory)
  assert.equal(deliveries.length,2,'one proof email follows the sign-in email')
  const [,sentProof]=deliveries
  assert.equal(sentProof.accepted,true)
  assert.equal(sentProof.message.to,owner)
  assert.equal(sentProof.message.messageKey,`rer-mail-proof:${nonce}`)
  assert.equal(data.providerMessageId,sentProof.messageId)
  passed=true
 }finally{await runtime.close(passed)}
}

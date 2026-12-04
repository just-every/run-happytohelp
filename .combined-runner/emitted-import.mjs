import assert from 'node:assert/strict'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {randomUUID, randomBytes, webcrypto} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {createRuntime} from './tests/helpers/emitted-runtime.mjs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {DatabaseSync} from 'node:sqlite'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {findDatabase} from './tests/helpers/upgrade-snapshot.mjs'
import {ticket,tickets,person,digest} from './aggregate-fixture.mjs'
const exec = promisify(execFile)
import {accessToken, autonomousPolicy, policyEnvelope, signJws, seconds} from './src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const socket = createServer().listen(0,'127.0.0.1')
await once(socket,'listening')
const {port} = socket.address()
await new Promise(resolve => socket.close(resolve))
const origin = 'http://127.0.0.1:'+port
const issuer = 'https://business.example.test'
const kid = randomUUID(), installationId = randomUUID(), sub = randomUUID()
const email = 'morgan@northstar.example.test'
const setupToken = randomUUID()
const business = 'northstar-outfitters'
const pair = await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
const publicKeys = {[kid]:await webcrypto.subtle.exportKey('jwk',pair.publicKey)}
const runtime = await createRuntime({port,queueConsumers:true,vars:{
 APP_ORIGIN:origin,H2H_SETUP_TOKEN:setupToken,H2H_SETUP_OWNER_EMAIL:email,RER_INSTALLATION_ID:installationId,
 RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_APP_ORIGIN:origin,
 RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(publicKeys),
 RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installationId,email,keys:publicKeys}),
 INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64'),
 EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend-local',EMAIL_FROM:'support@northstar.example.test',
 RER_IMPORT_DOOR:'on', RER_MANAGEMENT_ORIGIN:issuer,
},outboundFixture:new URL('./outbound-recorder.mjs',import.meta.url).href})
const folder = await mkdtemp(join(tmpdir(),'hth-ticket-source-'))
let db,passed=false
try {
 const api = async (path,{body,token,status=200,headers={},method=body===undefined?'GET':'POST'}={}) => {
  const result = await fetch(origin+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)})
  assert.equal(result.status,status,path)
  return result.json()
 }
 const owner = await api('/api/identity/bootstrap',{body:{setupToken,email,password:randomBytes(30).toString('base64url'),allowedOrigin:'https://store.example.test',ownerName:'Morgan Lee'},status:201})
 const project = owner.projectId
 const iat = seconds()
 const settings = await signJws(pair.privateKey,kid,'rer-business-settings+jwt',{v:1,iss:issuer,aud:origin,sub:installationId,business,email,owner_id:sub,jti:randomUUID(),iat,exp:iat+300,rev:1,values:{},logo:null,team:null})
 await api('/api/rer/business-settings',{body:{settings}})
 const context = {origin,signer:{issuer,installationId,kid,privateKey:pair.privateKey},person:{email,sub},
  agentId:randomUUID(),business,consent:randomUUID(),revision:0,seq:0,surface:JSON.parse(await readFile('agent-surface.json','utf8'))}
 const policy=await policyEnvelope(context,autonomousPolicy())
 await api('/api/rer/agent-policy',{body:{policy:policy.policy}})
 const credential = await accessToken(context,{act:{sub:context.agentId,name:'Northstar support agent',specialist:context.surface.specialist}})
 const tokenPath=join(folder,'agent.jwt')
 await writeFile(tokenPath,credential,{mode:0o600})
 const env={...process.env,H2H_AGENT_TOKEN_FILE:tokenPath,H2H_AGENT_ORIGIN:origin}
 const cli=async(action,...args)=>{
   const {stdout}=await exec('pnpm',['--silent','run','move-in','--vendor','zendesk',action,...args],{env,maxBuffer:12*1024*1024})
   return JSON.parse(stdout)
 }
 db=new DatabaseSync(await findDatabase(join(runtime.directory,'state/v3/d1')),{readOnly:true})
 const count=table=>db.prepare('SELECT COUNT(*) AS n FROM '+table).get().n
 const effects=()=>Object.fromEntries(['email_deliveries','conversation_outbox','workflow_notifications','notification_triggers','ai_generations'].map(table=>[table,count(table)]))
 const outbound=()=>(runtime.logs.match(/OUTBOUND_ATTEMPT/g)??[]).length
 const setupEffects=effects(),setupOutbound=outbound()
 console.log(JSON.stringify({phase:'after synthetic installation bootstrap',effects:setupEffects,outbound:setupOutbound}))
 const retainedRows=()=>Object.fromEntries(['contacts','conversations','messages','media','move_in_attachment_bytes','move_in_conversations','move_in_message_sources'].map(table=>[table,db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all()]))
 const fileBytes=Buffer.from('Synthetic packing slip. '.repeat(50))
 assert.equal(fileBytes.length,1200)
 async function pack(rows,name,bound){
   await writeFile(join(folder,'people.json'),JSON.stringify({users:rows.map(t=>person(t.requester_id))}))
   await writeFile(join(folder,'tickets.json'),JSON.stringify({tickets:rows}))
   const manifest={format:'happytohelp-zendesk-offline-v1',files:[{kind:'user',path:'people.json'},{kind:'ticket',path:'tickets.json'}]}
   if(bound){
     await writeFile(join(folder,'packing-slip.txt'),fileBytes)
     manifest.attachments=[{ticket_id:7806,comment_id:780600,attachment_id:6201,path:'packing-slip.txt',size:fileBytes.length,sha256:digest(fileBytes)}]
   }
   const path=join(folder,name+'.json'),out=join(folder,name+'.ndjson')
   await writeFile(path,JSON.stringify(manifest))
   const {stdout}=await exec(process.execPath,['scripts/pack-zendesk-offline.mjs',path],{maxBuffer:3*1024*1024})
   assert.ok(!stdout.includes('synthetic-download.invalid'))
   await writeFile(out,stdout)
   return out
 }
 async function apply(path,mode){
   const review=await cli('review',path)
   assert.equal(review.counts.rejected,0)
   if(mode==='metadata'){
     assert.ok(review.unmapped.some(item=>item.sourceId==='7806'&&item.reasons.includes('attachments_metadata_retained_bytes_not_imported:6201')))
   }
   const result=await cli('apply',review.planId,review.fingerprint)
   assert.equal(result.job.state,'completed')
   assert.equal((await cli('status',review.planId)).job.state,'completed')
   return review
 }
 await api('/api/management/projects/'+project+'/contacts',{token:owner.token,body:{name:'Retained native contact',email:'unrelated@example.test'},status:201})
 // The existing installation moved its earlier tickets through the native owner route.
 const nativePath='/api/move-in/projects/'+project+'/imports'
 const earlierBody=await readFile(await pack([ticket(6101,1)],'earlier',false))
 const uploaded=await fetch(origin+nativePath+'?vendor=zendesk',{method:'POST',headers:{Authorization:'Bearer '+owner.token,'X-Import-Filename':'prior.ndjson'},body:earlierBody})
 assert.ok(uploaded.ok,'owner uploaded earlier history')
 const priorPath=nativePath+'/'+(await uploaded.json()).data.id
 async function waitFor(state){
   const deadline=Date.now()+90000
   while(Date.now()<deadline){
     const run=(await api(priorPath,{token:owner.token})).data
     assert.equal(run.error,null)
     if(run.state===state)return run
     await new Promise(resolve=>setTimeout(resolve,300))
   }
   throw Error('earlier native import did not reach '+state)
 }
 const earlier=await waitFor('ready')
 const approved=await fetch(origin+priorPath+'/apply',{method:'POST',headers:{Authorization:'Bearer '+owner.token,'Content-Type':'application/json'},body:JSON.stringify({fingerprint:earlier.plan.fingerprint})})
 assert.ok(approved.ok)
 await waitFor('completed')
 const baseline=retainedRows()
 for(const bound of [false,true]){
   const rows=structuredClone(tickets)
   rows.at(-1).comments[0].attachments[0].mapped_content_url='https://synthetic-download.invalid/packing-slip'
   const path=await pack(rows,'seven-'+bound,bound)
   const review=await apply(path,bound?'supplied':'metadata')
   assert.equal(count('conversations')-baseline.conversations.length,7)
   assert.equal(count('messages')-baseline.messages.length,102)
   const got=db.prepare('SELECT s.source_id,m.content FROM move_in_message_sources s JOIN messages m ON m.id=s.message_id ORDER BY s.source_id').all()
   const byId=new Map(got.map(row=>[String(row.source_id),row.content]))
   for(const t of rows)for(const c of t.comments)assert.equal(digest(byId.get(String(c.id))),digest(c.plain_body))
   const media=db.prepare('SELECT * FROM media WHERE filename=?').all('packing-slip.txt')
   assert.equal(media.length,Number(bound))
   let download
   if(bound){
     const file=media[0]
     assert.equal(db.prepare('SELECT source_id FROM move_in_message_sources WHERE message_id=?').get(file.message_id).source_id,'780600')
     download=origin+'/api/conversations/'+file.conversation_id+'/media/'+file.id
     const reply=await fetch(download,{headers:{Authorization:'Bearer '+owner.token}})
     assert.equal(reply.status,200)
     assert.deepEqual(Buffer.from(await reply.arrayBuffer()),fileBytes)
   }
   assert.equal((await cli('undo',review.planId)).job.state,'undone')
   assert.deepEqual(retainedRows(),baseline)
   if(download)assert.equal((await fetch(download,{headers:{Authorization:'Bearer '+owner.token}})).status,404)
   assert.deepEqual(effects(),setupEffects,'import must create no delivery or notification')
   assert.equal(outbound(),setupOutbound,'import must make no outbound request')
   console.log(JSON.stringify({attachment:bound?'supplied':'metadata',bytes:bound?fileBytes.length:0,readback:bound?digest(fileBytes):'metadata omission read back',tickets:7,comments:102,earlierHistoryAndNativeContactRetained:true,undo:'undone',importOutbound:outbound()-setupOutbound}))
 }
 passed=true
}finally{db?.close();await runtime.close(passed);await rm(folder,{recursive:true,force:true})}

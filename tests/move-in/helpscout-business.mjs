import assert from 'node:assert/strict'
import {createHash, randomUUID, webcrypto} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {performance} from 'node:perf_hooks'
import {nativeHarness} from './harness.mjs'

export const helpScoutExport = new URL('../fixtures/helpscout-move-in/juniper-field-supply.jsonl', import.meta.url)
const origin = 'https://app.example'
const issuer = 'https://business.example.test'
const installationId = 'juniper-field-supply'
const email = 'mara.kovac@example.com'
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const json = body => ({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
const tally = (input, carried) => ({in:input,carried,reportedNotCarried:input-carried})
export const helpScoutCounts = {
 customers:tally(64,62),companies:tally(2,2),staff:tally(14,0),conversations:tally(128,124),tags:tally(6,6),
 collections:tally(1,1),categories:tally(2,2),articles:tally(13,12),articleDraftVersions:tally(0,0),
 publicThreads:tally(256,248),privateNotes:tally(128,124),otherThreads:tally(3,0),attachments:tally(2,0)
}

export async function withHelpScoutDoor(check){
 const keys = await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
 const publicKey = await webcrypto.subtle.exportKey('jwk',keys.publicKey)
 const setupToken = randomUUID()
 const h = await nativeHarness({fresh:true,bindings:{
  APP_ORIGIN:origin, OWNER_EMAIL:email, H2H_SETUP_TOKEN:setupToken, RER_IMPORT_DOOR:'on',
  RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installationId,
  RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify({current:publicKey})
 }})
 try{
  const owner = await h.call('/api/identity/bootstrap',json({email,setupToken,name:'Juniper Field Supply',ownerName:'Mara Kovač',allowedOrigin:origin,password:randomUUID()}))
  h.rememberSession('owner',owner.token)
  const project = owner.projectId
  async function call(action, body, claims={}, namespace='helpscout',suffix=''){
   const iat = Math.floor(Date.now()/1000)
   const header = {alg:'ES256',typ:'rer-import-grant+jwt',kid:'current'}
   const payload = {v:1,iss:issuer,aud:origin,installationId,email,jti:randomUUID(),iat,exp:iat+300,
    action,namespace,maxBytes:2*1024*1024,maxChunks:32,maxRecords:5000,...claims}
   const signed = Buffer.from(JSON.stringify(header)).toString('base64url')+'.'+Buffer.from(JSON.stringify(payload)).toString('base64url')
   const signature = await webcrypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,Buffer.from(signed))
   return h.raw('/api/rer/import/'+action+suffix,{...json(body),headers:{'Content-Type':'application/json',Authorization:'Bearer '+signed+'.'+Buffer.from(signature).toString('base64url')}})
  }
  async function ok(action,body,claims){
   const {response,data} = await call(action,body,claims)
   assert.ok(response.ok,JSON.stringify({action,status:response.status,error:data?.error}))
   assert.equal(response.headers.get('X-Test-Widget-Effects'),'0')
   return data
  }
  async function upload(bytes){
   const chunkSize = 65536
   const totalChunks = Math.ceil(bytes.length/chunkSize)
   const bundleSha256 = digest(bytes)
   let uploadId
   for(let index=0;index<totalChunks;index++){
    const chunk=bytes.subarray(index*chunkSize,(index+1)*chunkSize)
    const uploaded=await ok('uploads',{...(uploadId?{uploadId}:{}),name:'juniper-field-supply.jsonl',totalBytes:bytes.length,totalChunks,
      index,bundleSha256,chunkSha256:digest(chunk),base64:chunk.toString('base64')})
    uploadId=uploaded.uploadId
   }
   assert.equal((await ok('uploads',{uploadId})).complete,true)
   return {uploadId}
  }
  await check({h,project,call,ok,upload})
 }finally{
  await h.close()
 }
}

export async function helpScoutBusinessJourney(){
 const bytes = await readFile(helpScoutExport)
 await withHelpScoutDoor(async ({h,project,call,ok,upload})=>{
  const management = '/api/management/projects/'+project
  const dashboard = '/api/dashboard/projects/'+project
  const start = performance.now()
  const outbound = h.outbound, queued = h.queued.length
  const nativeCounts = async () => Object.fromEntries(await Promise.all([
   'contacts','companies','contact_companies','conversations','messages','move_in_notes','workspace_tags','knowledge_categories','knowledge_articles','memberships'
  ].map(async table=>[table,(await h.db.prepare('SELECT count(*) n FROM '+table+' WHERE project_id=?').bind(project).first()).n])))
  const initial = await nativeCounts()
  const uploaded = await upload(bytes)
  const uploadedAt = performance.now()
  const plan = await ok('plan',uploaded)
  const plannedAt = performance.now()
  assert.deepEqual(plan.entities.counts,helpScoutCounts)
  assert.equal(plan.counts.duplicates,1)
  assert.deepEqual(await nativeCounts(),initial)
  assert.equal((await call('status',{planId:plan.planId},{},'zendesk')).response.status,404)
  const approval = {fingerprint:plan.fingerprint,approvalRecordId:'juniper-review',approvedAt:new Date().toISOString()}
  const reviewed = {planId:plan.planId,reviewedFingerprint:plan.fingerprint}
  assert.equal((await call('apply',{...reviewed,reviewedFingerprint:'0'.repeat(64)},approval)).response.status,403)
  let job
  for(let i=0;i<80;i++){
   job = (await ok('apply',reviewed,approval)).job
   if(job.state==='completed')break
   assert.ok(['queued','applying'].includes(job.state),JSON.stringify({state:job.state,error:job.error}))
  }
  assert.equal(job.state,'completed')
  const appliedAt = performance.now()
  const receipt = await ok('reconcile',{planId:plan.planId})
  assert.equal(receipt.ok,true)
  assert.deepEqual(receipt.entities,plan.entities)
  const reconciledAt = performance.now()
  const after = await nativeCounts()
  assert.deepEqual(after,{contacts:62,companies:2,contact_companies:62,conversations:124,messages:248,move_in_notes:124,workspace_tags:6,knowledge_categories:3,knowledge_articles:12,memberships:1})
  assert.equal(receipt.entities.omissions.length,38)
  assert.deepEqual(receipt.entities.omissions.filter(row=>row.entity==='attachments').map(row=>row.sourceId).sort(),['8000:80001:46001','8001:80012:46002'])
  assert.deepEqual(receipt.entities.omissions.filter(row=>row.entity==='articles'),
   [{entity:'articles',sourceId:'671670000000000000000299',reason:'article_detail_not_in_export'}])
  assert.ok(receipt.entities.omissions.some(row=>row.entity==='staff'&&row.sourceId==='3013'&&row.reason==='staff_roster_does_not_establish_native_sign_in_authority'))
  assert.deepEqual(receipt.entities.omissions.filter(row=>row.entity==='customers').map(row=>row.reason),['duplicate_source_email','duplicate_source_email'])
  // Ignore D1's write counter and the custody/nonce rows that acknowledge the repeat.
  const nativeState = async () => Object.fromEntries(Object.entries(await h.snapshot())
   .filter(([name])=>!['_cf_METADATA','ik_door_grants','ik_door_uploads','ik_door_chunks'].includes(name))
   .map(([name,rows])=>[name,digest(JSON.stringify(rows))]))
  const snapshot = await nativeState()
  assert.equal((await ok('plan',await upload(bytes))).planId,plan.planId)
  assert.equal((await ok('apply',reviewed,approval)).job.state,'completed')
  assert.deepEqual(await nativeState(),snapshot)
  assert.equal(h.outbound,outbound)
  assert.equal(h.queued.length,queued)
  const replayedAt = performance.now()

  const sources=(await h.db.prepare("SELECT source_id,conversation_id FROM move_in_conversations WHERE project_id=? AND source_id IN ('8000','8001','8002','8003','8004') ORDER BY source_id").bind(project).all()).results
  const responses=bytes.toString().trim().split('\n').map(JSON.parse)
  const sourceConversations=responses.flatMap(response=>response._embedded?.conversations??[])
  for(const {source_id,conversation_id} of sources){
   const source=sourceConversations.find(row=>String(row.id)===source_id)
   const detail=(await h.call(dashboard+'/conversations/'+conversation_id)).data
   assert.equal(detail.imported.subject,source.subject)
   assert.equal(detail.imported.source_state,source.status)
   assert.equal(detail.imported.source_channel,source.type)
   assert.equal(detail.status_category,{active:'open',pending:'pending',closed:'solved',spam:'solved'}[source.status])
   assert.equal(detail.assigned_to,null)
   assert.deepEqual(detail.tags.map(tag=>tag.name),source.tags.map(tag=>tag.tag))
   assert.equal(Date.parse(detail.created_at),Date.parse(source.createdAt))
   const buckets=(await h.call(dashboard+'/conversations/'+conversation_id+'/buckets')).data
   const messages=buckets.flatMap(bucket=>bucket.messages), notes=buckets.flatMap(bucket=>bucket.events).filter(event=>event.type==='INTERNAL_NOTE')
   const threads=responses.filter(response=>new URL(response._links?.self?.href??origin).pathname==='/v2/conversations/'+source_id+'/threads').slice(0,source_id==='8000'?2:1).flatMap(page=>page._embedded.threads)
   const customer=threads.find(row=>row.type==='customer')
   const reply=threads.find(row=>row.id===source.id*10+3)
   const note=threads.find(row=>row.type==='note')
   assert.equal(messages.length,2)
   assert.equal(messages[0].content,customer.body)
   assert.equal(messages[0].source_author.name,customer.createdBy.first+' '+customer.createdBy.last)
   assert.equal(messages[1].content,'Hello! **We checked the order.** See [dispatch details](https://example.com/dispatch).')
   assert.equal(messages[1].source_author.name,reply.createdBy.first+' '+reply.createdBy.last)
   assert.deepEqual(messages.map(message=>Date.parse(message.created_at)),[Date.parse(customer.createdAt),Date.parse(reply.createdAt)])
   assert.equal(notes.length,1)
   assert.equal(notes[0].content,note.body)
   assert.equal(Date.parse(notes[0].created_at),Date.parse(note.createdAt))
   const requester=(await h.call(management+'/contacts/'+detail.contact_id)).data
   assert.equal(requester.name,source.primaryCustomer.first+' '+source.primaryCustomer.last)
   assert.equal(requester.email,source.primaryCustomer.email)
   await h.contactSession('visitor',project,detail.contact_id)
   const publicThread=await h.call('/api/conversations/'+conversation_id+'/messages',{actor:'visitor'})
   assert.deepEqual(publicThread.messages.map(message=>message.content),messages.map(message=>message.content))
   assert.deepEqual(publicThread.messages.map(message=>new Date(message.created_at).getTime()),[Date.parse(customer.createdAt),Date.parse(reply.createdAt)])
   assert.equal((await h.raw(dashboard+'/conversations/'+conversation_id+'/buckets',{actor:'visitor'})).response.status,403)
   assert.doesNotMatch(JSON.stringify(publicThread),/Private warehouse note|Unsent quote|Removed by the support team|This message bounced/)
  }
  assert.equal(sources.length,5)
  const articles=await h.call('/api/knowledge/public/'+project+'/articles')
  assert.equal(articles.length,10)
  const guide=articles.find(row=>row.title==='返品と返金 — Returns guide')
  assert.ok(guide)
  const article=await h.call('/api/knowledge/public/'+project+'/articles/'+guide.slug)
  assert.match(JSON.stringify(article),/https:\/\/example\.com\/returns/)
  const draftSlugs=(await h.db.prepare("SELECT slug FROM knowledge_articles WHERE project_id=? AND status='draft' ORDER BY slug").bind(project).all()).results
  assert.equal(draftSlugs.length,2)
  for(const {slug} of draftSlugs)assert.equal((await h.raw('/api/knowledge/public/'+project+'/articles/'+slug)).response.status,404)
  // Erasure withdraws the signed-door snapshot, and original and corrected
  // uploads containing the deleted identity are fenced.
  const firstContact=await h.db.prepare("SELECT id FROM contacts WHERE project_id=? AND external_id='import:helpscout:2000'").bind(project).first()
  await h.call(management+'/contacts/'+firstContact.id+'/erase',json({}))
  assert.equal((await call('reconcile',{planId:plan.planId})).response.status,410)
  const erased=await call('plan',await upload(bytes))
  assert.equal(erased.response.status,409)
  assert.equal(erased.data.error,'source_erased')
  console.log('HELPSCOUT_REHEARSAL '+JSON.stringify({counts:receipt.entities.counts,timingMs:{
   upload:Math.round(uploadedAt-start),preview:Math.round(plannedAt-uploadedAt),apply:Math.round(appliedAt-plannedAt),
   reconcile:Math.round(reconciledAt-appliedAt),repeat:Math.round(replayedAt-reconciledAt)
  },outbound:h.outbound-outbound}))
 })
}

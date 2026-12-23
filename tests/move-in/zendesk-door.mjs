import {withDoorFields,doorFieldVisibility} from './door-field-visibility.mjs'
import assert from 'node:assert/strict'
import {webcrypto,randomUUID,createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {nativeHarness} from './harness.mjs'
import {generateDoorZendesk} from './generator.mjs'
import {customer as helpScoutCustomer} from './helpscout-fixtures.mjs'
import {contact as freshdeskContact,agent as freshdeskAgent,ticket as freshdeskTicket} from './freshdesk-fixtures.mjs'
import {accessToken,autonomousPolicy,policyEnvelope,signJws,seconds} from '../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
const origin='https://app.example',issuer='https://business.example.test',installation='synthetic-hh-installation',email='synthetic-hh-owner@example.test',password='synthetic-hh-password-12345'
const json=body=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const actions=['uploads','plan','apply','status','reconcile','undo','cancel','archive','restore-check']
/** Public-door proof carried by the existing Zendesk offline journey. The signer
 * is test-only; product code never gains signing keys or mock grant behavior. */
export async function zendeskDoorJourney(){
 const keys=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']),jwk=await webcrypto.subtle.exportKey('jwk',keys.publicKey),ring={current:jwk,revoked:jwk}
 const bindings={APP_ORIGIN:origin,OWNER_EMAIL:email,H2H_SETUP_TOKEN:'synthetic-hh-setup-token',RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installation,RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(ring),RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installation,email,keys:ring}),INTEGRATION_ENCRYPTION_KEY:randomUUID(),RER_IMPORT_DOOR:'on',RER_INSTALLATION_ID:installation,RER_MANAGEMENT_ORIGIN:issuer,INBOUND_EMAIL_TOKEN:'synthetic-hh-gateway'}
 async function grant(action,changes={},kid='current',signer=keys.privateKey){
  const now=Math.floor(Date.now()/1000),header=Buffer.from(JSON.stringify({alg:'ES256',typ:'rer-import-grant+jwt',kid})).toString('base64url'),body=Buffer.from(JSON.stringify({v:1,iss:issuer,aud:origin,installationId:installation,email,jti:randomUUID(),iat:now,exp:now+300,action,namespace:'zendesk',maxBytes:2*1024*1024,maxChunks:32,maxRecords:5000,...changes})).toString('base64url'),signed=header+'.'+body
  return signed+'.'+Buffer.from(await webcrypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},signer,Buffer.from(signed))).toString('base64url')
 }
 const network=async request=>{assert.equal(new URL(request.url).hostname,'api.sendgrid.com');return new Response(null,{status:202})}
 const fixture=withDoorFields(generateDoorZendesk());assert.ok(fixture.byKind.ticket>300);assert.ok(fixture.archived.length>=30);assert.ok(Buffer.byteLength(fixture.body)<2*1024*1024);for(const record of fixture.records)if(record.ticket)for(const comment of record.ticket.comments)assert.ok(!comment.body.includes(String(record.ticket.id)),'source-id search cannot pass through matching message prose')
 async function closed(h){for(const action of actions){const r=await h.raw('/api/rer/import/'+action,{...json({}),headers:{'Content-Type':'application/json',Authorization:'Bearer '+await grant(action)}});assert.equal(r.response.status,404);assert.equal(h.lastWrites,0)}}
 // Before claim, and without exactly "on", every grant door stays closed.
 for(const flag of [undefined,'off','ON']){
  const h=await nativeHarness({fresh:true,bindings:{...bindings,RER_IMPORT_DOOR:flag??''},network})
  try{await closed(h);const claim=await h.raw('/auth/bootstrap',json({token:bindings.H2H_SETUP_TOKEN}));assert.equal(claim.response.status,303);await closed(h);assert.equal((await h.raw('/auth/bootstrap',json({}))).response.status,409);await closed(h)}finally{await h.close()}
 }
 for(const mismatch of [{RER_OWNER_CLAIM_PUBLIC_KEYS:'{}'},{RER_OWNER_CLAIM_ISSUER:'invalid'},{RER_INSTALLATION_ID:'synthetic-hh-conflicting'},{RER_MANAGEMENT_ORIGIN:'https://wrong.example.test'},{RER_DEMO:'1'}]){
  const invalid=await nativeHarness({fresh:true,bindings:{...bindings,...mismatch},network})
  try{await closed(invalid);assert.equal((await invalid.raw('/auth/bootstrap',json({token:bindings.H2H_SETUP_TOKEN}))).response.status,303);await closed(invalid)}finally{await invalid.close()}
 }
 const h=await nativeHarness({fresh:true,bindings,network})
 try{
  await closed(h)
  // The password bootstrap shares createNativeOwner with the hosted claim and
  // gives this test a real recent native proof for destructive erasure later.
  const owner=await h.call('/api/identity/bootstrap',json({email,password,allowedOrigin:'https://synthetic-hh.example.test',setupToken:bindings.H2H_SETUP_TOKEN}))
  h.rememberSession('owner',owner.token);const project=owner.projectId,root=`/api/move-in/projects/${project}/imports`,management=`/api/management/projects/${project}`,dashboard=`/api/dashboard/projects/${project}`,setting=`/api/move-in/projects/${project}/business-imports`
  assert.equal((await h.call(setting)).enabled,true)
  assert.equal((await h.raw('/auth/bootstrap',json({}))).response.status,409)
  const second=(await h.call('/api/management/projects',json({name:'synthetic-hh-second',allowedOrigin:'https://synthetic-hh-second.example.test'}))).id
  for(const role of ['admin','operator']){
   const address=`synthetic-hh-${role}@example.test`,invite=(await h.call(management+'/agents',json({email:address,role}))).data,token=new URLSearchParams(new URL(invite.invitationUrl).hash.slice(1)).get('token')||new URL(invite.invitationUrl).searchParams.get('token')
   await h.call('/api/identity/accept-token',json({token,password,name:`synthetic-hh-${role}`}))
   const login=await h.call('/api/identity/login',json({email:address,password,projectId:project}));h.rememberSession(role,login.token)
   for(const request of [{actor:role},{...json({enabled:true}),actor:role}])assert.equal((await h.raw(setting,request)).response.status,403)
  }
  const call=async(action,body,extra={},kid='current')=>h.raw('/api/rer/import/'+action,{...json(body),headers:{'Content-Type':'application/json',Authorization:'Bearer '+await grant(action,extra,kid)}})
  const ok=async(action,body,extra={})=>{const result=await call(action,body,extra);assert.ok(result.response.ok,JSON.stringify(result.data));assert.equal(result.response.headers.get('X-Test-Widget-Effects'),'0');return result.data}
  const snapshot=async()=>({contacts:(await h.call(management+'/contacts?limit=200')).data,companies:(await h.call(management+'/companies')).companies,articles:await h.call(`/api/knowledge/${project}/articles`),tickets:await h.call(dashboard+'/conversations?view=all')})
  const initial=await snapshot(),outbound=h.outbound,queued=h.queued.length
  // Forgery, expiry, replay, action/owner/installation bindings and revocations.
  const foreign=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
  for(const [changes,action,signer] of [[{},'uploads',foreign.privateKey],[{iat:1,exp:2},'uploads'],[{installationId:'synthetic-hh-other'},'uploads'],[{email:'synthetic-hh-other@example.test'},'uploads'],[{},'plan']]){
   const token=await grant(action,changes,'current',signer),r=await h.raw('/api/rer/import/uploads',{...json({}),headers:{'Content-Type':'application/json',Authorization:'Bearer '+token}});assert.equal(r.response.status,403);assert.equal(h.lastWrites,0)
  }
  const unknown=await call('uploads',{}, {namespace:'intercom'});assert.equal(unknown.response.status,403);assert.equal(unknown.data.error,'unknown_import_source');assert.equal(h.lastWrites,0)
  await h.call(setting,json({enabled:true,revokedKids:['revoked']}))
  assert.equal((await call('uploads',{}, {},'revoked')).response.status,403)
  async function upload(body=fixture.body){
   const bytes=Buffer.from(body),bundleSha256=sha(bytes),totalChunks=Math.ceil(bytes.length/65536);let uploadId
   for(let index=0;index<totalChunks;index++){const chunk=bytes.subarray(index*65536,(index+1)*65536),result=await ok('uploads',{...(uploadId?{uploadId}:{}),name:'synthetic-hh-door.ndjson',bundleSha256,totalBytes:bytes.length,totalChunks,index,chunkSha256:sha(chunk),base64:chunk.toString('base64')});uploadId=result.uploadId}
   const inventory=await ok('uploads',{uploadId});assert.equal(inventory.complete,true)
   return {uploadId,bundleSha256}
  }
  const uploaded=await upload();let preview=await ok('plan',{uploadId:uploaded.uploadId})
  assert.match(preview.fingerprint,/^[a-f0-9]{64}$/);assert.equal(preview.bundleSha256,uploaded.bundleSha256);assert.deepEqual(preview.counts.byKind,fixture.byKind);assert.equal(preview.counts.rejected,0)
  for(const field of ['input','unique','duplicates','mapped','unmapped','rejected','effects'])assert.ok(Number.isInteger(preview.counts[field]))
  assert.equal(preview.counts.input,preview.counts.unique+preview.counts.duplicates);assert.ok(preview.counts.effects>0)
  const held=preview.unmapped.filter(row=>row.kind==='article');assert.deepEqual(held.map(row=>row.sourceId).sort(),['60003','60004']);for(const row of held){assert.match(row.reason,/restricted_article_held_back/);assert.deepEqual(Object.keys(row).sort(),['kind','reason','sourceId'])}
  const repeated=await ok('plan',{uploadId:uploaded.uploadId});assert.equal(repeated.planId,preview.planId);assert.equal(repeated.fingerprint,preview.fingerprint)
  assert.deepEqual(await snapshot(),initial);assert.equal(h.outbound,outbound)
  const replay=await grant('status'),request={...json({planId:preview.planId}),headers:{'Content-Type':'application/json',Authorization:'Bearer '+replay}}
  assert.equal((await h.raw('/api/rer/import/status',request)).response.status,200);assert.equal((await h.raw('/api/rer/import/status',request)).response.status,403)
  const approval={fingerprint:preview.fingerprint,approvalRecordId:'synthetic-hh-agent-policy-approval',approvedAt:new Date().toISOString()}
  assert.equal((await call('apply',{planId:preview.planId,reviewedFingerprint:'0'.repeat(64)},approval)).response.status,403);assert.deepEqual(await snapshot(),initial)
  async function apply(plan=preview){let job;for(let count=0;count<100;count++){job=(await ok('apply',{planId:plan.planId,reviewedFingerprint:plan.fingerprint},{...approval,fingerprint:plan.fingerprint})).job;if(job.state==='completed')return job;assert.ok(['queued','applying'].includes(job.state),JSON.stringify(job))}assert.fail('bounded apply never completed')}
  await apply()
  await doorFieldVisibility(h,project)
  const catchup=await call('plan',{uploadId:uploaded.uploadId,catchup:true});assert.equal(catchup.response.status,409);assert.equal(catchup.data.error,'happytohelp_catchup_requires_proposal')
  const status=await ok('status',{planId:preview.planId});assert.equal(status.job.state,'completed');assert.equal(status.approval.approval_id,approval.approvalRecordId);assert.equal(status.failureCode,null);assert.deepEqual(status.job.counts,preview.counts)
  const reconciled=await ok('reconcile',{planId:preview.planId});assert.equal(reconciled.ok,true);assert.equal(reconciled.fingerprint,preview.fingerprint);assert.deepEqual(reconciled.counts.byKind,preview.counts.byKind);assert.equal(reconciled.counts.present+reconciled.counts.explained,preview.summary.sourceRecords)
  for(const row of reconciled.sourceIds.filter(row=>row.status==='explained')){assert.deepEqual(Object.keys(row).sort(),['kind','reason','sourceId','status']);assert.ok(row.reason)}
  // Exact undo before any live customer session or native edit exists.
  for(let count=0;count<100;count++){const job=(await ok('undo',{planId:preview.planId})).job;if(job.state==='undone')break;assert.ok(count<99)}
  assert.deepEqual(await snapshot(),initial)
  for(const id of [fixture.archived[0],String(10000+fixture.byKind.ticket)])assert.deepEqual((await h.call(dashboard+'/conversations?q='+id)).data,[])
  preview=await ok('plan',{uploadId:uploaded.uploadId});approval.fingerprint=preview.fingerprint;await apply()
  const contacts=(await h.call(management+'/contacts?limit=200')).data,companies=(await h.call(management+'/companies')).companies,articles=await h.call(`/api/knowledge/${project}/articles`)
  assert.equal(contacts.length,12);assert.equal(companies.length,3);assert.equal(articles.length,2)
  let tickets=[];for(let page=1;;page++){const batch=(await h.call(dashboard+`/conversations?view=all&page=${page}`)).data;tickets.push(...batch);if(batch.length<30)break}assert.equal(tickets.length,fixture.byKind.ticket)
  console.log('DOOR_COUNTS '+JSON.stringify({sourceRecords:preview.summary.sourceRecords,plan:preview.counts,reconciled:reconciled.counts,native:{tickets:tickets.length,contacts:contacts.length,companies:companies.length,articles:articles.length}}))
  assert.equal((await h.call(management+'/agents')).data.filter(row=>!row.pending).length,3,'historical staff have no login/membership')
  const search=async(term,pid=project)=>(await h.call(`/api/dashboard/projects/${pid}/conversations?q=${encodeURIComponent(term)}`)).data
  for(const id of [fixture.archived[0],String(10000+fixture.byKind.ticket)])for(const term of [id,'#'+id]){const found=await search(term);assert.equal(found.length,1);const view=(await h.call(dashboard+'/conversations/'+found[0].id)).data;assert.equal(view.imported.vendor,'zendesk');assert.equal(view.imported.source_id??view.imported.sourceId,id);if(fixture.archived.includes(id))assert.equal(view.status_category,'closed');assert.deepEqual(await search(term,second),[]);assert.equal((await h.raw(`/api/dashboard/projects/${second}/conversations/${found[0].id}`)).response.status,404)}
  const thread=(await search('10002'))[0],detail=(await h.call(dashboard+'/conversations/'+thread.id)).data
  const buckets=(await h.call(dashboard+'/conversations/'+thread.id+'/buckets')).data,messages=buckets.flatMap(bucket=>bucket.messages),notes=buckets.flatMap(bucket=>bucket.events).filter(event=>event.type==='INTERNAL_NOTE')
  assert.equal(messages.length,2);assert.equal(notes.length,1);assert.equal(messages[0].source_author.role,'contact');assert.equal(messages[1].source_author.role,'operator');assert.ok(Date.parse(messages[0].created_at)<Date.parse(messages[1].created_at))
  const contact=contacts.find(row=>row.id===detail.contact_id||row.id===detail.requester_id);assert.ok(contact)
  await h.call(management+'/contacts/'+contact.id,{...json({name:'synthetic-hh-native-edit'}),method:'PUT'})
  const nativeConflict=await call('undo',{planId:preview.planId});assert.equal(nativeConflict.response.status,409);assert.equal((await h.call(management+'/contacts/'+contact.id)).data.name,'synthetic-hh-native-edit')
  const media=[...messages.flatMap(message=>message.media??[]),...notes.flatMap(note=>note.media??[])];assert.equal(media.length,2)
  for(const item of media){const got=await h.download(`/api/conversations/${thread.id}/media/${item.id}`);assert.equal(got.status,200);assert.match(got.bytes.toString(),/^synthetic-hh-(501|502) attachment$/)}
  await h.contactSession('visitor',project,contact.id)
  for(const item of messages.flatMap(message=>message.media??[]))assert.equal((await h.download(`/api/conversations/${thread.id}/media/${item.id}`,'visitor')).status,200)
  for(const item of notes.flatMap(note=>note.media??[]))assert.equal((await h.download(`/api/conversations/${thread.id}/media/${item.id}`,'visitor')).status,404)
  const publicThread=JSON.stringify(await h.call(`/api/conversations/${thread.id}/messages`,{actor:'visitor'}));assert.doesNotMatch(publicThread,/private note/);assert.equal((await h.raw(`/api/conversations/${thread.id}/imported-history`,{actor:'visitor'})).response.status,404)
  const published=await h.call(`/api/knowledge/public/${project}/articles`);assert.equal(published.length,1);assert.equal((await h.raw(`/api/knowledge/public/${project}/articles/${published[0].slug}`)).response.status,200)
  for(const query of ['synthetic-hh-60002','synthetic-hh-60003','synthetic-hh-60004']){assert.deepEqual(await h.call(`/api/knowledge/public/${project}/search?q=${query}`),[]);assert.equal((await h.raw(`/api/knowledge/${project}/search?q=${query}`,{actor:'visitor'})).response.status,403)}
  assert.equal((await h.call(dashboard+'/reports?period=7')).volume,0);assert.equal(h.outbound,outbound);assert.equal(h.queued.length,queued)
  // A second Move in authority sees real collisions and creates no duplicate.
  const conflicting=(await h.call(root+'?vendor=zendesk',{actor:'admin',method:'POST',headers:{'X-Import-Filename':'synthetic-hh-conflict.ndjson'},body:generateDoorZendesk(1).body+[{article:{id:60005,title:'synthetic-hh-60005',body:'synthetic-hh malformed audience',draft:false,user_segment_ids:'unknown',created_at:'2024-01-01T00:00:00Z',updated_at:'2024-01-01T00:00:00Z'}},{article:{id:60006,title:'synthetic-hh-60006',body:'synthetic-hh malformed draft',draft:'false',user_segment_id:9,created_at:'2024-01-01T00:00:00Z',updated_at:'2024-01-01T00:00:00Z'}}].map(JSON.stringify).join('\n')})).data
  // Only drain import work; the provisioner's unrelated website-read remains queued.
  while(h.queued.some(job=>job.type==='move-in')){const index=h.queued.findIndex(job=>job.type==='move-in');await h.step(h.queued.splice(index,1))}
  const conflict=(await h.call(root+'/'+conflicting.id,{actor:'admin'})).data;assert.ok(conflict.plan.counts.rejected>0);assert.equal(conflict.plan.decisions.find(row=>row.sourceId==='60005').rejection,'article_audience_unknown');assert.equal(conflict.plan.decisions.find(row=>row.sourceId==='60006').rejection,'article_publication_required')
  // Native inbound mail matches both old notification headers and subject tokens.
  await h.call(management+'/email-settings',{...json({from_name:'synthetic-hh-support',from_address:'support@example.test',inbound_address:'synthetic-hh-inbound@example.test',is_enabled:true}),method:'PUT'})
  for(const [index,evidence] of [[1,{headers:{'In-Reply-To':'<synthetic-hh-old@example.test>'}}],[2,{subject:'Re: [Ticket #10002]'}],[3,{subject:'Re: [A123-B123]'}]]){const received=await h.call('/api/integrations/email/inbound',{...json({messageId:`synthetic-hh-reply-${index}@example.test`,to:'synthetic-hh-inbound@example.test',from:contact.email,text:`synthetic-hh-new-reply-${index}`,...evidence}),headers:{'Content-Type':'application/json',Authorization:'Bearer synthetic-hh-gateway'}});assert.equal(received.conversationId,thread.id)}
  assert.equal((await h.call(dashboard+'/conversations?view=all')).meta.pagination.total,fixture.byKind.ticket)
  // A customer session is a live native reference and must block strict undo.
  const refused=await call('undo',{planId:preview.planId});assert.equal(refused.response.status,409)
  await h.call('/api/identity/session',{method:'DELETE',actor:'visitor'})
  // Revoke the contact session through the native erasure journey below; use a
  // separate untouched import for exact undo so no native reference is destroyed.
  assert.equal((await call('undo',{planId:preview.planId})).response.status,409)
  assert.equal((await h.call(management+'/contacts/'+contact.id)).data.name,'synthetic-hh-native-edit')
  await h.call(management+'/contacts/'+contact.id+'/erase',json({}));await doorFieldVisibility(h,project)
  for(const item of media)assert.equal((await h.download(`/api/conversations/${thread.id}/media/${item.id}`)).status,404)
  assert.equal((await h.raw(`/api/conversations/${thread.id}/imported-history`)).response.status,404)
  assert.doesNotMatch(JSON.stringify(await h.call(`/api/conversations/${thread.id}/messages`)),/historical reply|private note/)
  for(const body of [fixture.body,fixture.body.replace('synthetic-hh-10002','synthetic-hh-corrected')]){const replayed=await upload(body),refused=await call('plan',{uploadId:replayed.uploadId});assert.equal(refused.response.status,409);assert.equal(refused.data.error,'source_erased')}
  assert.equal((await call('reconcile',{planId:preview.planId})).response.status,410)
  await h.call(setting,json({enabled:false}));assert.equal((await h.call(setting)).enabled,false);await closed(h)
  await h.call('/api/identity/login',json({email,password,projectId:project}));assert.equal((await h.call(setting)).enabled,false)
  assert.equal((await h.raw('/auth/bootstrap',json({}))).response.status,409);assert.equal((await h.call(setting)).enabled,false)
  await h.call(setting,json({enabled:true}));await upload(generateDoorZendesk(1).body);await h.call(management,{method:'DELETE'});await closed(h)
  console.log('PROBE Zendesk grant door: first claim, privacy, 312 tickets, counts/search, grant fences, erasure and owner close asserted')
 }finally{await h.close()}
 // Dedicated hosted-claim public entry and an untouched exact-undo baseline.
 const clean=await nativeHarness({fresh:true,bindings,network})
 try{
  const claim=await clean.raw('/auth/bootstrap',json({token:bindings.H2H_SETUP_TOKEN}));assert.equal(claim.response.status,303)
  const token=claim.response.headers.get('Set-Cookie').match(/h2h_session=([^;]+)/)[1];clean.rememberSession('owner',token)
  const actor=await clean.call('/api/identity/session');assert.equal((await clean.call(`/api/move-in/projects/${actor.projectId}/business-imports`)).enabled,true)
  const repeatedPerson={user:{id:9801,role:'end-user',name:'Vale Reed',email:'vale.reed@example.org',created_at:'2025-11-01T12:00:00Z'}}
  const repeatBytes=[repeatedPerson,repeatedPerson].map(JSON.stringify).join('\n')
  const cleanCall=async(action,body)=>{
   const result=await clean.raw('/api/rer/import/'+action,{...json(body),headers:{'Content-Type':'application/json',Authorization:'Bearer '+await grant(action)}})
   assert.equal(result.response.ok,true,JSON.stringify(result.data))
   return result.data
  }
  const hash=sha(repeatBytes)
  const repeatUpload=await cleanCall('uploads',{name:'repeated.ndjson',bundleSha256:hash,totalBytes:Buffer.byteLength(repeatBytes),totalChunks:1,index:0,chunkSha256:hash,base64:Buffer.from(repeatBytes).toString('base64')})
  const repeatPlan=await cleanCall('plan',{uploadId:repeatUpload.uploadId})
  assert.equal(repeatPlan.counts.duplicates,1)
  assert.equal(repeatPlan.counts.rejected,0)
  assert.equal(repeatPlan.counts.effects,1)
  await businessAgentMove(clean,keys.privateKey,actor.projectId)
 }finally{await clean.close()}
 const catalogue=JSON.parse(await readFile('importers.json','utf8'));validateSchema(catalogue,JSON.parse(await readFile('src/modules/import-kit/schema/importers.schema.json','utf8')));const row=catalogue.importers.find(row=>row.incumbent==='Zendesk'&&row.product==='HappyToHelp');assert.ok(row);assert.ok(catalogue.importers.some(row=>row.incumbent==='HappyToHelp'&&row.product==='HappyToHelp'));assert.equal(row.incumbent,'Zendesk');assert.equal(row.product,'HappyToHelp');assert.equal(row.status,'documented format');assert.equal(row.evidence.validation,'synthetic-only');assert.equal(row.evidence.realExport,'not-supplied')
 const evidence=await readFile(row.evidence.link.replace(/^evidence:/,''));assert.equal(evidence.length,row.evidence.size);assert.equal(sha(evidence),row.evidence.sha256);assert.equal(sha(await readFile(row.evidence.sourcePath)),row.evidence.sourceSha256)
}

export async function businessAgentMove(h,privateKey,projectId,appOrigin=origin){
 const business='synthetic-hh-business',sub=randomUUID(),scope='happytohelp.import',iat=seconds()
 const context={origin:appOrigin,signer:{issuer,installationId:installation,kid:'current',privateKey},person:{email,sub},business,agentId:randomUUID(),consent:randomUUID(),seq:0,revision:0,surface:{specialist:'support agent',tools:[{scope}]}}
 const settings=await signJws(privateKey,'current','rer-business-settings+jwt',{v:1,iss:issuer,aud:appOrigin,sub:installation,business,email,owner_id:sub,jti:randomUUID(),iat,exp:iat+300,rev:1,values:{},logo:null,team:null})
 await h.call('/api/rer/business-settings',json({settings}))
 const {policy}=await policyEnvelope(context,autonomousPolicy())
 await h.call('/api/rer/agent-policy',json({policy}))
 const outbound=h.outbound
 let bearer=await accessToken(context)
 const vendor='helpscout',bytes=Buffer.from(JSON.stringify(helpScoutCustomer(9811,'synthetic-hh-agent-import@example.test'))),hash=sha(bytes)
 const upload={name:'customers.json',bundleSha256:hash,totalBytes:bytes.length,totalChunks:1,index:0,chunkSha256:hash,base64:bytes.toString('base64')}
 const stage=(authorization,body=upload)=>h.raw('/api/rer/agent-import/uploads',{...json(body),headers:{'Content-Type':'application/json','X-Import-Vendor':vendor,Authorization:'Bearer '+authorization}})
 assert.equal((await stage(await accessToken(context,{scope:'events:read'}))).response.status,403)
 const staged=await stage(bearer);assert.equal(staged.response.status,200,JSON.stringify(staged.data));assert.equal(staged.data.complete,true)
 const other=await accessToken({...context,agentId:randomUUID(),consent:randomUUID()})
 const rpcRequest=(action,args,key,token=bearer)=>h.raw('/mcp',{...json({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:`happytohelp.import.${action}`,arguments:{vendor,idempotency_key:key,...args}}}),headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-06-18',Authorization:'Bearer '+token}})
 const rpc=async(action,args,key=randomUUID())=>{
  const wire=await rpcRequest(action,args,key)
  assert.equal(wire.response.status,200,JSON.stringify(wire.data))
  assert.equal(wire.data.result.isError,false,JSON.stringify(wire.data))
  return wire.data.result.structuredContent
 }
 const contacts=async()=>Number((await h.db.prepare('SELECT count(*) n FROM contacts WHERE project_id=? AND email=?').bind(projectId,'synthetic-hh-agent-import@example.test').first()).n)
 const first=await rpc('plan',{uploadId:staged.data.uploadId})
 const webUpload=(await h.call(`/api/move-in/projects/${projectId}/imports?vendor=helpscout`,{method:'POST',headers:{'X-Import-Filename':'owner-customers.json'},body:bytes})).data
 const webJob=job=>job.type==='move-in'&&job.id===webUpload.id
 while(h.queued.some(webJob))await h.step(h.queued.splice(h.queued.findIndex(webJob),1))
 const listed=await rpc('reviews',{})
 assert.ok(listed.reviews.some(review=>review.kind==='plan'&&review.id===first.planId))
 assert.ok(listed.reviews.some(review=>review.kind==='upload'&&review.id===webUpload.id))
 const refused=await rpcRequest('discard',{id:first.planId},randomUUID(),other)
 assert.equal(refused.data.result._meta['com.runeditrun/error'].code,'not_found')
 assert.equal((await rpc('discard',{id:webUpload.id})).state,'discarded')
 assert.equal((await (await h.files).list({prefix:`move-in/${projectId}/${webUpload.id}/`})).objects.length,0)
 assert.equal((await rpc('discard',{id:first.planId})).state,'cancelled')
 assert.deepEqual((await rpc('reviews',{})).reviews,[])
 assert.equal(await h.db.prepare('SELECT 1 FROM ik_door_uploads WHERE id=?').bind(staged.data.uploadId).first(),null)
 assert.equal(await h.db.prepare('SELECT 1 FROM ik_door_chunks WHERE upload_id=?').bind(staged.data.uploadId).first(),null)
 assert.equal(await h.db.prepare('SELECT 1 FROM h2h_import_door_identities WHERE project_id=? AND bundle_sha256=?').bind(projectId,hash).first(),null)
 const restaged=await stage(bearer)
 assert.equal(restaged.response.status,200,JSON.stringify(restaged.data))
 const preview=await rpc('plan',{uploadId:restaged.data.uploadId});assert.equal(preview.bundleSha256,hash);assert.equal(await contacts(),0)
 for(const [action,args] of [['plan',{uploadId:staged.data.uploadId}],['status',{planId:preview.planId}]]){
  const refused=await rpcRequest(action,args,randomUUID(),other)
  assert.equal(refused.data.result._meta['com.runeditrun/error'].code,'not_found')
 }
 bearer=await accessToken({...context,consent:randomUUID()})
 const applyArgs={planId:preview.planId,reviewedFingerprint:preview.fingerprint},key=randomUUID()
 let completed=await rpc('apply',applyArgs,key)
 for(let i=0;completed.job.state!=='completed'&&i<10;i++)completed=await rpc('apply',applyArgs)
 assert.equal(completed.job.state,'completed');assert.equal(await contacts(),1)
 assert.equal((await rpcRequest('discard',{id:preview.planId},randomUUID())).data.result._meta['com.runeditrun/error'].code,'discard_refused')
 assert.equal((await rpc('apply',applyArgs)).job.id,completed.job.id);assert.equal(await contacts(),1)
 assert.equal((await rpc('status',{planId:preview.planId})).job.state,'completed')
 let undone=await rpc('undo',{planId:preview.planId})
 for(let i=0;undone.job.state!=='undone'&&i<10;i++)undone=await rpc('undo',{planId:preview.planId})
 assert.equal(undone.job.state,'undone');assert.equal(await contacts(),0)
 // The same agent brings in a Freshdesk file: its ticket, both people and what they wrote.
 // It waits in a status the company named itself, and its answer is by an agent who left: Freshdesk keeps them as a contact.
 const waiting=freshdeskTicket(5001,6),left={contact:{...freshdeskContact.contact,id:901,name:'Departed Teammate',email:'departed@example.test',other_emails:[],phone:null,mobile:'+31 20 555 0177'}}
 waiting.ticket.conversations.find(part=>!part.private&&!part.incoming).user_id=901
 const desk={vendor:'freshdesk'},deskBytes=Buffer.from([freshdeskContact,left,freshdeskAgent,waiting].map(row=>JSON.stringify(row)).join('\n')),deskHash=sha(deskBytes)
 const {uploadId}=await rpc('upload',{...desk,...upload,name:'freshdesk-move-in-1.ndjson',bundleSha256:deskHash,totalBytes:deskBytes.length,chunkSha256:deskHash,base64:deskBytes.toString('base64')})
 const deskPlan=await rpc('plan',{...desk,uploadId});assert.deepEqual(deskPlan.rejected,[])
 let moved;do moved=await rpc('apply',{...desk,planId:deskPlan.planId,reviewedFingerprint:deskPlan.fingerprint});while(moved.job.state!=='completed')
 const wrote=async()=>(await h.db.prepare("SELECT m.actor_role role,m.content body FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.project_id=? AND c.subject='Refund question' ORDER BY m.created_at,m.id").bind(projectId).all()).results
 const lines=await wrote();assert.ok(lines.some(line=>line.role==='contact'&&line.body==='Where is my refund?'));assert.equal(lines.find(line=>line.body==='Refund sent.').role,'operator')
 assert.equal((await h.db.prepare("SELECT json_extract(metadata_json,'$.phone') phone FROM contacts WHERE project_id=? AND email='departed@example.test'").bind(projectId).first()).phone,'+31 20 555 0177')
 // A later file brings a new ticket of the same customer, whose card changed in Freshdesk since the first.
 const later=freshdeskTicket(5002,2),edited={contact:{...freshdeskContact.contact,mobile:'+31 20 555 0199',updated_at:'2024-01-05T09:00:00Z'}};later.ticket.subject='Second question'
 const laterBytes=Buffer.from([edited,freshdeskAgent,later].map(row=>JSON.stringify(row)).join('\n')),laterHash=sha(laterBytes)
 const sent=await rpc('upload',{...desk,...upload,name:'freshdesk-move-in-2.ndjson',bundleSha256:laterHash,totalBytes:laterBytes.length,chunkSha256:laterHash,base64:laterBytes.toString('base64')})
 const laterPlan=await rpc('plan',{...desk,uploadId:sent.uploadId});assert.deepEqual(laterPlan.rejected,[])
 do moved=await rpc('apply',{...desk,planId:laterPlan.planId,reviewedFingerprint:laterPlan.fingerprint});while(moved.job.state!=='completed')
 assert.deepEqual((await h.db.prepare("SELECT c.subject,p.email FROM conversations c JOIN contacts p ON p.id=c.contact_id WHERE c.project_id=? AND c.subject IN ('Refund question','Second question') ORDER BY c.subject").bind(projectId).all()).results.map(row=>[row.subject,row.email]),[['Refund question','ada@example.test'],['Second question','ada@example.test']])
 do moved=await rpc('undo',{...desk,planId:laterPlan.planId});while(moved.job.state!=='undone')
 do moved=await rpc('undo',{...desk,planId:deskPlan.planId});while(moved.job.state!=='undone')
 assert.deepEqual(await wrote(),[])
 assert.ok(await h.db.prepare("SELECT 1 FROM agent_door_audit WHERE agent=? AND json_extract(row,'$.tool')='happytohelp.import.apply'").bind(context.agentId).first())
 assert.equal(h.outbound,outbound)
}

// Only the JSON Schema vocabulary used by the vendored v1 catalogue. The schema
// itself remains the source of closed keys/statuses; no hand-maintained status enum.
function validateSchema(value,schema,root=schema){
 if(schema.$ref)return validateSchema(value,schema.$ref.slice(2).split('/').reduce((part,key)=>part[key],root),root)
 if(schema.oneOf){assert.equal(schema.oneOf.filter(option=>{try{validateSchema(value,option,root);return true}catch{return false}}).length,1);return}
 if(schema.const!==undefined)assert.deepEqual(value,schema.const)
 if(schema.type==='object'){assert.ok(value&&typeof value==='object'&&!Array.isArray(value));for(const key of schema.required??[])assert.ok(Object.hasOwn(value,key));if(schema.additionalProperties===false)assert.ok(Object.keys(value).every(key=>Object.hasOwn(schema.properties??{},key)));for(const [key,item] of Object.entries(schema.properties??{}))if(Object.hasOwn(value,key))validateSchema(value[key],item,root)}
 if(schema.type==='array'){assert.ok(Array.isArray(value));if(schema.minItems!==undefined)assert.ok(value.length>=schema.minItems);for(const item of value)validateSchema(item,schema.items,root)}
 if(schema.type==='string'){assert.equal(typeof value,'string');if(schema.minLength!==undefined)assert.ok(value.length>=schema.minLength);if(schema.pattern)assert.match(value,new RegExp(schema.pattern))}
 if(schema.type==='integer'){assert.ok(Number.isInteger(value));if(schema.minimum!==undefined)assert.ok(value>=schema.minimum)}
}

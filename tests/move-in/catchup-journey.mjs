import assert from 'node:assert/strict'
import {webcrypto,randomUUID,createHash,randomBytes} from 'node:crypto'
import {accessToken,policyEnvelope,signJws,seconds,canonical,autonomousPolicy,CATALOGUE} from '../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {zendeskCatchupManifest} from '../../scripts/zendesk-catchup-manifest.mjs'
import {historyEffectsJourney,historyOwner,historySurface} from './catchup-effects.mjs'
import {heldTickets,pack,ticket} from './catchup-fixture.mjs'

export const origin='https://app.example'
const issuer='https://business.example.test',installation='synthetic-hh-installation',email='synthetic-hh-owner@example.test'
const scope='happytohelp.import.zendesk-catchup',tool=name=>'happytohelp.import.catchup.'+name
const labels=['b01','s10','s13','s14','s16','s24','s26','s30']
const sha=value=>createHash('sha256').update(value).digest('hex')
const json=(body,headers={})=>({method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const workspace=['contacts','conversations','messages','move_in_message_sources','move_in_conversations','move_in_notes','media','move_in_attachment_bytes','move_in_origins','users','memberships']
const custody=['move_in_runs','h2h_import_orders','h2h_import_order_reviews','h2h_import_order_plans','ik_door_uploads','ik_door_plans','ik_jobs','ik_door_settings']
const deliveries=['email_deliveries','conversation_outbox','workflow_notifications','notification_triggers','ai_generations']
// Revision 1's shape: standard and sensitive work runs, access and destructive work is blocked.
const blocking={schema:'rer-agent-policy/1',catalogue:CATALOGUE,rules:[{id:'all',class:'*',do:'autonomous'},{id:'access',class:'access',do:'blocked'},{id:'destructive',class:'destructive',do:'blocked'}],spend:{none:true}}

/** A paired installation with general imports off and a deployment identity.
 * Keys are generated per run and exist only in this test process. */
export async function catchupInstallation(){
 const keys=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
 const ring={current:await webcrypto.subtle.exportKey('jwk',keys.publicKey)}
 const deployment={RER_VERSION:{id:randomUUID()},RER_DEPLOY_SOURCE:sha('synthetic-source').slice(0,40),RER_DEPLOY_FINGERPRINT:sha('synthetic-worker')}
 return {keys,deployment,bindings:{APP_ORIGIN:origin,OWNER_EMAIL:email,H2H_SETUP_OWNER_EMAIL:email,H2H_SETUP_TOKEN:randomUUID(),
  RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installation,RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(ring),
  RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installation,email,keys:ring}),INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64'),
  RER_IMPORT_DOOR:'off',RER_INSTALLATION_ID:installation,RER_MANAGEMENT_ORIGIN:issuer,...deployment}}
}

/** The owner-authorized seven-ticket catch-up through the delegated receiver.
 * `t` reaches one installation: raw(path,init)->{status,data}, rows(sql,...args),
 * drain() for queued native work and outbound() for attempted deliveries. */
export async function catchupJourney(t,{keys,deployment,bindings},{sized=false,catalogue2=false}={}){
 const ok=async(path,init)=>{const r=await t.raw(path,init);assert.ok(r.status>=200&&r.status<300,path+' '+r.status+' '+JSON.stringify(r.data));return r.data}
 const owner=await ok('/api/identity/bootstrap',json({setupToken:bindings.H2H_SETUP_TOKEN,email,password:randomBytes(24).toString('base64url'),allowedOrigin:'https://synthetic-hh.example.test',ownerName:'Synthetic Owner'}))
 const session={Authorization:'Bearer '+owner.token},project=owner.projectId,imports=`/api/move-in/projects/${project}/imports`
 const [{claim_id:reviewer}]=await t.rows('SELECT claim_id FROM owner_setup WHERE singleton=1')
 // This company was at work before its Business, so its first policy is not a new company's quiet start.
 await t.rows("UPDATE project_settings SET settings_json=json_remove(settings_json,'$.automatic_messages')")
 const upload=async(name,body)=>(await ok(imports+'?vendor=zendesk',{method:'POST',headers:{...session,'X-Import-Filename':name+'.ndjson','Content-Type':'application/octet-stream'},body})).data
 async function settle(id,state){
  for(let i=0;i<1500;i++){await t.drain();const {data}=await ok(imports+'/'+id,{headers:session});assert.equal(data.error,null);if(data.state===state)return data;await sleep(100)}
  throw Error('native import never reached '+state)
 }
 // Prior history: an applied native import and an unrelated native contact.
 await ok(`/api/management/projects/${project}/contacts`,json({name:'Native contact',email:'unrelated@example.test'},session))
 const earlier=await settle((await upload('earlier',await pack('earlier',[ticket(6101,1)]))).id,'ready')
 await ok(imports+'/'+earlier.id+'/apply',json({fingerprint:earlier.plan.fingerprint},session));await settle(earlier.id,'completed')

 // Pairing with Business, and its signed policy as the minute job delivers it.
 const business='synthetic-hh-business',sub=catalogue2?historyOwner:randomUUID(),manager=randomUUID(),signer={issuer,installationId:installation,kid:'current',privateKey:keys.privateKey}
 const settings=async(rev,extra={})=>{const iat=seconds();await ok('/api/rer/business-settings',json({settings:await signJws(keys.privateKey,'current','rer-business-settings+jwt',{v:1,iss:issuer,aud:origin,sub:installation,business,email,owner_id:sub,jti:randomUUID(),iat,exp:iat+300,rev,values:{},logo:null,team:null,...extra})},session))}
 await settings(1)
 const policy={origin,signer,business,seq:0,revision:0}
 async function adopt(document,options={}){
  const {payload,policy:envelope}=await policyEnvelope(policy,document,options);await ok('/api/rer/agent-policy',json({policy:envelope},session))
  Object.assign(policy,{seq:payload.seq,revision:payload.revision});return {revision:payload.revision,seq:payload.seq,digest:sha(canonical(document))}
 }
 await adopt(blocking)

 // The original reviewer's eight never-approved Ready reviews.
 const tickets=heldTickets(sized),originals={}
 for(const [index,label] of labels.entries()){
  const ready=await settle((await upload('original-'+label,await pack('original-'+label,index<7?[tickets[index]]:[ticket(6101,1),...tickets.slice(0,2)]))).id,'ready')
  originals[label]={run:ready.id,digest:ready.plan.fingerprint}
 }
 const body=await pack('catchup',tickets),manifest=zendeskCatchupManifest(body)
 assert.deepEqual(manifest.byKind,{ticket:7,user:7})

 const digests=async names=>Object.fromEntries(await Promise.all(names.map(async name=>[name,sha(JSON.stringify(await t.rows(`SELECT * FROM ${name} ORDER BY rowid`)))])))
 const count=async table=>(await t.rows(`SELECT count(*) n FROM ${table}`))[0].n
 const state=async()=>({...await digests(workspace),...await digests(custody)})
 const baseline=await digests(workspace),startDeliveries={...await digests(deliveries),outbound:await t.outbound()}
 const baseCounts={contacts:await count('contacts'),conversations:await count('conversations'),messages:await count('messages')}

 // Orders and the manager's five-minute tokens.
 const orderFor=(head,changes={},exp=seconds()+3600)=>{
  const order={business,owner:sub,executor:manager,installation,origin,generation:'synthetic-generation-1',worker:deployment.RER_DEPLOY_FINGERPRINT,signedSource:deployment.RER_DEPLOY_SOURCE,
   project,sponsor:reviewer,reviewer,reviews:structuredClone(originals),sourceDigest:manifest.digest,policy:head,expires:new Date(exp*1000).toISOString(),...changes}
  return {order,digest:sha(canonical({operation:'zendesk-catchup/1',order}))}
 }
 const sign=({order},privateKey=keys.privateKey,iat=seconds())=>signJws(privateKey,'current','rer-import-order+jwt',{v:1,iss:issuer,aud:origin,sub:installation,jti:randomUUID(),iat,exp:Date.parse(order.expires)/1000,operation:'zendesk-catchup/1',order})
 const token=(consent,overrides={})=>accessToken({origin,signer,person:{email,sub},business,agentId:manager,consent,surface:{specialist:'support agent',tools:[]}},{scope,...overrides})
 async function listHistory(bearer){
  const result=await ok('/mcp',json({jsonrpc:'2.0',id:1,method:'tools/list'},{Authorization:'Bearer '+bearer}))
  return result.result.tools.map(t=>t.name).filter(name=>name.startsWith('happytohelp.import.catchup.')).sort()
 }
 async function mcp(bearer,name,args={}){
  const r=await t.raw('/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-06-18',Authorization:'Bearer '+bearer},
   body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:{...args,idempotency_key:randomUUID()}}})})
  if(r.status!==200||r.data.error)return {refused:r.data?.error?.data?.code??'http_'+r.status}
  if(r.data.result.isError)return {refused:r.data.result._meta?.['com.runeditrun/error']?.code??'tool_error'}
  if(catalogue2){
   const expected=historySurface.journey.find(step=>step.tool===name)
   const decision=r.data.result._meta['com.runeditrun/decision']
   assert.deepEqual(decision.classes.map(item=>item.class).sort(),expected.expect,name)
  }
  return {ok:r.data.result.structuredContent}
 }
 const done=async(...args)=>{const r=await mcp(...args);assert.ok(r.ok,args[1]+' '+JSON.stringify(r));return r.ok}
 const refused=async(code,...args)=>{const before=await state(),r=await mcp(...args);assert.equal(r.refused,code,args[1]+' '+JSON.stringify(r));assert.deepEqual(await state(),before,args[1]+' wrote');return code}
 async function stage(bearer,bytes=body,name='catchup.ndjson'){
  const data=Buffer.from(bytes),bundleSha256=sha(data),totalChunks=Math.ceil(data.length/65536);let uploadId,result
  for(let index=0;index<totalChunks;index++){const chunk=data.subarray(index*65536,(index+1)*65536)
   result=await done(bearer,tool('upload'),{vendor:'zendesk',...(uploadId?{uploadId}:{}),name,bundleSha256,totalBytes:data.length,totalChunks,index,chunkSha256:sha(chunk),base64:chunk.toString('base64')});uploadId=result.uploadId}
  assert.equal(result.complete,true);return uploadId
 }
 const until=async(bearer,action,planId,target,args={})=>{let r;for(let i=0;i<50;i++){r=await done(bearer,tool(action),{planId,...args});if(r.job.state===target)return r;assert.ok(['queued','applying','undoing'].includes(r.job.state),JSON.stringify(r.job))}assert.fail(action+' never reached '+target)}

 if(catalogue2)return historyEffectsJourney({env:{origin},deployment,reviewer,scope,policy,signer,sub,sha,ok,json,session,orderFor,sign,token,done,mcp,listHistory,tool,labels,stage,until,baseline,digests,workspace,count,baseCounts,deliveries,startDeliveries,t,body,manifest})
 // General imports stay closed, for the grant door and the Business MCP lane alike.
 for(const action of ['uploads','plan','apply','status','reconcile','undo','cancel'])assert.equal((await t.raw('/api/rer/import/'+action,json({}))).status,404)
 const general=await accessToken({origin,signer,person:{email,sub},business,agentId:manager,consent:randomUUID(),surface:{specialist:'support agent',tools:[]}},{scope:'happytohelp.import'})
 await refused('not_found',general,'happytohelp.import.reviews',{vendor:'zendesk'})
 assert.equal((await t.rows('SELECT count(*) n FROM ik_door_settings WHERE enabled=1'))[0].n,0)

 const head=await adopt(autonomousPolicy())
 const proposed=orderFor(head),bearer=await token(proposed.digest)
 assert.deepEqual(await listHistory(bearer),[])
 await refused('tool_not_found',bearer,tool('order'),{order:await sign(proposed)})
 for(const [name,args] of [['discard',{label:labels[0]}],['apply',{planId:randomUUID(),reviewedFingerprint:sha('unreviewed')}],['undo',{planId:randomUUID()}]]){
  await refused('tool_not_found',bearer,tool(name),args)
 }
 assert.equal(await count('h2h_import_orders'),0)
 assert.deepEqual(await digests(workspace),baseline)
 assert.deepEqual({...await digests(deliveries),outbound:await t.outbound()},startDeliveries)
}

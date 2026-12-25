import {createHash,randomBytes,randomUUID,webcrypto} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {startApp} from '../journeys/kit/app.mjs'
import {accessToken,autonomousPolicy,canonical,CATALOGUE,policyEnvelope,seconds,signJws} from '../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {DESK,DESK_CLIENT,DESK_ORIGIN,liveZendesk} from './live-zendesk.mjs'

/** A Business-linked workspace with its owner, the company's agent on the real agent door and an invented Zendesk. */
export async function followInstallation({desk=liveZendesk(),policy=autonomousPolicy(),bindings={},outbound,startWith=startApp,...options}={}){
 const origin='https://support.example.test',issuer='https://business.example.test',email='owner@example.test',installation=randomUUID(),setupToken=randomUUID()
 const pair=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']),keys={current:await webcrypto.subtle.exportKey('jwk',pair.publicKey)}
 const app=await startWith({origin,captureQueue:true,outbound:request=>new URL(request.url).origin===DESK_ORIGIN?desk.answers(request):outbound?outbound(request):new Response(null,{status:503}),
  bindings:{APP_ORIGIN:origin,OWNER_EMAIL:email,H2H_SETUP_OWNER_EMAIL:email,H2H_SETUP_TOKEN:setupToken,RER_INSTALLATION_ID:installation,RER_MANAGEMENT_ORIGIN:issuer,RER_IMPORT_DOOR:'on',
   RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installation,RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(keys),
   RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installation,email,keys}),INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64'),...bindings},...options})
 const owner=await app.ok('/api/identity/bootstrap',{body:{setupToken,email,password:randomUUID(),allowedOrigin:origin}}),sub=randomUUID()
 const context={origin,signer:{issuer,installationId:installation,kid:'current',privateKey:pair.privateKey},person:{email,sub},business:'synthetic-business',agentId:randomUUID(),consent:randomUUID(),revision:0,seq:0,
  surface:JSON.parse(await readFile(new URL('../../agent-surface.json',import.meta.url),'utf8'))}
 const stopped=async(value,rev)=>app.ok('/api/rer/business-settings',{body:{settings:await signJws(pair.privateKey,'current','rer-business-settings+jwt',{v:1,iss:issuer,aud:origin,sub:installation,business:context.business,email,owner_id:sub,jti:randomUUID(),iat:seconds(),exp:seconds()+300,rev,values:{},logo:null,team:null,...value})}})
 await stopped({},1)
 const allow=async(next,options)=>{const {payload,policy}=await policyEnvelope(context,next,options);await app.ok('/api/rer/agent-policy',{body:{policy}});Object.assign(context,{seq:payload.seq,revision:payload.revision})}
 await allow(policy)
 const setup=app.requests.length
 // Each token names the policy it was given under, as the Business's own do.
 const grant=()=>({catalogue:CATALOGUE,installation_id:installation,seq:context.seq,revision:context.revision,document_sha256:createHash('sha256').update(canonical(policy)).digest('hex')})
 const call=async(name,args={},key=randomUUID(),as={})=>{
  const {data}=await app.call('/mcp',{token:await accessToken(context,{seed:'happytohelp',policy:grant(),...as}),headers:{Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-06-18'},body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name:'happytohelp.'+name,arguments:{...args,idempotency_key:key}}}})
  const refused=data.error?.data??data.result?._meta?.['com.runeditrun/error']
  return refused?{refused}:data.result.structuredContent
 }
 const imports=`/api/move-in/projects/${owner.projectId}`,asOwner=(path,options={})=>app.ok(imports+path,{token:owner.token,...options}).then(({data})=>data)
 /** Every queued step, in order, waiting as long as Zendesk asked. */
 const settle=async()=>{for(let steps=0;steps<2000;steps++){
  const waiting=await app.takeJobs();if(!waiting.length)return
  for(const job of waiting){
   if(job.type==='move-in.zendesk'){const pull=await app.first('SELECT next_at FROM move_in_zendesk_pulls WHERE id=?',job.id),wait=(pull?.next_at??0)-Date.now();if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait+20))}
   await app.runJobs([job])
  }
 }throw new Error('work did not settle')}
 return {app,desk,owner,context,call,allow,stopped,settle,asOwner,
  async connect(){const {url}=await app.ok(imports+'/zendesk/connect',{token:owner.token,body:{subdomain:DESK,clientId:DESK_CLIENT}}),{code,state}=desk.consent(url);await app.call(`/api/move-in/zendesk/callback?${new URLSearchParams({code,state})}`,{token:owner.token,status:302})},
  /** The owner's own pull on the Move in page: start it, read it, approve it. */
  async ownerPull(){
   const started=await asOwner('/zendesk/pulls',{method:'POST',body:{}});await settle()
   const ready=await asOwner(`/zendesk/pulls/${started.id}`);if(ready.state!=='ready')return ready
   await asOwner(`/zendesk/pulls/${ready.id}/approve`,{body:{fingerprint:ready.fingerprint}});await settle()
   return asOwner(`/zendesk/pulls/${ready.id}`)
  },
  /** The agent's own pull, to its end: what its first answer said, and how it went. */
  async pull(){const began=await call('import.zendesk.pull');if(began.refused)return began;await settle();return {...await call('import.zendesk.status'),this_call:began.this_call}},
  /** The owner says yes on the approval page, and the held call runs. */
  async yes(id){
   const headers={Origin:origin,Cookie:'h2h_session='+owner.token},path='/agents/api/approvals/'+id,{revision,summary_sha256,yes,...asked}=(await app.ok(path,{headers})).approval
   const {approval}=await app.ok(path+'/approve',{headers,body:{revision,summary_sha256,yes}});await settle();return {asked,state:approval.state}
  },
  /** He says no there, with his reason. */
  async no(id,more={}){
   const headers={Origin:origin,Cookie:'h2h_session='+owner.token},path='/agents/api/approvals/'+id,{revision,summary_sha256}=(await app.ok(path,{headers})).approval
   return (await app.ok(path+'/reject',{headers,body:{revision,summary_sha256,...more}})).approval.state
  },
  /** The owner's Stop for every agent, and its end. */
  stop:()=>allow(policy,{paused:true}),resume:()=>allow(policy),
  /** The owner ends the agent's grant in Business. */
  revoke:()=>allow(policy,{revoked:{agents:[],consents:[context.consent]}}),
  /** The owner takes back every yes that stands. */
  async takeBack(){
   const headers={Origin:origin,Cookie:'h2h_session='+owner.token},{standing}=await app.ok('/agents/api/standing',{headers})
   for(const row of standing.filter(row=>!row.revoked_at))await app.ok(`/agents/api/standing/${row.id}/take-back`,{headers,body:{}})
  },
  /** One file through the agent's own upload tools: upload, preview, apply. */
  async upload(bytes){
   const sha=value=>createHash('sha256').update(value).digest('hex'),{uploadId}=await call('import.upload',{vendor:'zendesk',name:'today.ndjson',bundleSha256:sha(bytes),totalBytes:bytes.length,totalChunks:1,index:0,chunkSha256:sha(bytes),base64:bytes.toString('base64')})
   const plan=await call('import.plan',{vendor:'zendesk',uploadId});if(plan.refused)return plan
   let result;do result=await call('import.apply',{vendor:'zendesk',planId:plan.planId,reviewedFingerprint:plan.fingerprint});while(!result.refused&&result.job.state!=='completed')
   return {...result,plan}
  },
  async waiting(){return Object.fromEntries((await call('conversations.list',{needs_reply:true})).conversations.map(row=>[row.other_desk?.source_ticket_id??row.id,row]))},
  async ticket(source_ticket_id){return (await call('conversations.list',{source_ticket_id:String(source_ticket_id)})).conversations[0]},
  /** What left for anywhere but the invented Zendesk since the workspace was set up. */
  left:()=>app.requests.slice(setup).filter(({url})=>new URL(url).origin!==DESK_ORIGIN)}
}

import assert from 'node:assert/strict'
import {webcrypto,randomUUID,randomBytes} from 'node:crypto'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {nativeHarness} from './harness.mjs'
import {packageFixture} from './legacy-adoption-integration/fixture.mjs'
import {accessToken,autonomousPolicy,policyEnvelope,signJws,seconds} from '../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const origin='https://app.example',issuer='https://business.example.test',installation='synthetic-hh-installation',email='synthetic-hh-owner@example.test'
const json=(body,headers={})=>({method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
const scope='happytohelp.import',tool=action=>'happytohelp.import.legacy.'+action

/** The owner's Business agent stages a legacy package and moves it in through
 * the public door: it stages, reviews, approves that one package and runs it,
 * while a caller without the import grant, another Business, mismatched bytes,
 * another agent and a revoked consent each reach nothing. */
export async function legacyAgentApprovalJourney(){
 const keys=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']),ring={current:await webcrypto.subtle.exportKey('jwk',keys.publicKey)}
 const bindings={APP_ORIGIN:origin,OWNER_EMAIL:email,H2H_SETUP_TOKEN:randomUUID(),RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installation,RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(ring),
  RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installation,email,keys:ring}),INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64'),RER_IMPORT_DOOR:'on',RER_INSTALLATION_ID:installation,RER_MANAGEMENT_ORIGIN:issuer}
 const h=await nativeHarness({fresh:true,bindings,network:async()=>new Response(null,{status:503})}),directory=await mkdtemp(join(tmpdir(),'legacy-agent-'))
 try{
  const owner=await h.call('/api/identity/bootstrap',json({email,password:randomBytes(24).toString('base64url'),allowedOrigin:'https://synthetic-hh.example.test',setupToken:bindings.H2H_SETUP_TOKEN}))
  h.rememberSession('owner',owner.token);const project=owner.projectId
  assert.equal((await h.call(`/api/move-in/projects/${project}/business-imports`)).enabled,true)
  const business='synthetic-hh-business',sub=randomUUID(),iat=seconds()
  const context={origin,signer:{issuer,installationId:installation,kid:'current',privateKey:keys.privateKey},person:{email,sub},business,agentId:randomUUID(),consent:randomUUID(),seq:0,revision:0,surface:{specialist:'support agent',tools:[{scope}]}}
  await h.call('/api/rer/business-settings',json({settings:await signJws(keys.privateKey,'current','rer-business-settings+jwt',{v:1,iss:issuer,aud:origin,sub:installation,business,email,owner_id:sub,jti:randomUUID(),iat,exp:iat+300,rev:1,values:{},logo:null,team:null})}))
  const adopt=async options=>{const {payload,policy}=await policyEnvelope(context,autonomousPolicy(),options);await h.call('/api/rer/agent-policy',json({policy}));Object.assign(context,{seq:payload.seq,revision:payload.revision})}
  await adopt()

  const source='synthetic-legacy-source',p=await packageFixture(join(directory,'package'),source),base=`/api/move-in/projects/${project}/legacy-import/${p.manifestSha256}`,sha=p.manifestSha256
  const wire=(bearer,name,args)=>h.raw('/mcp',{...json({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:{...args,idempotency_key:randomUUID()}}},{Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-06-18',Authorization:'Bearer '+bearer})})
  const mcp=async(bearer,action,args)=>{
   const r=await wire(bearer,tool(action),{manifestSha256:sha,...args})
   if(r.response.status!==200)return {refused:'http_'+r.response.status}
   if(r.data.error)return {refused:r.data.error.data?.code??'rpc_'+r.data.error.code}
   if(r.data.result.isError)return {refused:r.data.result._meta?.['com.runeditrun/error']?.code??'tool_error'}
   return {ok:r.data.result.structuredContent}
  }
  const done=async(...args)=>{const r=await mcp(...args);assert.ok(r.ok,args[1]+' '+JSON.stringify(r));return r.ok}
  const rows=async()=>({adoptions:(await h.db.prepare('SELECT count(*) n FROM legacy_workspace_adoptions').first()).n,runs:(await h.db.prepare('SELECT count(*) n FROM legacy_import_worker_runs').first()).n,source:(await h.db.prepare('SELECT count(*) n FROM projects WHERE id=?').bind(source).first()).n})
  const untouched=await rows(),outbound=h.outboundRequests.length
  const refused=async(code,...args)=>{const r=await mcp(...args);assert.equal(r.refused,code,args[1]+' '+JSON.stringify(r));assert.deepEqual(await rows(),untouched,args[1]+' wrote')}

  // The manager stages the package itself: the manifest inline through MCP,
  // each listed file as raw bytes under the same bearer. Staging approves nothing.
  const listed=[...p.manifest.chunks,...p.manifest.context,...p.manifest.objects],files=listed.filter(part=>part.table!=='ai_usages'),bytesOf=part=>readFile(join(p.root,part.file))
  const custody=async()=>({held:(await h.db.prepare('SELECT count(*) n FROM legacy_package_custody WHERE manifest_sha256=?').bind(sha).first()).n,
   keys:(await h.db.prepare('SELECT count(*) n FROM legacy_package_keys WHERE manifest_sha256=?').bind(sha).first()).n,
   accepted:(await (await h.files).list({prefix:`legacy-package/${sha}/`,include:['customMetadata']})).objects.filter(o=>o.customMetadata?.custodyBody==='accepted').length})
  const stage=async(bearer,args)=>{const r=await wire(bearer,tool('stage'),{manifestSha256:sha,...args});return r.data.error?{refused:r.data.error.data?.code??'rpc_'+r.data.error.code}:{ok:r.data.result.structuredContent}}
  const put=async(bearer,file,body,target=sha)=>{
   const r=await h.raw(`/api/rer/agent-import/legacy/${target}/${file}`,{method:'PUT',body,headers:{Authorization:'Bearer '+bearer,'Content-Type':file==='manifest.json'?'application/json':'application/octet-stream'}})
   return r.response.ok?{ok:r.data.data}:{refused:r.data.error}
  }
  const stager=await accessToken(context),nothing={held:0,keys:0,accepted:0}
  // Without this company's import grant, from another Business, or with bytes that are not the named package: nothing is held.
  const readOnly=await accessToken({...context,surface:{...context.surface,tools:[{scope:'happytohelp.conversations.read'}]}})
  assert.equal((await stage(readOnly,{file:'manifest.json',base64:p.bytes.toString('base64')})).refused,'insufficient_scope')
  const foreignKeys=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
  const foreign=await accessToken({...context,business:'synthetic-other-business',signer:{...context.signer,privateKey:foreignKeys.privateKey}})
  assert.equal((await put(foreign,'manifest.json',p.bytes)).refused,'unauthenticated')
  assert.equal((await put(stager,'manifest.json',p.bytes,'0'.repeat(64))).refused,'digest_mismatch')
  assert.equal((await put(stager,files[0].file,await bytesOf(files[0]))).refused,'custody_conflict')
  assert.deepEqual(await custody(),nothing)

  const manifest=await stage(stager,{file:'manifest.json',base64:p.bytes.toString('base64')})
  assert.equal(manifest.ok?.kind,'manifest',JSON.stringify(manifest));assert.equal(manifest.ok.alreadyPresent,false);assert.equal(manifest.ok.stageFiles,files.length);assert.ok(manifest.ok.omittedRows.ai_usages>0);assert.equal(manifest.ok.sourceProjectId,source)
  assert.equal((await h.db.prepare('SELECT custody_project_id p FROM legacy_package_custody WHERE manifest_sha256=?').bind(sha).first()).p,project)
  const tampered=Buffer.from(await bytesOf(files[0]));tampered[0]^=1
  assert.equal((await put(stager,files[0].file,tampered)).refused,'digest_mismatch')
  assert.equal((await put(stager,'object-999999.bin',Buffer.from('x'))).refused,'invalid_filename')
  // AI usage history stays out of custody, as in the owner's own upload.
  const usage=listed.find(part=>part.table==='ai_usages')
  assert.equal((await put(stager,usage.file,await bytesOf(usage))).refused,'excluded_file')
  assert.deepEqual(await custody(),{held:1,keys:1,accepted:1},'refused bytes leave nothing in custody')
  for(const part of files.slice(0,-1))assert.equal((await put(stager,part.file,await bytesOf(part))).ok?.alreadyPresent,false,part.file)
  // A revoked consent stages nothing more; what it staged stays unapproved.
  const staged=await custody()
  await adopt({revoked:{agents:[],consents:[context.consent]}})
  assert.equal((await put(stager,files.at(-1).file,await bytesOf(files.at(-1)))).refused,'consent_revoked')
  assert.deepEqual(await custody(),staged)
  assert.deepEqual(await rows(),untouched,'staging approves and writes nothing')

  // The manager's next consent finishes staging; a file already held is not stored twice.
  context.consent=randomUUID()
  const manager=await accessToken(context),approval={sourceProjectId:source}
  assert.equal((await put(manager,files[0].file,await bytesOf(files[0]))).ok?.alreadyPresent,true)
  assert.equal((await put(manager,files.at(-1).file,await bytesOf(files.at(-1)))).ok?.alreadyPresent,false)
  assert.equal((await h.call(base+'/status')).data.missing.length,0)
  assert.deepEqual(await custody(),{held:1,keys:files.length+1,accepted:files.length+1})

  // Callers without this company's import grant reach nothing.
  for(const action of ['review','approve','start','result'])assert.ok((await mcp(readOnly,action,action==='approve'?approval:{})).refused,action)
  assert.deepEqual(await rows(),untouched)
  await refused('http_401',foreign,'approve',approval)
  await refused('not_found',manager,'approve',{manifestSha256:'0'.repeat(64),...approval})
  await refused('approval_mismatch',manager,'approve',{sourceProjectId:'synthetic-other-source'})

  // Preview, then approval of exactly this package, then its run.
  const review=await done(manager,'review',{})
  assert.equal(review.canApprove,true);assert.equal(review.destinationProjectId,source);assert.equal(review.custodyProjectId,project);assert.equal(review.adoption,null);assert.equal(review.rowCounts.projects,1)
  await refused('adoption_approval_required',manager,'start',{})
  const approved=await done(manager,'approve',approval)
  assert.equal(approved.adoption.state,'reserved');assert.equal(approved.requiresStart,true)
  assert.equal((await done(manager,'approve',approval)).adoption.approvalVersion,approved.adoption.approvalVersion)
  assert.equal((await rows()).source,0,'approval writes no history')
  const another=await accessToken({...context,agentId:randomUUID(),consent:randomUUID()})
  const before=await rows();assert.equal((await mcp(another,'start',{})).refused,'adoption_approval_required');assert.deepEqual(await rows(),before)
  // The owner's browser session cannot run the agent's approval either.
  assert.equal((await h.raw(base+'/start',json({approvedManifestSha256:sha}))).response.status,409)

  const started=await done(manager,'start',{})
  assert.equal(started.run.state,'queued')
  // Revoking the consent stops the queued run inside its next batch.
  await adopt({revoked:{agents:[],consents:[context.consent]}})
  const legacyJob=job=>job.type==='legacy-import.step',stepLegacy=async()=>{const i=h.queued.findIndex(legacyJob);if(i<0)return false;await h.step(h.queued.splice(i,1));return true}
  for(let i=0;i<20&&await stepLegacy();i++);
  const revoked=await h.db.prepare('SELECT state,error_code FROM legacy_import_worker_runs WHERE manifest_sha256=?').bind(sha).first()
  assert.deepEqual({...revoked},{state:'paused',error_code:'import_authority_revoked'})
  assert.equal((await rows()).source,0)
  assert.equal((await mcp(manager,'start',{})).refused,'http_401')

  // A fresh consent approves again and finishes the move-in.
  context.consent=randomUUID();const renewed=await accessToken(context)
  // The new consent did not approve this package, so it cannot run it yet.
  assert.equal((await mcp(renewed,'start',{})).refused,'adoption_approval_required')
  await done(renewed,'approve',approval)
  assert.equal((await done(renewed,'start',{})).run.state,'queued')
  // Bounded background steps; a paced step waits for its own due time.
  const wake={type:'legacy-import.step',id:'legacy-package:'+sha,projectId:project,manifestSha256:sha,contractVersion:2}
  let result
  for(let i=0;i<400;i++){
   if(!h.queued.some(legacyJob)){const {next_at:due}=await h.db.prepare('SELECT next_at FROM legacy_import_worker_runs WHERE manifest_sha256=?').bind(sha).first();if(due>Date.now())await new Promise(resolve=>setTimeout(resolve,Math.min(1000,due-Date.now())));h.queued.push(wake)}
   await stepLegacy()
   result=await done(renewed,'result',{})
   if(['complete','paused','stopped'].includes(result.run.state))break
  }
  assert.equal(result.run.state,'complete',JSON.stringify(result.run))
  assert.equal(result.journalEqualsPackage,true);assert.equal(result.work.unchanged,true)
  assert.equal((await rows()).source,1)
  assert.ok(await h.db.prepare("SELECT 1 FROM memberships WHERE project_id=? AND user_id=? AND role='owner'").bind(source,(await h.db.prepare('SELECT claim_id FROM owner_setup').first()).claim_id).first())
  // Two approvals, two starts and each file staged once.
  assert.equal((await h.db.prepare("SELECT count(*) n FROM h2h_agent_operations WHERE target_type='legacy_package' AND target_id=?").bind(sha).first()).n,4+files.length+1)
  assert.deepEqual(h.outboundRequests.slice(outbound),[],'the move-in sends nothing')

 }finally{await h.close();await rm(directory,{recursive:true,force:true})}
}

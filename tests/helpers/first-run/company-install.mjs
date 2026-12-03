import assert from 'node:assert/strict'
import {randomUUID, webcrypto} from 'node:crypto'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {hostedDeclaration} from '../../../scripts/installer/hosted-origin.mjs'
import {sha,startApp} from '../../journeys/kit/app.mjs'
import {accessToken, autonomousPolicy, policyEnvelope, seconds, signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

export async function companyInstall() {
 const origin='https://support.harbor.test', issuer='https://business.example.test'
 const email='mira@harbor.test', installationId=randomUUID(), kid=randomUUID(), token=randomUUID()
 const key=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
 const keys={[kid]:await webcrypto.subtle.exportKey('jwk',key.publicKey)}
 const tool='happytohelp.settings.read'
 const agent={origin,signer:{issuer,kid,installationId,privateKey:key.privateKey},person:{email,sub:randomUUID()},agentId:randomUUID(),business:'harbor',consent:randomUUID(),revision:0,seq:0,surface:{specialist:'support agent',tools:[{scope:tool}]}}
 const greeting='Tell us which harbor lantern needs a repair.'
 const app=await startApp({origin,bindings:{APP_ORIGIN:origin,H2H_SETUP_OWNER_EMAIL:email,H2H_SETUP_TOKEN:token,
  WORKSPACE_NAME:'Harbor Lantern Repairs',OWNER_NAME:'Mira Vale',WIDGET_ORIGIN:'https://harbor.test',PRIMARY_COLOR:'#285c68',WELCOME_MESSAGE:greeting,
  RER_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(keys),
  RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installationId,email,keys})}})
 try {
  const claim=(body)=>app.call('/auth/bootstrap',{headers:{Origin:origin},body})
  assert.equal((await claim({token:randomUUID()})).status,403)
  await app.configure({WELCOME_MESSAGE:'x'.repeat(1001)})
  assert.equal((await claim({token})).status,400)
  assert.equal((await app.ok('/api/identity/setup')).available,true)
  await app.configure({WELCOME_MESSAGE:greeting})
  const created=await claim({token,displayName:'Owner'})
  assert.equal(created.status,303)
  assert.equal(created.headers.get('location'),'/conversations')
  const cookie=created.headers.get('set-cookie').split(';')[0]
  const owner=await app.ok('/api/identity/session',{headers:{Cookie:cookie}})
  assert.equal(owner.role,'owner')
  assert.equal((await claim({token})).status,409)
  const name=await app.ok('/api/management/projects/'+owner.projectId+'/widget-owner-name',{headers:{Cookie:cookie}})
  assert.deepEqual(name,{name:'Mira Vale',confirmed:true})
  const widget=await app.ok('/api/management/projects/'+owner.projectId+'/widget-settings',{headers:{Cookie:cookie}})
  assert.equal(widget.brand.greeting,greeting)
  assert.equal(widget.brand.color,'#285c68')
  assert.equal(widget.project.name,'Harbor Lantern Repairs')
  assert.equal(widget.allowedOrigin,'https://harbor.test')
  await app.request('/auth/signout',{headers:{Origin:origin,Cookie:cookie},body:{}})
  assert.equal((await app.call('/api/identity/session',{headers:{Cookie:cookie}})).status,401)
  assert.equal((await app.first('SELECT count(*) n FROM credentials')).n,0)
  assert.equal((await app.first('SELECT count(*) n FROM session_factors')).n,0)

  const read=async(overrides={})=>app.call('/mcp',{
   headers:{Authorization:'Bearer '+await accessToken(agent,overrides),Accept:'application/json, text/event-stream','Mcp-Method':'tools/call','Mcp-Name':tool,'MCP-Protocol-Version':'2026-07-28'},
   body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:tool,arguments:{project_id:owner.projectId},_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{},'io.modelcontextprotocol/clientInfo':{name:'company-install',version:'1'}}}}
  })
  assert.equal((await read()).status,401,'an unbound Business identity has no native sponsor')
  const iat=seconds()
  const settings=await signJws(key.privateKey,kid,'rer-business-settings+jwt',{v:1,iss:issuer,aud:origin,sub:installationId,business:agent.business,email,owner_id:agent.person.sub,jti:randomUUID(),iat,exp:iat+300,rev:1,values:{},logo:null,team:null})
  await app.ok('/api/rer/business-settings',{body:{settings}})
  const {policy}=await policyEnvelope(agent,autonomousPolicy())
  await app.ok('/api/rer/agent-policy',{body:{policy}})
  assert.equal((await read({sub:randomUUID()})).status,401)
  assert.equal((await read({email:'someone@harbor.test'})).status,401)
  const allowed=await read()
  assert.equal(allowed.status,200)
  assert.equal(allowed.data.result?.isError??false,false)
  assert.equal(allowed.data.result.structuredContent.settings.name,'Harbor Lantern Repairs')

  // A separate native app grant keeps its existing sponsor requirements.
  const localToken=randomUUID(),clientId=randomUUID(),now=Date.now()
  await app.db.batch([
   app.db.prepare('INSERT INTO edition_clients(id,project_id,origin,redirect_uri) VALUES(?,?,?,?)')
    .bind(clientId,owner.projectId,'https://connector.example.test','https://connector.example.test/callback'),
   app.db.prepare('INSERT INTO edition_grants(id,installation_id,client_id,project_id,principal_id,scopes,targets,expires_at,token_hash,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .bind(randomUUID(),installationId,clientId,owner.projectId,owner.id,JSON.stringify(['support.conversation.read']),'[]',now+60_000,sha(localToken),now),
  ])
  const local=await app.call('/mcp',{
   headers:{Authorization:'Bearer '+localToken,Accept:'application/json, text/event-stream','Mcp-Method':'tools/list','MCP-Protocol-Version':'2026-07-28'},
   body:{jsonrpc:'2.0',id:2,method:'tools/list',params:{_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{},'io.modelcontextprotocol/clientInfo':{name:'company-install',version:'1'}}}}
  })
  assert.equal(local.status,401,'Business sponsorship applies only to Business-issued credentials')
 } finally {await app.close()}
}


export async function hostedProfile() {
 const root=await mkdtemp(join(tmpdir(),'h2h-hosted-profile-'))
 try {
  await writeFile(join(root,'.dev.vars'),'OWNER_EMAIL=mira@harbor.test\nWORKSPACE_NAME=Harbor Repairs\nWELCOME_MESSAGE=Which lantern needs repair?\nAPP_ORIGIN=http://localhost:8788\nWIDGET_ORIGIN=http://localhost:8788\n',{mode:0o600})
  const profile=async env=>{
   const file=await hostedDeclaration(root,{},'https://desk.example',env)
   return JSON.parse(await readFile(join(root,file),'utf8')).vars
  }
  const same=await profile({OWNER_EMAIL:'Mira@harbor.test'})
  assert.equal(same.WORKSPACE_NAME,'Harbor Repairs')
  assert.equal(same.WELCOME_MESSAGE,'Which lantern needs repair?')
  assert.equal(same.WIDGET_ORIGIN,undefined)
  const other=await profile({OWNER_EMAIL:'owner@other.test',WORKSPACE_NAME:'Other Repairs'})
  assert.equal(other.WORKSPACE_NAME,'Other Repairs')
  assert.equal(other.WELCOME_MESSAGE,undefined)
 } finally {await rm(root,{recursive:true,force:true})}
}


export async function hostedProfileOwnerConflict() {
 const root=await mkdtemp(join(tmpdir(),'h2h-hosted-owner-'))
 try {
  const declaration=JSON.parse(await readFile(new URL('../../../deploy.json',import.meta.url),'utf8'))
  await writeFile(join(root,'.dev.vars'),'OWNER_EMAIL=mira@harbor.test\nWORKSPACE_NAME=Harbor Repairs\nWELCOME_MESSAGE=Which lantern needs repair?\n',{mode:0o600})
  const file=await hostedDeclaration(root,declaration,'https://other.example',{
   OWNER_EMAIL:'owner@other.test',H2H_SETUP_OWNER_EMAIL:'mira@harbor.test',
  })
  const {vars}=JSON.parse(await readFile(join(root,file),'utf8'))
  assert.equal(vars.WORKSPACE_NAME,undefined,'the uploaded owner binding is OWNER_EMAIL')
  assert.equal(vars.WELCOME_MESSAGE,undefined)
 } finally {await rm(root,{recursive:true,force:true})}
}

export async function hostedProfileLoopback() {
 const root=await mkdtemp(join(tmpdir(),'h2h-hosted-widget-'))
 try {
  await writeFile(join(root,'.dev.vars'),'OWNER_EMAIL=mira@harbor.test\nAPP_ORIGIN=http://localhost:8788\nWIDGET_ORIGIN=http://127.0.0.1:8788/\n',{mode:0o600})
  const file=await hostedDeclaration(root,{},'https://desk.example',{OWNER_EMAIL:'mira@harbor.test'})
  const {vars}=JSON.parse(await readFile(join(root,file),'utf8'))
  assert.equal(vars.WIDGET_ORIGIN,undefined,'a saved loopback origin cannot be the hosted widget website')
 } finally {await rm(root,{recursive:true,force:true})}
}

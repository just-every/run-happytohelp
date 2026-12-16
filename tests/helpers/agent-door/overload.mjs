import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {webcrypto,randomUUID,randomBytes} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {accessToken,autonomousPolicy,policyEnvelope,signJws,seconds} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

/** A paired manager's door calls while D1 refuses work, as it does when another reader holds the database, at every
 * D1 statement position a call makes (counted on a calm call): a read refused once answers as when calm, counted and
 * audited once. Under sustained load, only calls without possible effects get a retry hint.
 * A write is never dispatched again, and
 * the same agent sending it again with its key leaves at most one note. */
export async function agentDoorOverloadProof(){
 const pair=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
 const kid=randomUUID(),issuer='https://business.example.test',installationId=randomUUID(),origin='https://app.example',email='morgan@example.test',sub=randomUUID(),token=randomUUID()
 const publicKeys={[kid]:await webcrypto.subtle.exportKey('jwk',pair.publicKey)}
 const app=await startApp({bindings:{APP_ORIGIN:origin,H2H_SETUP_TOKEN:token,H2H_SETUP_OWNER_EMAIL:email,RER_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(publicKeys),RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installationId,email,keys:publicKeys}),INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64')}})
 try{
  const owner=await app.ok('/api/identity/bootstrap',{body:{setupToken:token,email,password:'Disposable-native-owner-892!zz',allowedOrigin:'https://store.example.test',ownerName:'Morgan Support'}})
  const project=owner.projectId,native=(path,body)=>app.ok(path,{token:owner.token,body})
  const iat=seconds(),settings=await signJws(pair.privateKey,kid,'rer-business-settings+jwt',{v:1,iss:issuer,aud:origin,sub:installationId,business:'support-company',email,owner_id:sub,jti:randomUUID(),iat,exp:iat+300,rev:1,values:{},logo:null,team:null})
  assert.equal((await app.call('/api/rer/business-settings',{body:{settings}})).status,200)
  const context={origin,signer:{issuer,installationId,kid,privateKey:pair.privateKey},person:{email,sub},agentId:randomUUID(),business:'support-company',consent:randomUUID(),revision:0,seq:0,surface:JSON.parse(await readFile(new URL('../../../agent-surface.json',import.meta.url),'utf8'))}
  const envelope=await policyEnvelope(context,autonomousPolicy())
  assert.equal((await app.call('/api/rer/agent-policy',{body:{policy:envelope.policy}})).status,200)
  for(const [index,status] of ['published','draft','published'].entries())await native(`/api/knowledge/${project}/articles`,{title:'Shipping answer '+index,content:'Orders ship within two business days.',status})
  const contact=(await native(`/api/management/projects/${project}/contacts`,{name:'Avery Buyer',email:'avery@example.test'})).data
  const conversation=await native('/api/conversations',{projectId:project,contactId:contact.id})
  // A fresh agent per call keeps every call within the policy's per-agent daily usage.
  const call=async(name,args,headers={},agentId=randomUUID())=>{
   const response=await app.call('/mcp',{body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{},'io.modelcontextprotocol/clientInfo':{name:'overload-journey',version:'1'}}}},
    headers:{'Mcp-Method':'tools/call','Mcp-Name':name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2026-07-28',Authorization:'Bearer '+await accessToken({...context,agentId}),...headers}})
   return {status:response.status,retryAfter:response.headers.get('retry-after'),statements:Number(response.headers.get('x-test-d1-statements')),error:response.data?.error,result:response.data?.result}
  }
  const fault=(at,overloads)=>({'x-test-fault':'d1-overloaded','x-test-statement-at':String(at),...(overloads?{'x-test-overloads':String(overloads)}:{})})
  const busy=(answer,label,admitted)=>{
   assert.equal(answer.status,503,label+' '+JSON.stringify(answer).slice(0,300))
   if(admitted){
    assert.equal(answer.error?.data?.code,'outcome_unknown',label)
    assert.equal(answer.error.data.retryable,false,label)
    assert.equal(answer.error.data.retry_after,undefined,label)
    assert.equal(answer.retryAfter,null,label)
    return
   }
   assert.equal(answer.error?.data?.code,'database_busy',label)
   const wait=Number(answer.retryAfter);assert.ok(Number.isInteger(wait)&&wait>=1&&wait<=30,label+' Retry-After is whole seconds within D1\'s window')
  }
  const read=()=>call('happytohelp.articles.list',{}),calm=await call('happytohelp.articles.list',{},{'x-test-meter-d1':'1'})
  assert.equal(calm.status,200);assert.equal(calm.result.structuredContent.articles.length,3);assert.ok(calm.statements>0)
  for(let at=1;at<=calm.statements;at++){
   const agent=randomUUID(),passing=await call('happytohelp.articles.list',{},fault(at,1),agent)
   assert.equal(passing.status,200,`articles.list refused once at ${at}: ${JSON.stringify(passing).slice(0,300)}`)
   assert.deepEqual(passing.result.structuredContent,calm.result.structuredContent,`articles.list refused once at ${at} answers as when calm: ${JSON.stringify(passing.result).slice(0,300)}`)
   // Recovered in place, the read is admitted, counted against allowance and audited once, and its audit is finished.
   const effects=await app.first("SELECT (SELECT requests FROM agent_door_agents WHERE id=?1) requests,(SELECT count(*) FROM agent_door_usage WHERE agent=?1) usage,(SELECT count(*) FROM agent_door_audit WHERE agent=?1) audit,(SELECT count(*) FROM agent_door_audit WHERE agent=?1 AND json_extract(row,'$.outcome')<>'done') unfinished",agent)
   assert.deepEqual({...effects},{requests:1,usage:1,audit:1,unfinished:0},`articles.list refused once at ${at} counts and audits one read`)
  }
  // Refused throughout, a call can leave the policy decision lease its refused release could not clear (30 s);
  // a call meanwhile is refused decision_busy, so these run last and the lease is let expire.
  for(let at=1;at<=calm.statements;at++){
   const agent=randomUUID(),answer=await call('happytohelp.articles.list',{},fault(at),agent)
   const admitted=await app.first('SELECT id FROM agent_door_agents WHERE id=?',agent)
   busy(answer,`articles.list refused throughout from ${at}`,admitted)
  }
  await new Promise(resolve=>setTimeout(resolve,30_500))
  assert.equal((await read()).result.structuredContent.articles.length,3)
  const note=key=>({id:conversation.id,content:'Private note '+key,idempotency_key:key})
  const notes=key=>app.first('SELECT count(*) n FROM conversation_notes WHERE conversation_id=? AND content=?',conversation.id,'Private note '+key).then(row=>row.n)
  const calmWrite=await call('happytohelp.conversations.note',note(randomUUID()),{'x-test-meter-d1':'1'})
  assert.equal(calmWrite.status,200,JSON.stringify(calmWrite).slice(0,300))
  for(let at=1;at<=calmWrite.statements;at++){
   const key=randomUUID(),refused=await call('happytohelp.conversations.note',note(key),{...fault(at,1),'x-test-meter-d1':'1'},key)
   assert.ok(refused.statements<=calmWrite.statements,`conversations.note refused once at ${at} is not dispatched again`)
   await call('happytohelp.conversations.note',note(key),{},key)
   assert.ok(await notes(key)<=1,`conversations.note refused once at ${at} and sent again leaves at most one note`)
  }
 }finally{await app.close()}
}

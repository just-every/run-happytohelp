#!/usr/bin/env node
// Starts the built Worker (run `pnpm run build` first) on an empty local store
// with one paired Business, and keeps an agent credential fresh in a private file.
//
//   node tests/move-in/zendesk-shop/desk.mjs STATE_FOLDER
//
// Prints READY when STATE_FOLDER/desk.json and STATE_FOLDER/agent-token exist.
// Run again on the same folder, it reopens the same desk as it was left.
// The owner's sign-up and the Business's signatures are played here; everything
// an agent does goes through /mcp and scripts/move-zendesk-local.mjs.
import {webcrypto,randomUUID,randomBytes} from 'node:crypto'
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {createRuntime} from '../../helpers/emitted-runtime.mjs'
import {accessToken,autonomousPolicy,policyEnvelope,renewalEnvelope,seconds,signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const folder=resolve(process.argv[2]);await mkdir(folder,{recursive:true})
process.env.TMPDIR=folder
const read=async name=>JSON.parse(await readFile(join(folder,name),'utf8').catch(()=>'null')),save=(name,value)=>writeFile(join(folder,name),JSON.stringify(value),{mode:0o600})
const before=await read('desk.json'),kept=await read('business.json')??{},ec={name:'ECDSA',namedCurve:'P-256'}
const {installation=randomUUID(),setup=randomUUID(),gateway=randomUUID(),sub=randomUUID(),agentId=randomUUID(),consent=randomUUID(),encryption=randomBytes(32).toString('base64'),revision=0,seq=0}=kept
const port=before?Number(new URL(before.origin).port):Number(process.env.SHOP_PORT||8791),origin='http://127.0.0.1:'+port,issuer='https://business.example.test',email='marguerite@kettle-quill.example'
const pair=kept.key?{privateKey:await webcrypto.subtle.importKey('jwk',kept.key,ec,true,['sign'])}:await webcrypto.subtle.generateKey(ec,true,['sign','verify']),key=await webcrypto.subtle.exportKey('jwk',pair.privateKey)
const keys={current:{kty:key.kty,crv:key.crv,x:key.x,y:key.y}}
const runtime=await createRuntime({port,...(before?{persist:before.persist}:{}),queueConsumers:true,outboundFixture:new URL('./mail-edge.mjs',import.meta.url).href,vars:{
 APP_ORIGIN:origin,OWNER_EMAIL:email,H2H_SETUP_OWNER_EMAIL:email,H2H_SETUP_TOKEN:setup,RER_INSTALLATION_ID:installation,RER_MANAGEMENT_ORIGIN:issuer,RER_IMPORT_DOOR:'on',
 RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installation,RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(keys),
 RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installation,email,keys}),INTEGRATION_ENCRYPTION_KEY:encryption,
 EMAIL_PROVIDER:'sendgrid',EMAIL_API_KEY:randomUUID(),EMAIL_FROM:'support@kettle-quill.example',INBOUND_EMAIL_TOKEN:gateway}})
const stop=async()=>{clearInterval(timer);await runtime.close(false).catch(error=>console.error(error.message));process.exit(0)}
let timer
try{
 const post=async(path,body,token)=>{const response=await fetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const text=await response.text();if(!response.ok)throw Error(`${path} ${response.status} ${text}`);return JSON.parse(text)}
 const owner=before?{projectId:before.project,token:before.owner}:await post('/api/identity/bootstrap',{setupToken:setup,email,password:randomBytes(24).toString('base64url'),allowedOrigin:'https://kettle-quill.example',ownerName:'Marguerite Oyelaran'})
 const surface=JSON.parse(await readFile(new URL('../../../agent-surface.json',import.meta.url),'utf8'))
 const context={origin,signer:{issuer,installationId:installation,kid:'current',privateKey:pair.privateKey},person:{email,sub},business:'kettle-quill',agentId,consent,revision,seq,surface}
 const iat=seconds(),remember=()=>save('business.json',{installation,setup,gateway,sub,agentId,consent,encryption,key,revision:context.revision,seq:context.seq})
 if(!before)await post('/api/rer/business-settings',{settings:await signJws(pair.privateKey,'current','rer-business-settings+jwt',{v:1,iss:issuer,aud:origin,sub:installation,business:context.business,email,owner_id:sub,jti:randomUUID(),iat,exp:iat+300,rev:1,values:{},logo:null,team:null})})
 const adopted=await policyEnvelope(context,autonomousPolicy());Object.assign(context,{seq:adopted.payload.seq,revision:adopted.payload.revision});await remember();await post('/api/rer/agent-policy',{policy:adopted.policy})
 const file=join(folder,'agent-token'),renew=async()=>{await writeFile(file+'.new',await accessToken(context),{mode:0o600});await rename(file+'.new',file)}
 const extend=async()=>post('/api/rer/agent-policy',{policy:(await renewalEnvelope(context,adopted.payload)).policy})
 await renew();timer=setInterval(()=>void renew().then(extend).catch(error=>console.error(error.message)),120_000)
 await writeFile(join(folder,'desk.json'),JSON.stringify({origin,project:owner.projectId,owner:owner.token,gateway,persist:before?.persist??join(runtime.directory,'state'),tokenFile:file}),{mode:0o600})
 console.log('READY '+origin)
}catch(error){console.error(error);await runtime.close(false);process.exit(1)}
// SIGUSR2 starts a rebuilt Worker on the same store.
process.on('SIGUSR2',()=>void runtime.restart().then(()=>console.log('RESTARTED'),error=>console.error(error.message)))
process.on('SIGTERM',stop);process.on('SIGINT',stop)

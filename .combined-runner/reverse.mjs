import assert from 'node:assert/strict'
import {randomUUID,webcrypto} from 'node:crypto'
import {once} from 'node:events'
import {mkdtemp,readFile,stat} from 'node:fs/promises'
import {createServer} from 'node:net'
import {join,resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {pathToFileURL} from 'node:url'
import {createRuntime as deployCombined} from './tests/helpers/emitted-runtime.mjs'
import {findDatabase} from './tests/helpers/upgrade-snapshot.mjs'
import {signJws,seconds} from './src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const [parent,parentSha,combinedSha]=process.argv.slice(2)
const {createRuntime:deployParent}=await import(pathToFileURL(join(parent,'tests/helpers/emitted-runtime.mjs')))
const readJson=async path=>JSON.parse(await readFile(path,'utf8'))
const inventory=async root=>(await readJson(join(root,'management/integration/deployment-spec.json'))).migrations
const prior=await inventory(parent),next=await inventory(process.cwd())
assert.equal(prior.at(-1).name,'355_local_mail_authority.sql')
assert.equal(parentSha,'297ff38c591d200a6d3ca34b649d130ca2b3bfd2')
assert.deepEqual(next.slice(0,prior.length),prior)
const additions=['356_agent_reply_approval_erasure.sql','357_agent_reply_approval_upgrade.sql']
assert.deepEqual(next.slice(prior.length).map(m=>m.name),additions)
const portFinder=createServer().listen(0,'127.0.0.1')
await once(portFinder,'listening')
const {port}=portFinder.address()
await new Promise(done=>portFinder.close(done))
const origin='http://127.0.0.1:'+port
const issuer='https://business.example.test',installationId=randomUUID(),kid=randomUUID(),email='owner@harbor-finch.example.test'
const keys=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
const vars={APP_ORIGIN:origin,OWNER_EMAIL:email,H2H_SETUP_TOKEN:randomUUID(),RER_OWNER_CLAIM_ISSUER:issuer,
 RER_OWNER_CLAIM_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_APP_ORIGIN:origin,RER_IMPORT_DOOR:'off',
 RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify({[kid]:await webcrypto.subtle.exportKey('jwk',keys.publicKey)}),MAIL_PROVIDER:'off'}
const persist=await mkdtemp(join(process.env.RUNNER_TEMP,'paired-d1-'))
const recorder=pathToFileURL(resolve('tests/helpers/public-site/form-mail-edge.mjs')).href
const options=sha=>({persist,port,databaseId:'synthetic-paired-d1',outboundFixture:recorder,vars:{...vars,RER_DEPLOY_SOURCE:sha}})
async function readOwner(sha){
 const iat=seconds(),jti=randomUUID()
 const grant=await signJws(keys.privateKey,kid,'rer-import-grant+jwt',{v:1,iss:issuer,aud:origin,installationId,email,jti,iat,exp:iat+120,action:'owner-claim-status'})
 const reply=await fetch(origin+'/api/rer/owner-claim-status',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+grant},body:'{}'})
 assert.equal(reply.status,200)
 const body=await reply.json()
 assert.equal(body.challenge,jti);assert.equal(body.installationId,installationId);assert.equal(body.email,email)
 assert.equal(body.owner.role,'owner');assert.equal(body.owner.status,'active')
 assert.deepEqual(body.importDoor,{enabled:false});assert.equal(body.deployment.sourceSha,sha)
 const health=await (await fetch(origin+'/health')).json()
 assert.deepEqual(health.deployment,body.deployment)
 return body.owner.id
}
let rt=await deployParent(options(parentSha)),owner
try{
 const claim=await fetch(origin+'/auth/bootstrap',{method:'POST',redirect:'manual',headers:{origin,'content-type':'application/json'},body:JSON.stringify({token:vars.H2H_SETUP_TOKEN})})
 assert.equal(claim.status,303)
 owner=await readOwner(parentSha)
}finally{await rt.close(true)}
const database=await findDatabase(join(persist,'v3/d1'))
const inode=(await stat(database)).ino
function readLedger(){
 const db=new DatabaseSync(database,{readOnly:true})
 try{return db.prepare('SELECT * FROM d1_migrations ORDER BY id').all()}finally{db.close()}
}
const before=readLedger()
assert.equal(before.length,prior.length)
// The deployed rer owns hashes in its ledger. Use its installed deploy-kit and an
// isolated SQLite provider to exercise its complete initial install, upgrade and retry.
const {migrate}=await import(pathToFileURL(resolve('node_modules/@runeditrun/rer/modules/deploy-kit/migrations.mjs')))
const kitDb=new DatabaseSync(':memory:')
const adapter={
 async request(_url,{body:{sql}}){return [{success:true,results:kitDb.prepare(sql).all()}]},
 async importSql(_id,sql){kitDb.exec(sql)},
}
const kitRows=()=>kitDb.prepare('SELECT * FROM d1_migrations ORDER BY id').all()
await migrate(adapter,'test',prior,{locked:true})
const previousRows=kitRows(),applied=[]
await migrate(adapter,'test',next,{locked:true,onApplying:name=>applied.push(name)})
assert.deepEqual(applied,additions)
const kitForward=kitRows()
assert.deepEqual(kitForward.slice(0,previousRows.length),previousRows)
const retried=[]
await migrate(adapter,'test',next,{locked:true,onApplying:name=>retried.push(name)})
assert.deepEqual(retried,[]);assert.deepEqual(kitRows(),kitForward);kitDb.close()
rt=await deployCombined(options(combinedSha))
try{assert.equal(await readOwner(combinedSha),owner)}finally{await rt.close(true)}
const forward=readLedger()
assert.deepEqual(forward.slice(0,before.length),before)
assert.deepEqual(forward.slice(before.length).map(row=>row.name),additions)
// Restore only the recorded Worker and bindings against the existing forward D1.
rt=await deployParent(options(parentSha))
try{assert.equal(await readOwner(parentSha),owner)}finally{await rt.close(true)}
assert.equal((await stat(database)).ino,inode);assert.deepEqual(readLedger(),forward)
console.log(JSON.stringify({parentSha,combinedSha,retainedD1:true,priorLedgerRows:before.length,forwardLedgerRows:forward.length,
 installedRer:(await readJson('node_modules/@runeditrun/rer/package.json')).version,hashLedgerRowsPreserved:previousRows.length,
 added:applied,retryCount:retried.length,reverseSource:parentSha,sameActiveOwner:true,importSetting:'off',reverseLedgerRows:forward.length}))

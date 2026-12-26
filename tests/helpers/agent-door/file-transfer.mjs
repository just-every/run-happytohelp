import assert from 'node:assert/strict'
import {cp,mkdir,mkdtemp,readFile,rm,stat,symlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {parseJsonc} from '@runeditrun/rer/jsonc'
import {createPortability} from '@runeditrun/rer/modules/portability'
import {exportArchive,fileRecords} from '@runeditrun/rer/modules/portability/files'
import {archivePolicy} from '../../../scripts/installer/portability-policy.mjs'
import {archiveStorage} from '../rer-archive.mjs'
import {startApp,sha} from '../../journeys/kit/app.mjs'
import {stopAndCheckpoint} from '../conversation-checkpoint.mjs'
import {run} from '../rer-command.mjs'
import {shop} from './ask-owner.mjs'

async function checkout(scratch,name){
 const root=join(scratch,name)
 await mkdir(root)
 for(const entry of ['scripts','src','migrations','docs','management','package.json','seed.json','OPERATIONS.json','OPERATIONS.md','ACCEPTANCE.md','rer-setup.json','wrangler.jsonc','deploy.json'])
  await cp(resolve(entry),join(root,entry),{recursive:true})
 await symlink(resolve('node_modules'),join(root,'node_modules'),'dir')
 return root
}
async function contentHash(path){
 for await(const record of fileRecords(path))if(record.kind==='closing')return record.contentHash
 assert.fail('missing archive receipt')
}

// The Worker and the public CLI take turns owning the same migrated stores.
// No migration ledger or approval is constructed by the fixture.
export async function fileTransferJourney(t){
 const scratch=await mkdtemp(join(tmpdir(),'h2h-file-transfer-'))
 const source=await checkout(scratch,'source'),destination=await checkout(scratch,'destination')
 await mkdir(join(destination,'exports'))
 const config=parseJsonc(await readFile('wrangler.jsonc','utf8'))
 const storage=root=>({persist:join(root,'.wrangler/state/v3'),databaseId:config.d1_databases[0].database_id,bucketName:config.r2_buckets[0].bucket_name,migrate:false})
 await run(source,['export','--output','exports/empty.rer'])
 const {app,owner,call,view,person,decide,mailed,write,args}=await shop(t,options=>startApp({...options,...storage(source)}))
 t.after(()=>rm(scratch,{recursive:true,force:true}))
 const stopped=visit=>app.withStopped(visit,stop=>stopAndCheckpoint(join(source,'.wrangler/state'),stop))
 const ticket=await write('copies')
 assert.equal((await person('/agents/api/mail-files',{yes:'ask'})).status,200)
 const upload=async()=>{
  const bytes=Buffer.from('%PDF-1.4\n% '+randomUUID()+'\n%%EOF\n')
  const {id}=(await call('happytohelp.files.add',{for:ticket,filename:'copy.pdf',size:bytes.length,sha256:sha(bytes),idempotency_key:randomUUID()})).content.file
  assert.equal((await app.request('/agents/files/'+id,{method:'PUT',raw:true,body:bytes})).status,200)
  return {id,bytes,key:'agent-files/'+owner.projectId+'/'+id}
 }
 const hold=async(file,content)=>(await call('happytohelp.conversations.reply',{...await args(ticket,content),file_ids:[file.id]})).approval
 const refused=async()=>{
  const output='exports/unsettled.rer'
  await stopped(async()=>{
   const {events}=await run(source,['export','--output',output],4)
   const reason=events.find(event=>event.event==='error').message
   assert.match(reason,/mail files.*withdraw.*scheduled maintenance.*export again/i)
   assert.doesNotMatch(reason,/copy\.pdf|@example\.test|agent-files\/|[a-f0-9-]{36}/)
   await assert.rejects(stat(join(source,output)),{code:'ENOENT'})
  })
 }
 const sent=await upload(),words='Your approved copy.',yes=await hold(sent,words)
 assert.equal(await decide(yes),'executed')
 assert.equal(await mailed(words),1)
 const unused=await upload()
 await refused()
 const waiting=await upload(),pending=await hold(waiting,'A different copy.')
 assert.ok(pending)
 const evidence=async worker=>({
  messages:await worker.sql('SELECT id,content,revision FROM messages ORDER BY id'),
  media:await worker.sql('SELECT * FROM media ORDER BY id'),
  deliveries:await worker.sql('SELECT * FROM email_deliveries ORDER BY id'),
  recipients:await worker.sql('SELECT * FROM notification_delivery_contacts ORDER BY delivery_id'),
  decisions:await worker.sql('SELECT id,state,saved,result FROM agent_door_approvals ORDER BY id'),
  operations:await worker.sql('SELECT id,tool,target_id FROM h2h_agent_operations ORDER BY id'),
  calls:await worker.sql('SELECT decision_id,state FROM agent_door_calls ORDER BY decision_id'),
 })
 const before=await evidence(app)
 await refused()
 // Reproduce the older, checksum-valid input with the unfiltered bucket
 // policy. Import must stop before it even prepares the empty destination.
 await stopped(async()=>{
  await archiveStorage(source,async({DB,FILES})=>{
   const service=await createPortability({db:DB,buckets:{FILES},policy:archivePolicy})
   await exportArchive(service,join(destination,'exports/older.rer'),[])
  })
  const {events}=await run(destination,['import','--input','exports/older.rer','--yes'],4)
  assert.match(events.find(event=>event.event==='error').message,/mail files.*original installation.*export again/i)
  await assert.rejects(stat(join(destination,'.wrangler/state/v3/d1')),{code:'ENOENT'})
 })
 assert.deepEqual(await evidence(app),before)
 assert.equal((await view(pending)).state,'pending')
 for(const file of [unused,waiting,sent]){
  const response=await app.request('/agents/files/'+file.id,{headers:{Cookie:'h2h_session='+owner.token}})
  assert.equal(sha(Buffer.from(await response.arrayBuffer())),sha(file.bytes))
 }
 assert.equal(await decide(pending,'reject'),'rejected')
 // One tick expires unclaimed files. A later tick disposes of the actual bytes.
 const sweep=async()=>{await app.scheduled({},{after:25*3600000});await app.drainJobs()}
 await sweep()
 assert.equal((await app.sql('SELECT id FROM agent_files')).length,0)
 assert.equal((await app.sql('SELECT object_key FROM api_upload_disposals')).length,2)
 await refused()
 await sweep()
 const mail=app.requests.filter(request=>request.url==='https://api.resend.com/emails')
 assert.equal(mail.length,1)
 assert.deepEqual(JSON.parse(mail[0].body).attachments.map(file=>sha(Buffer.from(file.content,'base64'))),[sha(sent.bytes)])
 const kept=await evidence(app)
 assert.deepEqual(kept.decisions.map(row=>row.state).sort(),['executed','rejected'])
 assert.deepEqual(kept.deliveries.map(row=>row.state),['sent'])
 const message=kept.messages.find(row=>row.content===words).id
 assert.deepEqual(kept.media.map(row=>[row.id,row.message_id]),[[sent.id,message]])
 assert.deepEqual(kept.recipients.map(row=>[row.message_id,row.delivery_id]),[[message,kept.deliveries[0].id]])
 assert.equal(kept.operations.length,1)
 const checkFiles=async worker=>{
  const bucket=await worker.files
  assert.deepEqual((await bucket.list({prefix:'agent-files/'})).objects.map(o=>o.key),[sent.key])
  const file=await bucket.get(sent.key)
  assert.equal(file.httpMetadata.contentType,'application/pdf')
  assert.equal(sha(Buffer.from(await file.arrayBuffer())),sha(sent.bytes))
 }
 await checkFiles(app)
 const requests=app.requests.length
 await stopped(async()=>{
  await run(source,['export','--output','exports/clean.rer'])
  const archive=join(source,'exports/clean.rer')
  await cp(archive,join(destination,'exports/clean.rer'))
  await run(destination,['import','--input','exports/clean.rer','--yes'])
  await run(destination,['export','--output','exports/return.rer'])
  assert.equal(await contentHash(join(destination,'exports/return.rer')),await contentHash(archive))
  const restored=await startApp({...storage(destination),cf:{country:'AU'},captureQueue:true})
  try{
   await restored.scheduled();await restored.drainJobs()
   assert.deepEqual(await evidence(restored),kept)
   await checkFiles(restored)
   for(const table of ['agent_files','api_upload_disposals','conversation_outbox','sessions','agent_door_owner_sponsors','agent_door_installer_grants','agent_door_standing_approvals'])
    assert.equal(await restored.first('SELECT 1 FROM '+table+' LIMIT 1'),null,table)
   assert.equal(restored.requests.length,0)
  }finally{await restored.close()}
 })
 assert.deepEqual(await evidence(app),kept)
 await checkFiles(app)
 assert.equal(app.requests.length,requests)
}

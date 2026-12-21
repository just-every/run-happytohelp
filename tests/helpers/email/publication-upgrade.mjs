import assert from 'node:assert/strict'
import {startApp,applyMigrations} from '../../journeys/kit/app.mjs'

// Stage the old data shapes before the additive migration. No delivery
// history can prove the intended destination of a different queued answer.
export async function publicationUpgrade(){
 const migration='371_notification_publications.sql'
 const app=await startApp({migrate:name=>name<migration,captureQueue:true,bindings:{
  EMAIL_PROVIDER:'resend',EMAIL_FROM:'desk@sender.example.test',EMAIL_API_KEY:'synthetic',
 },outbound:async()=>{throw new Error('Unexpected request')}})
 try{
  const {projectId:p,tokens,users}=await app.seedWorkspace('old-mail')
  const {db}=app
  await db.batch([
   db.prepare("INSERT INTO contacts(id,project_id,email,created_at) VALUES('buyer',?,'today@buyer.example.test',1)").bind(p),
   db.prepare("INSERT INTO conversations(id,project_id,contact_id,created_at,updated_at) VALUES('ticket',?,'buyer',1,2)").bind(p),
  ])
  const cases=['sent','uncertain','unclaimed']
  for(const [index,id] of cases.entries()){
   await db.batch([
    db.prepare("INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) VALUES(?,?,'ticket',?,?,'owner',?,?,2)").bind(id,p,id,users.owner,id,index+1),
    db.prepare("UPDATE conversations SET revision=revision+1,last_message_id=? WHERE id='ticket'").bind(id),
    db.prepare("INSERT INTO conversation_outbox(project_id,conversation_id,message_id,created_at) VALUES(?,'ticket',?,2)").bind(p,id),
    ...(id==='unclaimed'?[]:[db.prepare("INSERT INTO email_deliveries VALUES(?,?,'previous@buyer.example.test','Original','original',?,NULL,NULL,2,2)").bind('message:'+id+':notification',p,id)]),
   ])
  }
  const claims=()=>app.sql("SELECT * FROM email_deliveries WHERE intent_hash='original' ORDER BY id")
  const before=await claims()
  await applyMigrations(db,name=>name>=migration)
  await app.configure({})
  await app.scheduled();await app.scheduled()
  const {data}=await app.ok('/api/dashboard/projects/'+p+'/conversations/ticket/buckets/ticket',{token:tokens.owner})
  const status=id=>data.messages.find(m=>m.id===id).email_status
  assert.equal(status('unclaimed').state,'recipient_unverified')
  assert.ok(status('unclaimed').detail)
  // No publication recorded the requester, so a current requester cannot supply one.
  const {detail,...unclaimed}=status('unclaimed').requester_copy
  assert.ok(detail)
  assert.deepEqual(unclaimed,{audience:'unknown',reason:'not_recorded',accepted:false})
  for(const id of ['sent','uncertain']){
   assert.equal(status(id).state,id)
   assert.equal(status(id).primary,undefined)
   assert.equal(status(id).requester_rule,undefined)
   assert.deepEqual([status(id).requester_copy.audience,status(id).requester_copy.reason,'accepted' in status(id).requester_copy],['unknown','not_recorded',false])
   assert.doesNotMatch(JSON.stringify(status(id)),/@/)
  }
  assert.deepEqual(await claims(),before)
  assert.equal(app.requests.length,0)
 }finally{await app.close()}
}

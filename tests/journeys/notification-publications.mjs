import test from 'node:test'
import assert from 'node:assert/strict'
import {desk,answer,interrupt,race} from '../helpers/email/publication.mjs'

const stopped=status=>{
 assert.equal(status?.state,'recipient_changed')
 assert.match(status.detail,/review.*requester/i)
 assert.doesNotMatch(JSON.stringify(status),/@/)
}

test('staff mail keeps the original ticket evidence across restart, a second authenticated Reply-To and response loss',async()=>{
 const {app,mail,receive,reply,get,patch,sent,status,address,management,native}=await desk()
 try{
  const id=await receive({replyTo:address}),first=answer('Here is the first answer')
  await app.scheduled()
  assert.equal((await reply(id,first)).status,200)
  await app.until(async()=>(await status(id,first.content))?.state==='sent')
  assert.deepEqual(sent(first.content),[address])
  const delayed=answer('This answer was queued',2)
  await reply(id,delayed,interrupt)
  const before=await get(id)
  assert.equal(before.revision,3)
  assert.deepEqual(sent(delayed.content),[])
  await patch(id,{status_id:'solved'})
  const next='second@reply.example.test',other=await receive({replyTo:next})
  assert.notEqual(id,other)
  assert.equal((await get(other)).contact_id,before.contact_id)
  assert.equal((await get(id)).revision,before.revision)
  await app.configure({})
  await app.scheduled()
  stopped(await status(id,delayed.content))
  assert.match((await status(id,delayed.content)).detail,/ticket Reply-To/)
  assert.deepEqual(sent(delayed.content),[])
  const historical=await status(id,first.content)
  assert.equal(historical.state,'sent')
  assert.match(historical.detail,/ticket Reply-To.*current preference differs/)
  assert.doesNotMatch(JSON.stringify(historical),/@/)
  assert.deepEqual(sent(first.content),[address])
  const incompatible=answer('A fresh reply to the original ticket',3)
  assert.equal((await reply(id,incompatible)).status,200)
  await app.until(async()=>(await status(id,incompatible.content))?.state==='recipient_changed')
  stopped(await status(id,incompatible.content))
  assert.deepEqual(sent(incompatible.content),[])
  const fresh=answer('A new answer for ticket two')
  assert.equal((await reply(other,fresh)).status,200)
  await app.until(()=>sent(fresh.content).length)
  assert.deepEqual(sent(fresh.content),[next])
  const lost=answer('Please confirm the new date',2)
  mail.mode='lost'
  const count=mail.attempts
  await reply(other,lost)
  await app.until(async()=>(await status(other,lost.content))?.state==='uncertain')
  mail.mode='deliver'
  await app.configure({})
  assert.equal((await reply(other,lost)).data.duplicate,true)
  await app.scheduled()
  assert.equal(mail.attempts,count+1)
  assert.equal((await status(other,lost.content)).state,'uncertain')
  await native(management+'/contacts/'+before.contact_id,{provided_email:address},'PUT')
  const reviewed=answer('A reviewed follow-up',4)
  assert.equal((await reply(id,reviewed)).status,200)
  await app.until(()=>sent(reviewed.content).length)
  assert.deepEqual(sent(reviewed.content),[address])
  assert.deepEqual(sent(incompatible.content),[])
 }finally{await app.close()}
})

test('a queued inquiry, a committed staff reply and the final claim all refuse requester reassignment',async()=>{
 const {app,projectId,widgetKey,allowedOrigin,create,patch,receive,reply,get,sent,status,mail,native,management}=await desk()
 try{
  const replacement=await create('replacement@sender.example.test')
  const control=await receive({from:'steady@sender.example.test'})
  await app.scheduled()
  const unchanged=answer('This queued answer is still authorized')
  await reply(control,unchanged,interrupt)
  assert.deepEqual(sent(unchanged.content),[])
  await patch(control,{priority:'high'})
  await app.configure({});await app.scheduled()
  assert.deepEqual(sent(unchanged.content),['steady@sender.example.test'])
  assert.equal((await reply(control,unchanged)).data.duplicate,true)
  assert.deepEqual(sent(unchanged.content),['steady@sender.example.test'])
  await app.configure({MAIL_MODE:'off'})
  const visitor=await app.ok('/api/identity/widget/session',{headers:{Origin:allowedOrigin},body:{widgetKey,email:'ask@sender.example.test'}})
  const widget=await app.ok('/api/conversations',{token:visitor.token,body:{projectId}})
  const question=answer('A private inquiry',0)
  await app.ok('/api/conversations/'+widget.id+'/messages',{token:visitor.token,body:question})
  await patch(widget.id,{requester_id:replacement})
  const jobs=await app.takeJobs()
  assert.ok(jobs.some(j=>j.type==='outbox.recover'))
  await app.configure({MAIL_MODE:undefined})
  assert.deepEqual((await app.runJobs(jobs)).retried,[])
  await app.scheduled()
  assert.deepEqual(sent(question.content),[])
  assert.ok(!mail.sent.some(e=>e.body.to.includes('replacement@sender.example.test')))
  const outcome=(await native(management+'/notification-triggers')).outcomes.find(o=>o.conversation_id===widget.id&&o.event==='request_received')
  assert.equal(outcome?.state,'recipient_changed')
  for(const during of [false,true]){
   const id=await receive({from:'before-'+during+'@sender.example.test'})
   await app.scheduled()
   const body=answer('Private answer '+during)
   await reply(id,body,during?race(id,replacement):interrupt)
   if(!during)await patch(id,{requester_id:replacement})
   await app.until(async()=>(await get(id)).contact_id===replacement)
   await app.configure({})
   await app.scheduled()
   stopped(await status(id,body.content))
   assert.deepEqual(sent(body.content),[])
   assert.equal((await reply(id,body)).data.duplicate,true)
  }
 }finally{await app.close()}
})

test('schedules keep the requester and address from planning even without a new message revision',async()=>{
 const {app,create,patch,receive,get,schedule,planned,sent,native,management}=await desk()
 try{
  const replacement=await create('replacement@sender.example.test'),rows=[]
  for(const change of ['none','requester','preference','restored']){
   const from=change+'@sender.example.test',id=await receive({from})
   const original=await get(id),row=await schedule(id,'Scheduled answer '+change)
   rows.push({row,from,change,id})
   if(change==='requester'||change==='restored')await patch(id,{requester_id:replacement})
   if(change==='restored')await patch(id,{requester_id:original.contact_id})
   if(change==='preference')await native(management+'/contacts/'+original.contact_id,{provided_email:'later@sender.example.test'},'PUT')
   assert.equal((await get(id)).revision,original.revision)
  }
  await app.configure({})
  for(let i=0;i<3;i++)await app.scheduled({'x-test-clock':'advance'},{after:120000})
  for(const {row,from,change,id} of rows){
   const settled=await planned(row.id),ok=change==='none'
   assert.equal(settled.state,ok?'sent':'cancelled',settled.reason)
   if(!ok)assert.match(settled.reason,/review.*requester/i)
   assert.deepEqual(sent(row.body),ok?[from]:[])
   assert.equal((await get(id)).revision,ok?2:1)
  }
 }finally{await app.close()}
})

import {sponsoredAudience} from '../helpers/email/publication-sponsor.mjs'
test('sponsored mail keeps canonical From through a preference change and refuses reassignment and Stop',sponsoredAudience)

test('a requester change during fan-out leaves acceptance intact and stops the remaining participant',async()=>{
 const {app,mail,receive,reply,sent,status,patch,create,get,management,native,address}=await desk()
 try{
  const cc='colleague@sender.example.test',id=await receive({cc:[cc],replyTo:address}),requester=(await get(id)).contact_id
  await app.scheduled()
  const first=answer('Please check both addresses')
  await reply(id,first)
  await app.until(async()=>(await status(id,first.content))?.state==='sent')
  assert.deepEqual(sent(first.content),[address,cc])
  const next=answer('This update has two intended recipients',2)
  const replacement=await create('replacement@sender.example.test')
  let release,started=false
  const gate=new Promise(resolve=>{release=resolve})
  mail.respond=async entry=>{
   if(entry.body.text.includes(next.content)&&entry.body.to.includes(address)){started=true;await gate}
  }
  const posting=reply(id,next)
  try{
   await app.until(()=>started)
   await patch(id,{requester_id:replacement})
  }finally{release()}
  assert.equal((await posting).status,200)
  await app.until(async()=>(await status(id,next.content))?.state==='recipient_changed')
  const partial=await status(id,next.content)
  stopped(partial)
  assert.match(partial.detail,/accepted 1/)
  await app.configure({});await app.scheduled()
  assert.deepEqual(sent(next.content),[address])
  assert.deepEqual(sent(first.content),[address,cc])
  assert.match((await status(id,first.content)).detail,/not the current requester/)
  await native(management+'/contacts/'+requester,{provided_email:'new@sender.example.test'},'PUT')
  const grants=()=>app.sql('SELECT 1 FROM email_reply_grants WHERE conversation_id=? AND recipient=?',id,address)
  assert.equal((await grants()).length,1)
  await native(management+'/contacts/'+requester+'/erase',{})
  assert.equal((await grants()).length,0)
  const erased=await app.sql(`SELECT d.state,d.recipient,d.subject FROM email_deliveries d
   JOIN notification_delivery_contacts s ON s.delivery_id=d.id WHERE s.contact_id=? AND s.destination='reply_to'`,requester)
  assert.equal(erased.length,2)
  for(const row of erased)assert.deepEqual(row,{state:'sent',recipient:'',subject:''})
 }finally{await app.close()}
})

import {publicationUpgrade} from '../helpers/email/publication-upgrade.mjs'
test('upgrade preserves earlier claims and stops ambiguous work without guessing an address',publicationUpgrade)

test('a workflow notification follows the customer message journal even if planned after reassignment',async()=>{
 const {app,projectId,dashboard,native,management,receive,create,patch,sent,to}=await desk()
 try{
  const replacement=await create('replacement@sender.example.test')
  const message='We received your inquiry.'
  const {rule}=await native(dashboard+'/workflow-rules',{name:'Confirm receipt',kind:'event',event_kind:'customer_reply',
   conditions:{all:[{field:'priority',op:'eq',value:'normal'}]},actions:[{type:'notify',kind:'customer_update',message}]})
  await native(dashboard+'/workflow-rules/'+rule.id+'/publish',{})
  const from='original@sender.example.test'
  await receive({from,replyTo:'private@reply.example.test'})
  await app.scheduled()
  assert.deepEqual(sent(message),[from])
  const body={from:'later@sender.example.test',to,messageId:'<late@sender.example.test>',subject:'Question',text:'Please help.'}
  await app.call('/api/integrations/email/inbound',{token:'fixture-gateway',body,headers:interrupt})
  const row=await app.first("SELECT m.conversation_id FROM messages m JOIN contacts ct ON ct.id=m.actor_id WHERE m.project_id=? AND ct.email=?",projectId,body.from)
  assert.ok(row)
  await patch(row.conversation_id,{requester_id:replacement})
  await app.configure({})
  await app.scheduled();await app.scheduled()
  const {outcomes}=await native(management+'/notification-triggers')
  assert.doesNotMatch(JSON.stringify(outcomes),/@/)
  assert.deepEqual(sent(message),[from])
  const notices=await app.sql('SELECT state,detail FROM workflow_notifications WHERE conversation_id=?',row.conversation_id)
  assert.equal(notices.length,1)
  assert.equal(notices[0].state,'cancelled')
  assert.match(notices[0].detail,/review.*requester/i)
 }finally{await app.close()}
})

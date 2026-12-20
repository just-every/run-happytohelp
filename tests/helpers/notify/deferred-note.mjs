import assert from 'node:assert/strict'
import {mailApp,recipients} from '../email/app.mjs'

// Only the transport is intercepted. Change the actual profile and confirm
// through the new inbox while the previously captured mail is dormant.
export async function deferredNoteMail(){
 const {app,mail}=await mailApp()
 try{
  const w=await app.seedWorkspace('deferred-notes'),p=w.projectId,user=w.users.operator,peer=w.users.admin
  const base='/api/management/projects/'+p,owner={token:w.tokens.owner},operator={token:w.tokens.operator}
  const contact=(await app.ok(base+'/contacts',{...owner,body:{name:'Synthetic requester'}})).data
  const {id}=await app.ok('/api/conversations',{...owner,body:{projectId:p,contactId:contact.id}})
  const path='/api/dashboard/projects/'+p+'/conversations/'+id
  const follow=user_ids=>app.ok(path+'/followers',{...owner,method:'PUT',body:{user_ids}})
  const note=async(target=user)=>(await app.ok(path+'/notes',{...owner,body:{content:target?'Review @[Teammate](user:'+target+')':'Private update'}})).data.id
  const preference=email=>app.ok(base+'/notification-preferences',{...operator,method:'PUT',body:{preferences:[{kind:'mention',inbox:true,email}]}})
  const inbox=async()=> (await app.ok(base+'/notification-inbox',operator)).data
  const row=(event,recipient=user)=>app.first('SELECT * FROM notification_inbox WHERE conversation_id=? AND user_id=? AND instr(id,?)>0',id,recipient,event)
  const sent=()=>mail.sent.filter(entry=>entry.body.subject.startsWith('Support ticket ')).flatMap(entry=>recipients(entry.body))
  const old=(await app.first('SELECT email FROM users WHERE id=?',user)).email,next='moved-notes@example.test'
  const profile=await app.ok('/api/management/profile?projectId='+p,{...operator,method:'PUT',body:{name:'Synthetic teammate',email:next}})
  assert.equal(profile.data.pending_email,next)
  const confirm=mail.sent.find(entry=>recipients(entry.body).includes(next))?.body.text.match(/confirm-email\?token=([a-f0-9]{64})/)?.[1]
  assert.ok(confirm)
  const before=await note()
  assert.deepEqual(sent(),[old],'unconfirmed changes leave the current inbox in use')
  const previous=await row(before)
  await app.configure({MAIL_MODE:'off'})
  await follow([peer,user])
  const staleFollower=await note(null)
  assert.equal((await row(staleFollower)).kind,'follower')
  assert.equal((await row(staleFollower)).state,'awaiting_provider')
  const stale=await note()
  for(const target of [user,peer])assert.equal((await row(stale,target)).state,'awaiting_provider')
  await app.ok('/api/identity/email-change/confirm',{body:{token:confirm}})
  const current=await note()
  assert.equal((await row(current)).email_address,next)
  await follow([user])
  await app.configure({MAIL_MODE:undefined})
  await app.scheduled()
  assert.deepEqual(sent(),[old,next],'only the new event is sent after confirmation')
  assert.deepEqual(await row(before),previous)
  const suppressed=await row(stale)
  assert.equal(suppressed.email_address,old)
  assert.equal(suppressed.state,'complete')
  assert.equal((await row(stale,peer)).state,'complete')
  assert.ok((await inbox()).some(item=>item.id===suppressed.id),'independent inbox entry survives suppression')
  assert.equal((await row(staleFollower)).state,'complete')
  for(const notice of [suppressed,await row(staleFollower),await row(stale,peer),await row(current,peer)])assert.equal(await app.first('SELECT id FROM email_deliveries WHERE id=?',notice.id),null)
  assert.ok(await app.first('SELECT id FROM email_deliveries WHERE id=? AND recipient=?',(await row(current)).id,next))
  await app.configure({MAIL_MODE:'off'})
  const disabled=await note()
  assert.equal((await row(disabled)).state,'awaiting_provider')
  await preference(false)
  await app.configure({MAIL_MODE:undefined})
  await app.scheduled()
  assert.equal((await row(disabled)).state,'complete')
  assert.ok((await inbox()).some(item=>item.id.includes(disabled)))
  await preference(true)
  await app.configure({})
  await app.scheduled()
  assert.deepEqual(sent(),[old,next],'restart and preference restoration do not replay suppressed events')
  mail.respond=()=>{throw new Error('Response lost after acceptance')}
  const lost=await note()
  assert.equal((await row(lost)).state,'uncertain')
  mail.respond=null
  await app.configure({})
  await app.scheduled()
  assert.deepEqual(sent(),[old,next,next])
  assert.equal((await row(lost)).state,'uncertain')
 }finally{await app.close()}
}

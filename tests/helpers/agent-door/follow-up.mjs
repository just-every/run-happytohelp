import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {accessToken,autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const reply='happytohelp.conversations.reply',read='happytohelp.conversations.read'

export async function followUpChecks({app,native,owner,context,rpc,call,adopt,check,argsFor,widgetTicket,emailTicket,mail}){
 const project=owner.projectId,management=`/api/management/projects/${project}`
 const close=async id=>{
  const {ticket}=(await call(read,{id})).result
  assert.equal((await call('happytohelp.conversations.status',{id,version:ticket.ticket_version,status_id:'closed',idempotency_key:randomUUID()})).outcome,'done')
 }
 const followups=id=>app.sql('SELECT conversation_id FROM ticket_followups WHERE original_id=?',id)
 const closedArgs=async(id,content)=>({...await argsFor(id,content),follow_up:true})
 const refusal=async args=>{
  const {data}=await rpc('tools/call',{name:reply,arguments:args})
  return data.result._meta['com.runeditrun/error']
 }
 const messages=async id=>(await native(`/api/conversations/${id}/messages`)).messages

 await check('solving a ticket with two questions and one reply first names the messages, then follows the agent\'s word',async()=>{
  await adopt()
  const status='happytohelp.conversations.status',{id,from}=await emailTicket('two-matters')
  const second=await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer safety-test-inbound'},
   body:{from,to:'safety-inbound@example.test',subject:'Wrong name on my bill',messageId:'<safety-second-matter@example.test>',text:'Can you change it?'}})
  assert.equal(second.conversationId,id)
  assert.equal((await call(reply,await argsFor(id,'It ships on Friday.'))).outcome,'done')
  const {ticket}=(await call(read,{id})).result,solve={id,version:ticket.ticket_version,status_id:'solved'}
  const {data}=await rpc('tools/call',{name:status,arguments:{...solve,idempotency_key:randomUUID()}}),error=data.result._meta['com.runeditrun/error']
  assert.equal(error.code,'invalid_arguments')
  const questions=(await messages(id)).filter(message=>message.actor_role==='contact')
  assert.equal(questions.length,2);for(const question of questions)assert.ok(JSON.stringify(error).includes(question.id))
  assert.ok(!JSON.stringify(error).includes('Wrong name'),'the refusal carries ids, not the customer\'s words')
  assert.equal((await native(`/api/conversations/${id}`)).status_category,'open')
  assert.equal((await call(status,{...solve,leave_unanswered:true,idempotency_key:randomUUID()})).outcome,'done')
  assert.equal((await native(`/api/conversations/${id}`)).status_category,'solved')
 })

 await check('a reply to a closed ticket waits for approval, then reaches the customer once on its one linked follow-up',async()=>{
  await adopt()
  const {id,from}=await emailTicket('closed-followup'),content='The parcel label is fixed now.'
  await close(id)
  const args=await closedArgs(id,content),{follow_up,...plain}=args
  const before=await native(`/api/conversations/${id}`)
  assert.equal((await call(reply,{...plain,idempotency_key:randomUUID()})).code,'ticket_closed_followup_required')
  await adopt({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'autonomous'},{id:'external-review',class:'external',do:'approval',approver:['sponsor'],wait:'PT1H'}]})
  const held=(await rpc('tools/call',{name:reply,arguments:args})).data.result
  assert.equal(held.resultType,'input_required')
  assert.deepEqual(await followups(id),[],'nothing opens before the yes')
  const headers={Origin:app.origin,Cookie:'h2h_session='+owner.token},path='/agents/api/approvals/'+held._meta['com.runeditrun/approval'].id
  const {approval}=await app.ok(path,{headers})
  assert.ok(approval.summary.items.some(item => item.includes(content)))
  assert.ok(approval.summary.items.some(item=>/follow-up/i.test(item)))
  assert.deepEqual(approval.summary.recipients,[from])
  assert.equal((await app.ok(path+'/approve',{headers,body:{revision:approval.revision,summary_sha256:approval.summary_sha256,yes:approval.yes}})).approval.state,'executed')
  const sent=(await call(reply,args)).result.message,opened=await followups(id)
  assert.deepEqual(opened,[{conversation_id:sent.conversation_id}])
  assert.notEqual(sent.conversation_id,id)
  assert.equal((await call(reply,args)).result.message.id,sent.id,'a replay returns the same reply')
  await adopt()
  // A new call, as an agent that lost its earlier answer would make, is sent to the ticket which exists.
  assert.deepEqual(await refusal({...args,idempotency_key:randomUUID()}).then(({code,conversation_id,fields})=>[code,conversation_id??fields?.conversation_id]),['followup_exists',sent.conversation_id])
  assert.equal((await followups(id)).length,1)
  const delivered=()=>mail().filter(item=>item.text?.includes(content))
  assert.deepEqual(delivered().map(item=>item.to),[[from]])
  assert.equal(sent.email_status.state,'sent')
  const after=await native(`/api/conversations/${id}`)
  assert.deepEqual([after.status_category,after.revision,after.last_message_id],['closed',before.revision,before.last_message_id],'the closed ticket is final')
  const {ticket,messages:turns}=(await call(read,{id:sent.conversation_id})).result
  assert.equal(ticket.status_category,'open');assert.equal(ticket.assigned_to,owner.userId);assert.equal(ticket.subject,after.subject)
  assert.equal(turns.length,1);assert.ok(turns[0].prepared_by)
  // The customer answers that mail, and the agent carries on there with an ordinary reply.
  const answer=await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer safety-test-inbound'},
   body:{from,to:'safety-inbound@example.test',subject:'Re: '+delivered()[0].subject,messageId:'<safety-followup-answer@example.test>',text:'It arrived, thank you.'}})
  assert.equal(answer.conversationId,sent.conversation_id)
  const next=await call(reply,await argsFor(sent.conversation_id,'Glad it arrived.'))
  assert.equal(next.outcome,'done')
  assert.equal(next.result.message.conversation_id,sent.conversation_id)
 })

 await check('Pause, a blocked customer and a customer who got there first each stop a follow-up whole',async()=>{
  const {id}=await emailTicket('followup-refused')
  assert.equal((await call(reply,await closedArgs(id))).code,'ticket_not_closed')
  await close(id)
  const before=mail().length,args=await closedArgs(id)
  await adopt(autonomousPolicy(),{paused:true})
  assert.equal((await call(reply,args)).code,'agents_paused')
  await adopt()
  const contact=(await native(`/api/conversations/${id}`)).contact_id
  const blocked=value=>app.db.prepare("UPDATE contacts SET metadata_json=json_set(metadata_json,'$.is_blocked',json(?)) WHERE id=?").bind(value,contact).run()
  await blocked('1')
  assert.equal((await call(reply,{...args,idempotency_key:randomUUID()})).code,'recipient_unavailable')
  await blocked('0')
  assert.deepEqual(await followups(id),[])
  const other=(await emailTicket('followup-first')).id
  const raced=(await rpc('tools/call',{name:reply,arguments:{...args,idempotency_key:randomUUID()}},undefined,{
   'x-test-statement':'INSERT OR IGNORE INTO conversations',
   'x-test-before-statement':`INSERT INTO ticket_followups(id,project_id,original_id,conversation_id,command_key,created_at) VALUES('first','${project}','${id}','${other}','customer',1)`,
  })).data.result
  assert.equal(raced._meta['com.runeditrun/error'].code,'revision_conflict')
  assert.deepEqual(await followups(id),[{conversation_id:other}])
  assert.equal((await messages(id)).length,1);assert.equal((await messages(other)).length,1)
  assert.equal(mail().length,before)
 })

 await check('an email opt-out still stops the mail of a follow-up',async()=>{
  const {id}=await emailTicket('followup-opt-out')
  await app.db.prepare("UPDATE contacts SET metadata_json=json_set(metadata_json,'$.portal_notification_emails',0) WHERE id=?").bind((await native(`/api/conversations/${id}`)).contact_id).run()
  await close(id)
  const before=mail().length,sent=await call(reply,await closedArgs(id))
  assert.equal(sent.outcome,'done')
  assert.equal(mail().length,before)
  assert.notEqual(sent.result.message.email_status.state,'sent')
 })

 await check('the requester’s address says whether it is proven, only for a grant that may read customers',async()=>{
  const narrow=await accessToken(context,{scope:'happytohelp.conversations.read happytohelp.context.read'})
  const contextRead='happytohelp.context.read'
  const proof=async id=>{
   const ticket=(await call(read,{id})).result.ticket,packet=(await call(contextRead,{id})).result
   assert.deepEqual(packet.requester_email,ticket.requester_email)
   assert.equal(packet.requester.id,ticket.requester_id)
   assert.equal((await call(read,{id},narrow)).result.ticket.requester_email,undefined)
   assert.deepEqual(Object.keys((await call(contextRead,{id},narrow)).result),['context'])
   const {address,verified,basis,detail}=ticket.requester_email
   assert.ok(detail)
   return [address,verified,basis]
  }
  const id=await widgetTicket(),contact=(await native(`/api/conversations/${id}`)).contact_id,email='safety-proof@example.test'
  assert.deepEqual(await proof(id),[null,false,'no_address'])
  await app.db.prepare('UPDATE contacts SET email=? WHERE id=?').bind(email,contact).run()
  assert.deepEqual(await proof(id),[email,false,'recorded'])
  const flag=(name,value)=>app.db.prepare(`UPDATE contacts SET metadata_json=json_set(metadata_json,'$.${name}',json(?)) WHERE id=?`).bind(value,contact).run()
  await flag('email_unproven','1');assert.deepEqual(await proof(id),[email,false,'typed']);await flag('email_unproven','0')
  await flag('unverified_sender','1');assert.deepEqual(await proof(id),[email,false,'unauthenticated_mail']);await flag('unverified_sender','0')
  await app.db.prepare("INSERT INTO move_in_origins VALUES(?,'contact',?,'zendesk','synthetic','{}','1')").bind(project,contact).run()
  assert.deepEqual(await proof(id),[email,false,'imported'])
  await app.db.prepare('INSERT INTO portal_identities(project_id,email,contact_id,verified_at) VALUES(?,?,?,?)').bind(project,email,contact,Date.now()).run()
  assert.deepEqual(await proof(id),[email,true,'signed_in_session'])
  // A later change of address does not inherit the old address's proof.
  await app.db.prepare("UPDATE contacts SET email='safety-proof-new@example.test' WHERE id=?").bind(contact).run()
  assert.deepEqual(await proof(id),['safety-proof-new@example.test',false,'imported'])
  await app.db.prepare('DELETE FROM portal_identities WHERE contact_id=?').bind(contact).run()
  await app.db.prepare('DELETE FROM move_in_origins WHERE target_id=?').bind(contact).run()
 })
}

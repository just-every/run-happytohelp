import assert from 'node:assert/strict'
import {mailApp,recipients} from './app.mjs'

const MINUTE=60000,HOUR=60*MINUTE
const waiting='The mail provider refused this email for now; it will be sent again automatically'

/** The mail provider refuses mail for a while. Each customer still gets the answer once, by the same command and in
 * order, unless it is no longer wanted; what never leaves is told to the owner, to who wrote it and to who has the ticket, once each. */
export async function providerRefusalJourney(){
 const {app,mail,gateway,close}=await mailApp(),taken=new Map();let provider='down'
 // As Resend: a key it knows returns its first result, the same key with other content is refused.
 mail.respond=({headers,body})=>{
  const key=headers['idempotency-key'],content=JSON.stringify(body)
  if(body.text.includes('A third'))return new Response(null,{status:502})
  if(provider==='down'||typeof provider==='function'&&provider(body))return Response.json({name:'daily_quota_exceeded'},{status:429})
  if(taken.has(key)&&taken.get(key)!==content)return Response.json({name:'invalid_idempotent_request'},{status:409})
  const again=taken.has(key);taken.set(key,content)
  return provider==='answer lost'&&!again?new Response(null,{status:502}):Response.json({id:'re-'+key})
 }
 try{
  await app.db.batch([app.db.prepare("INSERT INTO users VALUES('boss','boss@example.com','Owner',1)"),app.db.prepare("INSERT INTO memberships VALUES('p','boss','owner')"),
   ...['mate','other'].flatMap(who=>[app.db.prepare("INSERT INTO users VALUES(?,?,?,1)").bind(who,who+'@example.com',who),app.db.prepare("INSERT INTO memberships VALUES('p',?,'operator')").bind(who)])])
  const token='operator-token'
  const write=async who=>{
   const response=await gateway({from:who+'@example.com',to:'inbound@example.com',subject:'Question of '+who,text:'Where is my parcel?',messageId:`<question-${who}@example.com>`,headers:{}})
   assert.equal(response.status,201);await app.drainJobs();return (await response.json()).conversationId
  }
  const delivery=id=>app.first('SELECT state,error FROM email_deliveries WHERE id=?',id)
  const answer=async(ticket,content)=>{
   const head=await app.first('SELECT revision,last_message_id FROM conversations WHERE id=?',ticket)
   const {message}=await app.ok(`/api/conversations/${ticket}/messages`,{token,body:{localId:crypto.randomUUID(),content,expectedRevision:head.revision,expectedLastMessageId:head.last_message_id}}),id=`message:${message.id}:notification`
   await app.until(async()=>{const row=await delivery(id);return row&&(row.state!=='sending'||row.error)},{message:'the provider has answered'})
   return id
  }
  const later=async(ms,times=2)=>{app.ahead=ms;for(let i=0;i<times;i++){await app.scheduled();await app.drainJobs()}app.ahead=0}
  const tries=content=>mail.sent.filter(entry=>entry.body.text.includes(content))

  const ann=await write('ann'),first=await answer(ann,'First answer.'),second=await answer(ann,'Second answer.')
  const bob=await write('bob'),replaced=await answer(bob,'Replaced answer.')
  const cat=await write('cat'),unwanted=await answer(cat,'Unwanted answer.')
  const dan=await write('dan');provider='answer lost';const lost=await answer(dan,'Answer whose receipt was lost.')
  provider='down';const eve=await write('eve'),never=await answer(eve,'Answer that never leaves.'),also=await answer(eve,'Another that never leaves.')
  const hal=await write('hal'),third=await answer(hal,'A third that never leaves.')
  // Bob's ticket came in by an import, and the answer to it was written here.
  await app.sql("INSERT INTO move_in_conversations(conversation_id,project_id,vendor,source_id,subject,source_state,source_channel) VALUES(?,'p','zendesk','7','Question of bob','open','email')",bob)
  await app.sql("INSERT INTO move_in_message_sources(message_id,project_id,author_json,source_id,time_provenance) SELECT id,'p','{}','7-1','source' FROM messages WHERE conversation_id=? AND actor_role='contact'",bob)
  for(const id of [first,second,replaced,unwanted,lost,never])assert.deepEqual(await delivery(id),{state:'sending',error:waiting})

  // Back to the previous version for a while: its upkeep retires every waiting mail as of unknown outcome. After the
  // update they wait again. A mail whose outcome really is unknown stays so.
  const unknown='the worker stopped during a send; check the provider before resending'
  await app.sql("UPDATE email_deliveries SET state='uncertain',error=? WHERE state='sending'",unknown)
  await app.sql("INSERT INTO email_deliveries(id,project_id,recipient,subject,intent_hash,state,provider_id,error,created_at,updated_at) SELECT id||':copy',project_id,recipient,subject,intent_hash,state,'trying:refused',error,created_at,updated_at FROM email_deliveries WHERE id=?",never)
  await app.configure({});await app.scheduled()
  for(const id of [first,second,replaced,unwanted,lost,never])assert.deepEqual(await delivery(id),{state:'sending',error:waiting})
  assert.deepEqual(await delivery(never+':copy'),{state:'uncertain',error:unknown})
  // A scheduled reply waits like any other and says so. One that began to wait before an update, in the words of then, goes on.
  const plan=async(who,body)=>{
   const ticket=await write(who),head=await app.first('SELECT revision,last_message_id FROM conversations WHERE id=?',ticket),url='/api/management/projects/p/workflow-schedules'
   const {id}=(await app.ok(url,{token,body:{kind:'reply',conversation_id:ticket,due_at:Date.now()+HOUR,timezone:'UTC',body,owner_id:'op',expected_revision:head.revision,expected_last_message_id:head.last_message_id}})).data
   await app.sql('UPDATE workflow_schedules SET due_at=1 WHERE id=?',id)
   return async()=>{const {state,reason}=(await app.ok(`${url}?conversation_id=${ticket}`,{token})).data.find(row=>row.id===id);return [state,reason]}
  }
  const planned=await plan('fay','Planned answer.'),older=await plan('gus','Answer planned before.'),waits=['sending','The email with this reply has not left yet. It will be sent again automatically']
  await app.scheduled();await app.drainJobs()
  assert.deepEqual([await planned(),await older()],[waits,waits])
  await app.sql("UPDATE workflow_schedules SET reason='Mail delivery is waiting for sending authority to be restored' WHERE body='Answer planned before.'")

  // The provider still refuses: another try a minute later, then fewer.
  await later(MINUTE+1000);assert.equal(tries('First answer.').length,2)
  await later(MINUTE+2000);assert.equal(tries('First answer.').length,2)

  // Meanwhile one customer gets another answer and one asks not to be written to.
  await app.sql("UPDATE contacts SET metadata_json=json_set(metadata_json,'$.do_not_write',json_object('at',?,'message_id','','conversation_id','','by',json('{}'))) WHERE email='cat@example.com'",Date.now())
  provider=body=>body.text.includes('never leaves')
  assert.equal((await delivery(await answer(bob,'Newer answer.'))).state,'sent')
  await later(HOUR,3)
  for(const [id,content] of [[first,'First answer.'],[second,'Second answer.'],[lost,'receipt was lost']]){
   assert.deepEqual(await delivery(id),{state:'sent',error:null},content)
   assert.equal(new Set(tries(content).map(entry=>entry.headers['idempotency-key'])).size,1,'every try is the same command')
  }
  assert.deepEqual([await planned(),await older()],[['sent',null],['sent',null]])
  for(const content of ['Planned answer.','Answer planned before.'])assert.equal([...taken.values()].filter(sent=>sent.includes(content)).length,1,content)
  const arrived=[...taken.values()].filter(content=>/First|Second/.test(content)).map(content=>JSON.parse(content).text.match(/First|Second/)[0])
  assert.deepEqual(arrived,['First','Second'],'answers arrive in the order they were written')
  assert.deepEqual([(await delivery(replaced)).state,(await delivery(unwanted)).state],['failed','failed'])
  assert.match((await delivery(replaced)).error,/later answer/)
  assert.ok(![...taken.values()].some(content=>/Replaced|Unwanted/.test(content)))

  // The owner reads of the ticket that came in by an import too: the answer was written here.
  const heard=who=>[...taken.values()].map(content=>JSON.parse(content)).filter(body=>recipients(body).includes(who+'@example.com')&&body.text.includes('did not take')),owner=()=>heard('boss')
  for(const who of ['boss','op'])assert.deepEqual(heard(who).map(body=>[body.text.includes(bob),body.text.includes('the customer may not have it')]),[[true,true]],who)

  // The provider keeps the key for a day. Before that the answers fail for good. While it takes nothing, the owner's mail
  // waits too, and then one mail names every answer.
  provider=body=>body.text.includes('never leaves')||recipients(body).includes('boss@example.com')
  // Eve's ticket now belongs to a teammate, Hal's to the owner, who is told of it anyway.
  for(const [ticket,who] of [[eve,'mate'],[hal,'boss']])await app.sql('UPDATE conversations SET assigned_to=? WHERE id=?',who,ticket)
  await later(24*HOUR);const last=tries('never leaves').length
  assert.deepEqual([(await delivery(never)).state,(await delivery(also)).state,(await delivery(third)).state],['failed','failed','uncertain'])
  assert.match((await delivery(third)).error,/may have taken/,'a 502 never said that nothing was taken')
  assert.equal(owner().length,1);assert.equal(tries('did not take').filter(entry=>recipients(entry.body).includes('boss@example.com')).length,2,'a refused mail to the owner is not tried again within the hour')
  provider='up'
  await later(26*HOUR);assert.equal(tries('never leaves').length,last)
  // One notice for each answer and person: the owner, who wrote it, and who has the ticket now. Nobody else hears of it.
  const told=await app.sql("SELECT conversation_id,user_id,count(*) answers FROM notification_inbox WHERE kind='answer_not_sent' GROUP BY 1,2 ORDER BY 1,2")
  assert.deepEqual(told,[[bob,1,['boss','op']],[eve,2,['boss','mate','op']],[hal,1,['boss','op']]].sort(([a],[b])=>a<b?-1:1).flatMap(([conversation_id,answers,people])=>people.map(user_id=>({conversation_id,user_id,answers}))))
  await later(28*HOUR);const [,named,...more]=owner()
  assert.deepEqual(more,[]);assert.equal(named.subject,'3 answers were not sent')
  assert.ok(named.text.includes(hal));assert.match(named.text,new RegExp(`\\(2 answers\\): \\S*${eve}`))
  // The mails of an hour apart name each answer to each of them once, also to the owner who has Hal's ticket.
  const answers=who=>heard(who).map(body=>Number(body.text.match(/did not take (?:an answer|(\d+) answers)/)[1]??1)).reduce((sum,count)=>sum+count,0)
  assert.deepEqual(['boss','op','mate','other'].map(answers),[4,4,2,0]);assert.ok(heard('mate').every(body=>body.text.includes(eve)))
 }finally{await close()}
}

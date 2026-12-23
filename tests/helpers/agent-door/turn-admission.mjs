import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sha,startApp,applyMigrations} from '../../journeys/kit/app.mjs'
import {opened,reply,list,read} from './turn-fixture.mjs'

// the winning widget question owns one opening, file metadata and a stable relay outcome
export async function widgetFile(fixture){
 const {app,visitor,submit,state,messages,rpc,wire,ledger}=fixture
 const v=await visitor(),{id,token}=v
 const upload=async name=>app.ok('/api/conversations/'+id+'/media',{token,raw:true,headers:{'X-Filename':name,'Content-Type':'text/plain'},body:'no bytes in read'})
 const file=await upload('question.txt')
 await upload('unrelated.txt')
 const input={localId:randomUUID(),content:'',mediaIds:[file.id],expectedRevision:0}
 assert.equal(wire.length,0)
 const submissions=await Promise.all([submit(v,input),submit(v,input)])
 const {message}=submissions[0]
 assert.equal(submissions[1].message.id,message.id)
 assert.equal(submissions.filter(r=>r.duplicate).length,1)
 assert.equal((await submit(v,input)).duplicate,true)
 const row=await state(message.id)
 assert.equal(row.origin,'widget')
 assert.equal(row.event_type,opened)
 assert.equal(row.state,'pending')
 // Simulate stale private and foreign media links to this very same message.
 const {p,owner}=fixture
 await app.db.batch([
  app.db.prepare("INSERT INTO conversation_notes VALUES('note',?,?,'private',1)").bind(id,owner.userId),
  app.db.prepare("INSERT INTO media VALUES('private',?,?,?,'note','internal.txt','text/plain',1,?,1)").bind(p,id,message.actor_id,message.id),
  app.db.prepare("INSERT INTO conversation_note_media VALUES('note','private')"),
  app.db.prepare("INSERT INTO media VALUES('wrong','foreign',?,?,'foreign','wrong.txt','text/plain',1,?,1)").bind(id,message.actor_id,message.id),
 ])
 const waiting=(await rpc(list,{needs_reply:true})).conversations[0]
 assert.equal(waiting.needs_reply_message_id,message.id)
 const exact=await rpc(read,{id,needs_reply_message_id:message.id})
 assert.deepEqual(exact.attachments,[{filename:'question.txt',content_type:'text/plain',size:16}])
 assert.equal(exact.messages[0].customer_turn.action,'opened')
 const [native]=await messages(id)
 // The agent reads the stored turn, with an ISO time beside each of its numbers.
 const turn=exact.messages[0].customer_turn
 assert.deepEqual({...turn,...native.customer_turn},turn)
 assert.equal(turn.received_at_iso,new Date(native.customer_turn.received_at).toISOString())
 assert.deepEqual(native.media.map(f=>f.filename),['question.txt'])
 assert.deepEqual((await rpc(read,{id})).attachments.map(f=>f.filename),['question.txt'])
 // The ticket's own address is the only link.
 const {url,...ticket}=exact.ticket
 assert.equal(url,`${app.origin}/projects/${p}/conversations/${id}`)
 assert.doesNotMatch(JSON.stringify({...exact,ticket}),/unrelated|no bytes|object_key|https?:|event_key/)
 assert.ok(!JSON.stringify(exact).includes(file.id))
 assert.ok(!JSON.stringify(exact).includes(row.event_key))
 const customer=await app.ok('/api/conversations/'+id+'/messages',{token})
 assert.equal(customer.messages[0].customer_turn,undefined)
 assert.equal(customer.messages[0].author,undefined)
 assert.equal(customer.original_requester,undefined)
 assert.ok(!JSON.stringify(customer).includes(exact.ticket.original_requester.ref))
 await app.tick()
 assert.equal((await state(message.id)).state,'recorded')
 await app.scheduled()
 assert.equal(wire.length,1)
 assert.ok(ledger.get(row.event_key)===opened)
 await app.db.prepare("UPDATE contacts SET metadata_json=json_set(metadata_json,'$.is_erasing',1) WHERE project_id=? AND id=?").bind(p,message.actor_id).run()
 assert.equal(await rpc(read,{id,needs_reply_message_id:message.id}),'subject_erasure_in_progress')
}

// API creation and append are machine turns even when a direct reply has identical visitor authorship
export async function apiReply(fixture){
 const {app,native,manage,p,state,messages,submit,wire,rpc}=fixture
 const machine=await native(manage+'/connections/tokens',{body:{name:'Synthetic source',source_product:'orders',scopes:['conversations:create','messages:append']}})
 const api=(path,body)=>app.ok('/api/v1/conversations'+path,{token:machine.token,body,headers:{'Idempotency-Key':'synthetic-request'}})
 const create=()=>api('',{requester:{email:'shopper@example.test'},subject:'Synthetic ticket',body:'From a machine'})
 const {data:{id}}=await create()
 assert.equal((await create()).data.id,id)
 const append=()=>api('/'+id+'/append',{kind:'customer',localId:'append',content:'Same content'})
 const {data:added}=await append()
 assert.equal((await append()).duplicate,true)
 await api('/'+id+'/append',{kind:'note',localId:'private',content:'Private note'})
 const receipt=await app.first(`SELECT m.id,m.actor_id FROM api_appends a JOIN messages m ON m.project_id=a.project_id
  AND m.id=json_extract(a.response_json,'$.data.id') AND m.conversation_id=json_extract(a.response_json,'$.data.conversation_id')
  WHERE a.project_id=? AND m.conversation_id=? AND a.local_id='append'`,p,id)
 assert.equal(receipt.id,added.id)
 assert.equal((await state(added.id)).origin,'api_append')
 assert.equal((await rpc(read,{id,needs_reply_message_id:added.id})).messages[0].customer_turn.origin,'api_append')
 const source=()=>app.first('SELECT ticket_source FROM conversations WHERE id=?',id)
 assert.equal((await source()).ticket_source,'customer_reply')
 // Seed only the fixture session. Both subsequent writes pass real Worker admission.
 const token=randomUUID()
 await app.db.prepare("INSERT INTO sessions(token_hash,actor_id,project_id,role,contact_id,expires_at) VALUES(?,?,?,'contact',?,?)")
  .bind(sha(token),receipt.actor_id,p,receipt.actor_id,Date.now()+3600000).run()
 const input={localId:'api:looks-like-a-machine',content:'Same content',expectedRevision:2,origin:'api_create'}
 const {message}=await submit({token,id},input)
 assert.equal((await submit({token,id},input)).duplicate,true)
 assert.equal((await source()).ticket_source,'customer_reply')
 const authors=await app.sql('SELECT a.kind FROM message_authorship a JOIN messages m ON a.message_id=m.id AND a.project_id=m.project_id WHERE m.conversation_id=? AND m.revision IN (2,3)',id)
 assert.deepEqual(authors,[{kind:'visitor'},{kind:'visitor'}])
 const turns=(await messages(id)).map(m=>m.customer_turn)
 assert.deepEqual(turns.map(t=>t.origin),['api_create','api_append','widget'])
 assert.deepEqual(turns.map(t=>t.event_type),[null,null,reply])
 assert.equal((await state(message.id)).action,'appended')
 const seen=(await rpc(read,{id})).messages.map(m=>m.customer_turn)
 assert.deepEqual(seen.map((turn,index)=>({...turn,...turns[index]})),seen)
 await app.scheduled()
 assert.deepEqual(wire.map(w=>w.event.type),[reply])
}

// suspended and automatic email, original receipt day, linked follow-up and redelivery
export async function reviewedMail(fixture){
 const {app,native,mail,state,manage,wire,rpc}=fixture
 const auto=await mail({headers:{'Auto-Submitted':'auto-replied'}})
 const id=auto.conversationId
 assert.equal((await state(auto.message.id)).origin,'automatic_email')
 const first=await mail({conversationId:id})
 assert.equal((await state(first.message.id)).event_type,reply)
 const messageId=randomUUID(),input={messageId,conversationId:id,headers:{'X-Spam-Flag':'YES'}}
 const held=await mail(input)
 assert.equal(held.state,'suspended')
 const receiptDay=Date.now()-86400000
 await app.db.prepare('UPDATE inbound_emails SET created_at=? WHERE id=?').bind(receiptDay,messageId).run()
 const release=Date.now()
 const recovered=await native(manage+'/suspended/'+held.suspendedId+'/recover',{body:{conversationId:id}})
 assert.equal(recovered.conversationId,id)
 const admitted=await app.first(`SELECT m.id,b.delivered_at,c.ticket_source FROM inbound_emails r JOIN messages m
  ON m.id=r.message_id AND r.project_id=m.project_id AND m.conversation_id=r.conversation_id
  JOIN conversation_outbox b ON b.message_id=m.id JOIN conversations c ON c.id=m.conversation_id WHERE r.id=?`,messageId)
 assert.ok(admitted.delivered_at)
 assert.equal(admitted.ticket_source,'email')
 assert.equal(wire.length,0)
 const turn=(await rpc(read,{id,needs_reply_message_id:admitted.id})).messages[0].customer_turn
 assert.equal(turn.origin,'recovered_email')
 assert.equal(turn.received_at,receiptDay)
 assert.ok(turn.released_at>=release&&turn.committed_at>=turn.released_at)
 assert.equal(turn.event_type,reply)
 assert.equal((await mail(input,200)).duplicate,true)
 // A release cannot promote an initial inbox walk or an uncertain sender.
 for(const [flag,value,origin] of [['mailbox_baseline',1,'mailbox_history'],['sender_verified',0,'unknown']]){
  const old={...input,messageId:randomUUID()}
  const suspended=await mail(old)
  await app.db.prepare("UPDATE inbound_emails SET evidence_json=json_set(evidence_json,?,?) WHERE id=? AND state='suspended'")
   .bind('$.'+flag,value,old.messageId).run()
  await native(manage+'/suspended/'+suspended.suspendedId+'/recover',{body:{conversationId:id}})
  const saved=await app.first('SELECT t.origin,t.state FROM inbound_emails r JOIN customer_turns t ON t.message_id=r.message_id WHERE r.id=?',old.messageId)
  assert.deepEqual(saved,{origin,state:'excluded'})
 }
 await app.db.prepare("UPDATE conversations SET status_category='closed',status_id='closed' WHERE id=?").bind(id).run()
 const closed={conversationId:id,messageId:randomUUID()}
 const follow=await mail(closed)
 assert.notEqual(follow.conversationId,id)
 assert.ok(await app.first('SELECT 1 FROM ticket_followups WHERE original_id=? AND conversation_id=?',id,follow.conversationId))
 assert.equal((await state(follow.message.id)).action,'followup')
 assert.equal((await state(follow.message.id)).event_type,opened)
 assert.equal((await mail(closed,200)).duplicate,true)
 await app.scheduled()
 assert.deepEqual(wire.map(r=>r.event.type),[reply,reply,opened])
}

// merge refusal leaves no turn, undo and retry use the winning admission, erasure retires pending work
export async function mergeErasure(fixture){
 const {app,native,mail,desk,manage,state,wire,rpc}=fixture
 const source=await mail({}),target=await mail({from:'second@example.test'})
 const id=source.conversationId,destination=desk+target.conversationId
 const ticket=async id=>(await native(desk+id+'/ticket')).data
 const merged=(await native(destination+'/merge',{body:{source_id:id,source_version:(await ticket(id)).ticket_version,
  target_version:(await ticket(target.conversationId)).ticket_version}})).data
 const messageId=randomUUID(),body={messageId,conversationId:id}
 await mail(body,500)
 const failed=await app.first('SELECT state,created_at,message_id FROM inbound_emails WHERE id=?',messageId)
 assert.equal(failed.state,'failed')
 assert.equal(failed.message_id,null)
 assert.equal((await app.sql('SELECT message_id FROM customer_turns')).length,2)
 assert.equal((await native(destination+'/merges/'+merged.id+'/undo',{body:{}})).data.undone,true)
 const won=await mail(body)
 const turn=await state(won.message.id)
 assert.equal(turn.received_at,failed.created_at)
 assert.equal(turn.event_type,reply)
 assert.equal((await mail(body,200)).duplicate,true)
 assert.equal((await app.sql('SELECT message_id FROM customer_turns')).length,3)
 await native(manage+'/contacts/'+won.message.actor_id+'/erase',{body:{}})
 assert.equal(await state(won.message.id),null)
 assert.equal(await state(source.message.id),null)
 assert.equal(await rpc(read,{id,needs_reply_message_id:won.message.id}),'not_found')
 await app.scheduled()
 assert.deepEqual(wire.map(r=>r.event.type),[opened])
 assert.ok(wire[0].event.idempotency_key===(await state(target.message.id)).event_key)
}

// historical rows stay inert, a new customer turn on imported history appends once
export async function importedHistory(fixture){
 const {app,visitor,submit,state,wire,messages,p,rpc}=fixture
 const v=await visitor(),id=v.id
 await app.db.batch([
  app.db.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
   SELECT 'old',project_id,id,'old',contact_id,'contact','Imported question',1,100 FROM conversations WHERE id=?`).bind(id),
  app.db.prepare("INSERT INTO move_in_message_sources VALUES('old',?,'{}','prior',NULL,'unknown')").bind(p),
  app.db.prepare("INSERT INTO move_in_conversations VALUES(?,?,'zendesk','prior','Prior issue','open','email')").bind(id,p),
  app.db.prepare("UPDATE conversations SET revision=1,last_message_id='old' WHERE id=?").bind(id),
 ])
 assert.equal(await state('old'),null)
 assert.deepEqual((await messages(id))[0].customer_turn,{origin:'imported'})
 assert.deepEqual((await rpc(read,{id})).ticket.original_requester,{kind:'unknown'})
 const {message}=await submit(v,{localId:randomUUID(),expectedRevision:1,content:'New question'})
 assert.equal((await state(message.id)).event_type,reply)
 await app.scheduled()
 assert.deepEqual(wire.map(r=>r.event.type),[reply])
}

// form, portal and staff activity retain their own source without conferring a new customer read
export async function portalForm(fixture){
 const {app,native,p,manage,wire,messages}=fixture
 const email='portal@example.test',token=sha(randomUUID()),expires=Date.now()+3600000
 const person=(await native(manage+'/contacts',{body:{name:'Synthetic portal',email}})).data
 await app.db.batch([
  app.db.prepare("INSERT INTO sessions(token_hash,actor_id,project_id,role,contact_id,expires_at) VALUES(?,?,?,'contact',?,?)")
   .bind(sha(token),person.id,p,person.id,expires),
  app.db.prepare("INSERT INTO portal_identities VALUES(?,?,?,?)").bind(p,email,person.id,Date.now()),
  app.db.prepare("INSERT INTO portal_session_proofs VALUES(?,?,?,?,?)").bind(sha(token),p,person.id,email,expires),
 ])
 const headers={Cookie:'h2h_portal='+token,Origin:app.origin},path='/api/portal/'+p+'/tickets'
 const body={localId:randomUUID(),subject:'Question',message:'Can you help?'}
 const submit=()=>app.ok('/api/forms/'+p+'/contact/submissions',{headers,body})
 const {ticket}=await submit()
 assert.equal((await submit()).duplicate,true)
 const url=path+'/'+ticket.id
 const portalReply=()=>app.ok(url+'/reply',{headers,body:{localId:'second',expectedRevision:1,content:'More details'}})
 assert.equal((await portalReply()).duplicate,false)
 assert.equal((await portalReply()).duplicate,true)
 const visible=await app.ok(url,{headers})
 assert.ok(visible.messages.every(m=>!Object.hasOwn(m,'customer_turn')))
 await native('/api/conversations/'+ticket.id+'/messages',{body:{localId:'staff',expectedRevision:2,content:'Staff reply'}})
 const transcript=await messages(ticket.id)
 assert.deepEqual(transcript.map(m=>m.customer_turn?.origin),['form','portal',undefined])
 const portalInput={...body,formId:'contact',localId:randomUUID()}
 const portalCreate=()=>app.ok(path,{headers,body:portalInput})
 const created=await portalCreate()
 assert.equal((await portalCreate()).duplicate,true)
 const another=created.ticket.id
 assert.equal((await messages(another))[0].customer_turn.origin,'portal_form')
 await app.db.prepare("UPDATE conversations SET resolved_at=?,status_id='solved',status_category='solved' WHERE id=?").bind(Date.now(),another).run()
 assert.ok((await app.ok(path+'/'+another+'/reopen',{headers,body:{expectedRevision:1}})).reopened)
 assert.equal((await messages(another)).length,1)
 await app.scheduled()
 assert.deepEqual(wire.map(w=>w.event.type),[opened,reply,opened])
}

// A retained pre-upgrade store supplies only facts it can still prove.
export async function upgrade(){
 const migration='370_customer_turns.sql'
 const app=await startApp({migrate:name=>name<migration,cf:{country:'AU'},captureQueue:true})
 try{
  const {projectId:p,tokens}=await app.seedWorkspace('upgrade')
  await app.db.batch([
   app.db.prepare("INSERT INTO contacts(id,project_id,created_at) VALUES('prior',?,1)").bind(p),
   app.db.prepare("INSERT INTO conversations(id,project_id,contact_id,created_at,updated_at,revision,last_message_id) VALUES('ticket',?,'prior',1,2,2,'second')").bind(p),
   ...['first','second'].map((id,i)=>app.db.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
    VALUES(?,?,'ticket',?,'prior','contact','Prior message',?,2)`).bind(id,p,'api:'+id,i+1)),
   ...[['first','elsewhere'],['second','ticket']].map(([id,conversation_id])=>app.db.prepare("INSERT INTO api_appends VALUES(?,'original','machine',?,'digest',?,'prior')")
    .bind(p,id,JSON.stringify({data:{id,conversation_id}}))),
  ])
  const before=await app.sql('SELECT * FROM messages ORDER BY revision')
  await applyMigrations(app.db,name=>name===migration)
  assert.deepEqual(await app.sql('SELECT * FROM messages ORDER BY revision'),before)
  assert.deepEqual(await app.sql('SELECT * FROM customer_turns'),[])
  await applyMigrations(app.db,name=>name>migration)
  assert.deepEqual(await app.sql('SELECT * FROM messages ORDER BY revision'),before)
  const {messages,original_requester}=await app.ok('/api/conversations/ticket/messages',{token:tokens.owner})
  assert.deepEqual(messages.map(m=>m.customer_turn),[{origin:'unknown'},{origin:'api_append'}])
  assert.deepEqual(original_requester,{kind:'unknown'})
  assert.deepEqual(messages.map(m=>m.author),[{kind:'unknown'},{kind:'unknown'}])
  assert.deepEqual(await app.sql('SELECT * FROM ticket_contact_origins'),[])
  await app.db.batch([
   app.db.prepare("INSERT INTO api_conversations(conversation_id,project_id,credential_id,credential_name,source_product) VALUES('ticket',?,'machine','machine','orders')").bind(p),
   app.db.prepare(`INSERT INTO api_requests(project_id,source_product,key_digest,body_digest,claim,created_at,conversation_id,contact_id,status,response_json)
    VALUES(?,'orders','first','digest','claim',1,'ticket','prior',201,'{"data":{"id":"ticket"}}')`).bind(p),
  ])
  const matched=await app.ok('/api/conversations/ticket/messages',{token:tokens.owner})
  assert.deepEqual(matched.messages.map(m=>m.customer_turn),[{origin:'api_create'},{origin:'api_append'}])
  await app.tick()
  assert.equal(app.requests.length,0)
 }finally{await app.close()}
}

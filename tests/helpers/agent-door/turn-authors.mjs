import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {applyMigrations,sha} from '../../journeys/kit/app.mjs'
import {read} from './turn-fixture.mjs'

/** A store from before contacts had an origin. The table of 386 is there: every request that stops or resumes agents reads it. */
export const beforeOrigins=name=>name<'373_ticket_contact_origins.sql'||name==='386_business_asks.sql'

// Only the prior mailbox binding and pending one-use challenge are fixtures.
// The portal consumes the challenge and performs its own reconciliation.
async function verifyMailbox({app,native,manage,p},email){
 const canonical=(await native(manage+'/contacts',{body:{name:'Portal customer'}})).data.id
 const token=sha(randomUUID())
 await app.db.batch([
  app.db.prepare('UPDATE contacts SET email=? WHERE id=? AND project_id=?').bind(email,canonical,p),
  app.db.prepare('INSERT INTO portal_identities VALUES(?,?,?,?)').bind(p,email,canonical,Date.now()),
  app.db.prepare("INSERT INTO portal_links VALUES(?,?,?,'/',?,NULL)").bind(sha(token),p,email,Date.now()+60000),
 ])
 const result=await app.call('/api/portal/'+p+'/access/verify?token='+token)
 assert.equal(result.status,303)
 return {canonical,headers:{Cookie:result.headers.get('set-cookie').split(';')[0],Origin:app.origin}}
}

export async function turnAuthors(f){
 const {app,native,p,rpc,mail,desk,manage,owner,messages}=f
 const from='first@example.test',cc='second@example.test',text='Same question'
 // Admit a real turn on the retained .106 schema. Even a complete email
 // receipt and an apparently matching current requester prove no author ref.
 const prior=await mail({from:'retained@example.test',text})
 const old={id:prior.conversationId},waiting={...old,needs_reply_message_id:prior.message.id}
 const stored=await app.first('SELECT * FROM messages WHERE id=?',prior.message.id)
 await applyMigrations(app.db,name=>!beforeOrigins(name))
 assert.deepEqual(await app.first('SELECT * FROM messages WHERE id=?',prior.message.id),stored)
 for(const args of [old,waiting]){
  const result=await rpc(read,args)
  assert.deepEqual(result.ticket.original_requester,{kind:'unknown'})
  assert.deepEqual(result.messages.map(m=>[m.id,m.author,m.customer_turn.origin]),[[prior.message.id,{kind:'unknown'},'email']])
 }
 const recent=await mail({from:'retained@example.test',conversationId:old.id,text})
 const continued=await rpc(read,old)
 assert.deepEqual(continued.ticket.original_requester,{kind:'unknown'})
 assert.deepEqual(continued.messages[0].author,{kind:'unknown'})
 assert.equal(continued.messages[1].id,recent.message.id)
 assert.equal(continued.messages[1].author.kind,'contact')

 // Malformed historical actor keys must never resolve into another workspace.
 const foreign=await app.seedWorkspace('other-authors')
 const outsider=(await app.ok('/api/management/projects/'+foreign.projectId+'/contacts',{
  token:foreign.tokens.owner,body:{name:'Foreign customer'},
 })).data.id
 await app.db.batch([
  ...[['operator',foreign.users.owner],['contact',outsider]].map(([role,actor],index)=>app.db.prepare(
   'INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) VALUES(?,?,?,?,?,?,?,?,?)'
  ).bind(role,p,old.id,role,actor,role,text,3+index,Date.now())),
  app.db.prepare("UPDATE conversations SET revision=4,last_message_id='contact' WHERE id=?").bind(old.id),
 ])
 const malformed=await rpc(read,old)
 assert.deepEqual(malformed.messages.slice(2).map(m=>[m.actor_id,m.author]),[[null,{kind:'unknown'}],[null,{kind:'unknown'}]])
 assert.equal(await rpc(read,{...old,needs_reply_message_id:'contact'}),'not_found')
 for(const value of [outsider,foreign.users.owner])assert.ok(!JSON.stringify(malformed).includes(value))

 // A legacy role without a recorded writer cannot acquire one from
 // today's membership, even if the actor key now names a local user.
 await app.db.batch([
  app.db.prepare("UPDATE messages SET actor_id=? WHERE project_id=? AND id='operator'").bind(owner.userId,p),
  app.db.prepare("INSERT INTO message_authorship(message_id,project_id,kind,source_kind,recorded_at) VALUES('operator',?,'unknown','legacy_import',?)").bind(p,Date.now()),
 ])
 const legacy=(await rpc(read,old)).messages[2]
 assert.deepEqual([legacy.id,legacy.actor_id,legacy.author],['operator',null,{kind:'unknown'}])

 const first=await mail({from,cc:[cc],text,replyTo:'routing@example.test'})
 const id=first.conversationId,second=await mail({from:cc,conversationId:id,text})
 const original=first.message.actor_id,participant=second.message.actor_id
 assert.notEqual(original,participant)
 const path='/api/portal/'+p+'/tickets/'+id
 const full=()=>rpc(read,{id}),exact=message=>rpc(read,{id,needs_reply_message_id:message})
 const identity=m=>[m.id,m.revision,m.author]
 await native(desk+id+'/notes',{body:{content:'Private observation'}})
 const before=await full(),opening=before.ticket.original_requester,other=before.messages[1].author
 assert.equal(before.ticket.requester_id,original)
 assert.doesNotMatch(JSON.stringify(before),/Private observation|@example\.test/)
 for(const author of [opening,other]){
  assert.equal(author.kind,'contact')
  assert.match(author.ref,/^[a-f0-9]{32}$/)
 }
 assert.notEqual(opening.ref,other.ref)
 assert.deepEqual(before.messages.map(m=>m.content),[text,text])
 const expected=[[first.message.id,1,opening],[second.message.id,2,other]]
 assert.deepEqual(before.messages.map(identity),expected)
 assert.deepEqual((await exact(second.message.id)).messages.map(identity),[expected[1]])
 const history=await native('/api/conversations/'+id+'/messages')
 assert.deepEqual(history.messages.map(identity),expected)
 assert.deepEqual(history.original_requester,opening)
 const {canonical,headers}=await verifyMailbox(f,from)
 assert.notEqual(canonical,original)
 assert.deepEqual(await app.first('SELECT canonical_id FROM mailbox_contact_aliases WHERE project_id=? AND contact_id=?',p,original),{canonical_id:canonical})
 const merged=await full()
 assert.equal(merged.ticket.requester_id,canonical)
 assert.equal(merged.messages[0].actor_id,canonical)
 assert.deepEqual(merged.ticket.original_requester,opening)
 assert.deepEqual(merged.messages.map(identity),expected)
 assert.ok(!JSON.stringify(merged).includes(original),'retired identity stays private')
 const portal=await app.ok(path,{headers})
 assert.equal(portal.messages.length,2)
 assert.deepEqual(portal.messages.map(m=>m.author),['customer','customer'])
 assert.doesNotMatch(JSON.stringify(portal),/original_requester|customer_turn|author_json/)
 for(const {ref} of [opening,other])assert.ok(!JSON.stringify(portal).includes(ref))
 const input={localId:randomUUID(),content:text,expectedRevision:2}
 const post=()=>app.ok(path+'/reply',{headers,body:input})
 assert.equal((await post()).duplicate,false)
 assert.equal((await post()).duplicate,true)
 const next=await full(),third=next.messages[2]
 assert.equal(third.actor_id,canonical)
 assert.equal(third.author.kind,'contact')
 assert.match(third.author.ref,/^[a-f0-9]{32}$/)
 assert.equal(new Set([opening.ref,other.ref,third.author.ref]).size,3)
 expected.push([third.id,3,third.author])
 await native(desk+id+'/ticket',{method:'PATCH',body:{expected_version:next.ticket.ticket_version,requester_id:participant,assigned_to:owner.userId}})
 assert.equal((await app.call(path,{headers})).status,404)
 await native(manage+'/contacts/'+canonical,{method:'PUT',body:{email:'edited@example.test'}})
 const moved=await full(),selected=await exact(third.id)
 for(const result of [moved,selected]){
  assert.equal(result.ticket.requester_id,participant)
  assert.equal(result.ticket.assigned_to,owner.userId)
  assert.deepEqual(result.ticket.original_requester,opening)
  assert.doesNotMatch(JSON.stringify(result),/@example\.test/)
 }
 assert.deepEqual(moved.messages.map(identity),expected)
 assert.deepEqual(selected.messages.map(identity),[expected[2]])
 const fourth=await mail({from:cc,conversationId:id,text})
 expected.push([fourth.message.id,4,other])
 await native('/api/conversations/'+id+'/messages',{body:{expectedRevision:4,localId:randomUUID(),content:'Staff answer'}})
 const answered=await full(),staff=answered.messages.at(-1)
 assert.equal(staff.actor_id,owner.userId)
 assert.deepEqual(staff.author,{kind:'staff'})
 assert.equal(staff.prepared_by,undefined)
 assert.deepEqual(answered.messages.slice(0,4).map(identity),expected)
 assert.deepEqual((await messages(id)).map(identity),answered.messages.map(identity))
 const buckets=(await native(desk+id+'/buckets')).data
 assert.deepEqual(buckets.flatMap(bucket=>bucket.messages).map(identity),answered.messages.map(identity))
 const consent=randomUUID()
 const signed=()=>f.callTool(read,{id},consent)
 assert.deepEqual((await signed()).data.result.structuredContent.messages.map(identity),answered.messages.map(identity))
 const denied=async request=>{
  const {status,data}=await request()
  assert.ok([401,403].includes(status)||data.result?.isError===true)
  assert.equal(data.result?.structuredContent,undefined)
  assert.ok(!JSON.stringify(data).includes(opening.ref))
 }
 await f.revokeConsent(consent)
 await denied(signed)
 await f.setPaused(true)
 await denied(()=>f.callTool(read,{id}))
 await f.setPaused(false)
 await native(manage+'/contacts/'+canonical+'/erase',{body:{}})
 const erased=await full()
 assert.deepEqual(erased.ticket.original_requester,{kind:'unknown'})
 for(const index of [0,2]){
  assert.equal(erased.messages[index].content,'')
  assert.deepEqual(erased.messages[index].author,{kind:'unknown'})
 }
 assert.deepEqual(erased.messages[1].author,other)
 assert.deepEqual(erased.messages[3].author,other)
 for(const value of [original,canonical,opening.ref,third.author.ref])assert.ok(!JSON.stringify(erased).includes(value),'no erased identity')
 assert.deepEqual(await app.sql('SELECT contact_id,ref FROM ticket_contact_origins WHERE conversation_id=?',id),
  [1,2].map(()=>({contact_id:participant,ref:other.ref})))
 await f.detach()
 await denied(()=>f.callTool(read,{id}))
}

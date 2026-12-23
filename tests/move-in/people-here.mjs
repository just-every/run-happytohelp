import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {followInstallation} from './follow-installation.mjs'

/** People who first wrote here also wrote in Zendesk. Their tickets come to the person here when the address is proven
 * here, and to nobody else: not to a visitor who typed it, not to a teammate, not to somebody erased meanwhile. */
export async function peopleHereJourney(){
 const f=await followInstallation({bindings:{EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:'support@example.test',INBOUND_EMAIL_TOKEN:'synthetic-inbound'},outbound:()=>Response.json({id:randomUUID()})}),{desk,call,app,owner}=f
 try{
  const people=`/api/management/projects/${owner.projectId}/contacts`
  await app.ok(`/api/management/projects/${owner.projectId}/email-settings`,{method:'PUT',token:owner.token,body:{from_name:'Synthetic Support',from_address:'support@example.test',inbound_address:'support@example.test',is_enabled:true}})
  const mail=async(from,subject,text)=>{const {data}=await app.call('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},body:{messageId:`<${randomUUID()}@example.test>`,to:'support@example.test',from,subject,text}});await f.settle();return data.conversationId}
  const [kit,bea,max,lou,owns]=['Kit','Bea','Max','Lou','Owner'].map(name=>desk.customer(name+' In Zendesk')),address=id=>desk.users.get(id).record.email
  desk.users.get(owns).record.email='owner@example.test'
  // Kit, Max and the owner wrote here by mail, which proves the address. Somebody only typed Bea's.
  await mail(`Kit Here <${address(kit)}>`,'Kettle','Where is my kettle?');await mail(address(max),'Offer','Buy my list');await mail('owner@example.test','Test','Does this work?')
  const contact=email=>app.first('SELECT id,name,email,metadata_json FROM contacts WHERE email=? ORDER BY created_at LIMIT 1',email)
  await app.ok(people,{token:owner.token,body:{name:'Typed by a visitor',email:address(bea)}})
  const typed=await contact(address(bea)),kitIs=await contact(address(kit)),maxIs=await contact(address(max))
  await app.ok(`${people}/${maxIs.id}`,{token:owner.token,method:'PUT',body:{is_blocked:true}})
  const staff=desk.agent('Desk Agent')
  const opened=[kit,bea,max,lou,owns].map(id=>desk.opens(id,'In Zendesk '+id,'Asked there by '+id));desk.writes(opened[0],staff,'Answered there');desk.users.get(kit).record.suspended=true
  const counts=()=>app.first('SELECT (SELECT count(*) FROM conversations) conversations,(SELECT count(*) FROM messages) messages,(SELECT count(*) FROM contacts) contacts'),everybody=()=>app.sql('SELECT id,name,email,external_id,is_verified,metadata_json FROM contacts ORDER BY id')
  const upload=async ids=>{const done=await f.upload(desk.file(ids));assert.equal(done.job?.state,'completed',JSON.stringify(done));return done}
  const refused=plan=>plan.rejected.map(row=>`${row.kind}/${row.sourceId} ${row.reason}`).sort(),reasons=(plan,user)=>plan.unmapped.find(row=>row.kind==='user'&&row.sourceId===String(user))?.reasons
  const before=await counts(),then=await everybody()
  const first=await upload(opened)
  const no=[[bea,opened[1]],[owns,opened[4]]].flatMap(([user,ticket])=>[`ticket/${ticket} conversation_contact_rejected`,`user/${user} native_contact_email_conflict`]).sort()
  assert.deepEqual(refused(first.plan),no,'a typed address and a teammate join nobody')
  assert.deepEqual([reasons(first.plan,kit),reasons(first.plan,max)],[['person_already_here','person_suspended_in_zendesk'],['person_already_here']])
  const owners=async()=>Object.fromEntries((await app.sql("SELECT c.contact_id,m.source_id ticket FROM move_in_conversations m JOIN conversations c ON c.id=m.conversation_id")).map(row=>[row.ticket,row.contact_id]))
  const held=await owners();assert.deepEqual([held[opened[0]],held[opened[2]],Object.keys(held).length],[kitIs.id,maxIs.id,3])
  assert.deepEqual((await everybody()).filter(row=>then.some(old=>old.id===row.id)),then,'nobody here changed: Kit keeps the name and is not suspended, Max stays blocked')
  const after=await counts();assert.deepEqual([after.conversations-before.conversations,after.contacts-before.contacts],[3,1])
  // The same records in a later file: it says who is still refused, and Kit is not among them.
  const again=await upload([...opened].reverse()),still=plan=>plan.refusedEarlier.filter(row=>row.sourceId!==String(staff)).map(row=>`${row.kind}/${row.sourceId} ${row.reason}`).sort();assert.deepEqual(await counts(),after);assert.deepEqual(still(again.plan),no)
  // A file between that names neither of them changes nothing about that, and the reason stays the one that helps.
  const between=await upload([opened[3]]),whole=await upload([opened[3],...opened.filter(id=>id!==opened[3])]);assert.deepEqual(await counts(),after);assert.deepEqual(still(whole.plan),no)
  // Undo, last file first, takes back what the files brought, and nobody.
  // Ordinary setting up is no edit of what a file brought in, so the way back stays open.
  await app.ok(`/api/management/projects/${owner.projectId}/settings`,{method:'PUT',token:owner.token,body:{name:'Renamed after moving in'}})
  for(const {plan} of [whole,between,again,first])assert.equal((await call('import.undo',{vendor:'zendesk',planId:plan.planId})).job?.state,'undone');assert.deepEqual([await counts(),await everybody()],[before,then])
  // Bea writes a mail herself. That proves the address, and her ticket comes in like the others.
  await mail(address(bea),'It is me','I also wrote in the old place');const proven=await upload(opened);assert.deepEqual(refused(proven.plan),no.filter(row=>row.includes(String(owns))||row.includes(String(opened[4]))))
  assert.notEqual((await owners())[opened[1]],undefined)
  const sha=value=>createHash('sha256').update(value).digest('hex'),review=async bytes=>{const {uploadId}=await call('import.upload',{vendor:'zendesk',name:'late.ndjson',bundleSha256:sha(bytes),totalBytes:bytes.length,totalChunks:1,index:0,chunkSha256:sha(bytes),base64:bytes.toString('base64')});return call('import.plan',{vendor:'zendesk',uploadId})}
  const apply=plan=>call('import.apply',{vendor:'zendesk',planId:plan.planId,reviewedFingerprint:plan.fingerprint})
  // Nia writes here for the first time between the review and the import: the import says so, and a new review of the same file joins the two.
  const nia=desk.customer('Nia In Zendesk'),hers=desk.opens(nia,'Lamp','Is my lamp sent?'),file=desk.file([hers]),seen=await review(file);assert.deepEqual(seen.rejected,[])
  const wrote=await mail(address(nia),'Lamp','It has not come'),then2=await counts(),{refused:changed}=await apply(seen)
  assert.deepEqual([changed?.code,changed?.planId,await counts()],['native_contact_changed_since_review',seen.planId,then2]);assert.match(changed.reason,/import\.discard/)
  assert.equal((await call('import.discard',{vendor:'zendesk',id:seen.planId})).refused,undefined);assert.equal((await apply(await review(file))).job?.state,'completed')
  assert.equal((await owners())[hers],(await app.first('SELECT contact_id FROM conversations WHERE id=?',wrote)).contact_id)
  // Somebody erased between the review and the import gets nothing back.
  const late=desk.opens(kit,'Later','One more question'),plan=await review(desk.file([late]))
  assert.deepEqual(plan.rejected,[]);await app.ok(`${people}/${kitIs.id}/erase`,{token:owner.token,body:{}})
  const tried=await apply(plan);assert.ok(tried.refused||tried.job?.state!=='completed',JSON.stringify(tried))
  assert.equal((await app.first("SELECT count(*) n FROM messages WHERE content='One more question'")).n,0)
  // The erase reached the ticket the import had given to Kit, and the kept original of it.
  const words='Asked there by '+kit;for(const table of ['messages','ik_jobs','ik_door_plan_chunks'])assert.ok(!JSON.stringify(await app.sql('SELECT * FROM '+table)).includes(words),table)
 }finally{await app.close()}
}

/** A visitor typed somebody's address in the chat here. The copy of that conversation goes on, and the other tickets of
 * the person who has the address in Zendesk stay out of it: the visitor could read them. */
export async function typedAddressJourney(){
 const f=await followInstallation(),{desk,app,owner}=f
 try{
  const bea=desk.customer('Bea In Zendesk'),staff=desk.agent('Desk Agent'),email=desk.users.get(bea).record.email,at=Date.now()-3_600_000,visitor=randomUUID(),conversation=randomUUID(),message=randomUUID()
  await app.db.prepare("INSERT INTO contacts(id,project_id,name,email,metadata_json,created_at) VALUES(?,?,'Visitor',?,'{\"email_unproven\":1}',?)").bind(visitor,owner.projectId,email,at).run()
  await app.db.prepare("INSERT INTO conversations(id,project_id,contact_id,requester_id,status_id,status_category,subject,priority,revision,last_message_id,created_at,updated_at) VALUES(?,?,?,?,'open','open','Chat','normal',1,?,?,?)").bind(conversation,owner.projectId,visitor,visitor,message,at,at).run()
  await app.db.prepare("INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) VALUES(?,?,?,?,?,'contact','Hello',1,?)").bind(message,owner.projectId,conversation,randomUUID(),visitor,at).run()
  const copy=desk.copies(bea,'Chat','happytohelp:'+conversation,[{by:bea,text:'Hello',at}]);desk.writes(copy,staff,'How can we help?');desk.writes(copy,bea,'With my kettle');const own=desk.opens(bea,'My bank account','The number is 0000')
  const done=await f.upload(desk.file([copy,own]));assert.equal(done.job?.state,'completed',JSON.stringify(done))
  assert.deepEqual(done.plan.rejected.map(row=>`${row.kind}/${row.sourceId} ${row.reason}`),[`ticket/${own} native_contact_email_conflict`])
  const said=async()=>(await app.sql('SELECT content FROM messages WHERE project_id=? AND actor_role<>\'system\' ORDER BY revision',owner.projectId)).map(row=>row.content),words=['Hello','How can we help?','With my kettle'];assert.deepEqual(await said(),words)
  // The same tickets in a later file: the status of the copy is the one it had, and nothing comes twice.
  const later=await f.upload(desk.file([own,copy]));assert.deepEqual([later.job?.state,later.plan.rejected],['completed',[]]);assert.deepEqual(await said(),words)
 }finally{await app.close()}
}

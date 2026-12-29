import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

export async function queueHistory(f,{page,ok,refused,call,list,read,requester,at}){
 const {owner,native,app}=f,p=owner.projectId,q='Follow-up about returns'
 const author=(await native('/api/management/projects/'+p+'/contacts',{body:{name:'Second participant'}})).data.id
 const append=async(id,key,revision,role,actor,content,time=at+revision)=>app.db.batch([
  app.db.prepare('INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
   .bind(key,p,id,key,actor,role,content,revision,time),
  app.db.prepare('UPDATE conversations SET revision=?,last_message_id=? WHERE id=?').bind(revision,key,id),
 ])
 await oldestFirst(f,{page,ok,refused,call,list,read,append,at})
 for(const id of ['follow','pending']){
  const status=id==='pending'?'pending':'open'
  await app.db.prepare('INSERT INTO conversations(id,project_id,contact_id,subject,status_id,status_category,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
   .bind(id,p,requester,q,status,status,at,at).run()
  await append(id,id+'-1',1,'contact',requester,'Earlier question')
  await append(id,id+'-2',2,'contact',author,'Second participant question')
  await append(id,id+'-3',3,'system','system','Later private context')
 }
 const args={q,limit:2},exact={q,id:'follow',needs_reply_message_id:'follow-2'}
 const {conversations,next_cursor}=await page(args)
 assert.equal(next_cursor,null)
 assert.equal(conversations.length,2)
 for(const row of conversations){
  assert.equal(row.reply_state,'unanswered')
  assert.equal(row.continuous_wait_since,at+1)
  assert.equal(row.latest_inbound_at,at+2)
  assert.equal(row.latest_reply_at,null)
  assert.equal(row.needs_reply_message_id,row.status==='pending'?null:'follow-2')
 }
 const result=await ok(read,exact)
 assert.equal(result.messages[0].actor_id,author)
 assert.equal(result.ticket.requester_id,requester)
 assert.equal(result.ticket.last_message_id,'follow-3')
 assert.doesNotMatch(JSON.stringify(result),/Later private context|Earlier question/)
 await append('pending','answer',4,'operator',owner.userId,'Dependent answer')
 const answered=(await page(args)).conversations[1]
 assert.deepEqual([answered.reply_state,answered.latest_reply_at],['answered',at+4])
 // A later staff reply does not establish which participant's question it addressed.
 assert.deepEqual(answered.request_resolution,{state:'unverified',customer_message_id:'pending-2'})
 assert.equal(answered.excerpt,'Second participant question')
 assert.deepEqual((await ok(read,{id:'pending'})).ticket.request_resolution,answered.request_resolution)
 const limited=await ok(list,args,await f.bearer([list],{consent:randomUUID()}))
 for(const row of limited.conversations)assert.equal(row.request_resolution.customer_message_id,null)
 const first=await page({q,limit:1}),more={q,limit:1,cursor:first.next_cursor}
 const probes=[[list,more],[read,exact]]
 const denied=async()=>{
  for(const [name,input] of probes){
   const r=await call(name,input)
   assert.ok([401,403].includes(r.status)||r.data.result?.isError)
   assert.equal(r.data.result?.structuredContent,undefined)
  }
 }
 await f.setPaused(true)
 await denied()
 await f.setPaused(false)
 await f.advanceRevision({...autonomousPolicy(),rules:[{id:'deny',class:'*',do:'blocked'}]})
 for(const [name,input] of probes)await refused(name,input,'policy_blocked')
 await f.advanceRevision(autonomousPolicy())
 assert.equal((await page(more)).next_cursor,null)
 await native('/api/management/projects/'+p+'/contacts/'+author+'/erase',{body:{}})
 for(const key of ['follow-1','follow-2'])await refused(read,{...exact,needs_reply_message_id:key},'not_found')
 await refused(read,{id:'pending',needs_reply_message_id:'pending-1'},'not_found')
 const after=await call(list,args)
 assert.doesNotMatch(JSON.stringify(after.data),/Dependent answer|Second participant question|Earlier question/)
 assert.deepEqual(after.data.result.structuredContent.conversations.map(r=>[r.reply_state,r.continuous_wait_since,r.needs_reply_message_id]),
  [['unknown',null,null],['unknown',null,null]])
 for(const row of after.data.result.structuredContent.conversations)assert.equal(row.request_resolution.customer_message_id,null)
 await append('follow',randomUUID(),5,'system','system','Gap after erasure')
 assert.equal((await page(args)).conversations[0].reply_state,'unknown')
 await f.detach()
 await denied()
}

// The last question is the one to open, even when the first unanswered one put this customer at the front.
async function oldestFirst(f,{page,ok,refused,call,list,read,append,at}){
 const {native,owner}=f,p=owner.projectId,q='Parcel collection'
 const history=async(id,turns)=>{
  const customer=(await native('/api/management/projects/'+p+'/contacts',{body:{name:id}})).data.id
  await f.app.db.prepare("INSERT INTO conversations(id,project_id,contact_id,subject,status_id,status_category,created_at,updated_at) VALUES(?,?,?,?,'open','open',?,?)")
   .bind(id,p,customer,q,at+turns[0][0],at+turns.at(-1)[0]).run()
  for(const [index,turn] of turns.entries()){
   if(!turn)continue // A missing revision leaves the history unknown.
   const [time,role='contact',author=role==='contact'?customer:owner.userId]=turn
   await append(id,id+'-'+(index+1),index+1,role,author,id+' turn '+(index+1),at+time)
  }
  return customer
 }
 const reed=await history('Reed',[[2],[11],[16]])
 await history('Cedar',[[4],[5],[9]])
 await history('Pine',[[4],[5],[7]])
 const willow=await history('Willow',[[0],[1,'owner'],[3],[8],[12]])
 await f.app.db.prepare("INSERT INTO inbound_emails(id,project_id,conversation_id,intent_hash,state,created_at,automatic,message_id,local_id) VALUES('away',?,'Willow','fixture','complete',?,1,'Willow-3','Willow-3')").bind(p,at+3).run()
 await history('Gap',[[0],null,[6]])
 const participant=await history('Answered',[[0],[1,'owner']])
 const draft='happytohelp.conversations.draft',id='Reed',exact={id,needs_reply_message_id:'Reed-3'}
 await ok(draft,{id,content:'Please confirm the parcel reference.',revision:3,last_message_id:'Reed-3',draft_id:null,idempotency_key:randomUUID()},
  await f.bearer([draft],{consent:randomUUID()}))
 await native('/api/dashboard/projects/'+p+'/conversations/'+id+'/notes',{body:{content:'Check the depot register.'}})
 const waiting={q,needs_reply:true},oldest={...waiting,oldest_first:true,limit:2}
 const ids=result=>result.conversations.map(row=>row.id)
 const recent=await page(waiting)
 assert.deepEqual(ids(recent),['Reed','Willow','Cedar','Pine','Gap'])
 const first=await page(oldest)
 assert.deepEqual(ids(first),['Reed','Cedar'])
 const [row]=first.conversations
 assert.deepEqual(row,recent.conversations[0],'sorting changes no evidence on the row')
 assert.deepEqual([row.reply_state,row.latest_reply_at,row.continuous_wait_since,row.waiting_since,row.needs_reply_message_id,row.note_count],
  ['unanswered',null,at+2,at+16,exact.needs_reply_message_id,1])
 const selected=await ok(read,exact)
 assert.equal(selected.messages[0].content,'Reed turn 3')
 assert.ok(selected.ticket.draft_waiting)
 assert.doesNotMatch(JSON.stringify([first,selected]),/confirm the parcel reference|Check the depot register/)
 const more={...oldest,cursor:first.next_cursor},second=await page(more)
 assert.deepEqual(ids(second),['Pine','Gap'])
 const listOnly=()=>f.bearer([list],{client_id:'second-reader',consent:randomUUID()})
 const limited=await ok(list,oldest,await listOnly())
 assert.deepEqual(ids(limited),ids(first))
 assert.ok(limited.conversations.every(r=>!('excerpt' in r)))
 await refused(list,more,'queue_restart_required',await listOnly())
 assert.deepEqual(ids(await ok(list,{...oldest,cursor:limited.next_cursor},await listOnly())),ids(second))
 const gap=second.conversations[1]
 assert.deepEqual([gap.reply_state,gap.continuous_wait_since,gap.waiting_since],['unknown',null,at+6])
 const last=await page({...oldest,cursor:second.next_cursor})
 assert.equal(last.next_cursor,null)
 assert.deepEqual(last.conversations.map(r=>[r.id,r.latest_reply_at,r.continuous_wait_since,r.waiting_since]),[['Willow',at+1,at+8,at+12]])
 // A change wholly beyond the consumed prefix is visible without a restart.
 await append('Willow','Willow-6',6,'contact',willow,'Is it ready?',at+15)
 const tail=await page({...oldest,cursor:second.next_cursor})
 assert.deepEqual(tail.conversations.map(r=>[r.id,r.continuous_wait_since,r.needs_reply_message_id]),[['Willow',at+8,'Willow-6']])
 // A follow-up during the walk changes the exact turn and invalidates the consumed page, but keeps the wait.
 await append(id,'Reed-4',4,'contact',reed,'Any news?',at+17)
 await refused(list,more,'queue_restart_required')
 await refused(read,exact,'not_found')
 const fresh=await page({...oldest,limit:1})
 assert.deepEqual(fresh.conversations.map(r=>[r.id,r.continuous_wait_since,r.needs_reply_message_id]),[['Reed',at+2,'Reed-4']])
 // A newly visible, longer wait crosses the boundary despite its more recent follow-up.
 await history('Alder',[[1,'contact',participant],[18]])
 await refused(list,{...oldest,limit:1,cursor:fresh.next_cursor},'queue_restart_required')
 const before=await page(oldest)
 assert.deepEqual(ids(before),['Alder','Reed'])
 // A previous participant becomes unavailable between classification and execution.
 // Even with the latest author unchanged, only the latest question is now known.
 const changed=await call(list,oldest,undefined,{'x-test-statement':'INSERT INTO agent_door_usage',
  'x-test-before-statement':"UPDATE contacts SET metadata_json=json_set(metadata_json,'$.is_blocked',1) WHERE id=(SELECT actor_id FROM messages WHERE id='Alder-1')"})
 assert.equal(changed.data.result._meta['com.runeditrun/error'].code,'native_evidence_changed')
 assert.equal(changed.data.result.structuredContent,undefined)
 await refused(list,{...oldest,cursor:before.next_cursor},'queue_restart_required')
 assert.deepEqual(ids(await page(oldest)),['Reed','Cedar'])
 const alder=(await page({...oldest,limit:10})).conversations.at(-1)
 assert.deepEqual([alder.id,alder.reply_state,alder.continuous_wait_since,alder.needs_reply_message_id],['Alder','unknown',null,'Alder-2'])
}

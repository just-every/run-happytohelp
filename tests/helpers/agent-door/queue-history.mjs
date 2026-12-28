import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

export async function queueHistory(f,{page,ok,refused,call,list,read,requester,at}){
 const {owner,native,app}=f,p=owner.projectId,q='Follow-up about returns'
 const author=(await native('/api/management/projects/'+p+'/contacts',{body:{name:'Second participant'}})).data.id
 const append=async(id,key,revision,role,actor,content)=>app.db.batch([
  app.db.prepare('INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
   .bind(key,p,id,key,actor,role,content,revision,at+revision),
  app.db.prepare('UPDATE conversations SET revision=?,last_message_id=? WHERE id=?').bind(revision,key,id),
 ])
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

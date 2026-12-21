import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {answer,interrupt} from '../email/publication.mjs'
import {validateSchema} from '../../../src/vendor/agent-base/modules/agent-door/json-schema.ts'

const list='happytohelp.conversations.list',read='happytohelp.conversations.read',version='2026-07-28'
const stopped={mail_stopped:'requester_changed'},restart='queue_restart_required'

// More stopped replies on one ticket than a list row carries, all older than
// the latest 1,000 turns. A manager walks the ticket's stopped replies to the
// end with stopped_replies_cursor and reads each one exactly. Staff replies,
// requester changes and mail jobs run through the Worker; Resend is the only
// fake and is never reached. Reads write nothing and send nothing.
export async function stoppedPagesJourney(){
 const wires=[]
 const f=await sponsorBindingFixture({withTicket:false,outbound:async request=>{
  if(request.url.startsWith('https://cloudflare-dns.com/'))return Response.json({Status:0,Answer:[{type:15,data:'10 mx.desk.example.test.'}]})
  wires.push((await request.json()).text)
  return Response.json({id:randomUUID()})
 }}),{app,owner,native,bearer}=f
 try{
  await f.connect();await f.adopt()
  const p=owner.projectId,management='/api/management/projects/'+p,dashboard='/api/dashboard/projects/'+p
  const to='support@desk.example.test',gateway=randomUUID()
  await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:randomUUID(),EMAIL_FROM:'staff@desk.example.test',INBOUND_EMAIL_TOKEN:gateway})
  await native(management+'/email-settings',{method:'PUT',body:{from_name:'Support',from_address:'staff@desk.example.test',inbound_address:to,is_enabled:true}})
  const rpc=async(method,params={},token)=>app.call('/mcp',{token:token??await bearer([list,read]),
   headers:{'Mcp-Method':method,...(params.name?{'Mcp-Name':params.name}:{}),Accept:'application/json, text/event-stream','MCP-Protocol-Version':version},
   body:{jsonrpc:'2.0',id:randomUUID(),method,params:{...params,_meta:{'io.modelcontextprotocol/protocolVersion':version}}}})
  const call=(name,args,token)=>rpc('tools/call',{name,arguments:args},token)
  const tools=(await rpc('tools/list')).data.result.tools,tool=name=>tools.find(t=>t.name===name)
  const ok=async(name,args,token)=>{
   const {status,data}=await call(name,args,token)
   assert.equal(status,200)
   const value=data.result?.structuredContent
   assert.ok(value,JSON.stringify(data.error??data.result?._meta?.['com.runeditrun/error']))
   assert.ok(validateSchema(tool(name).outputSchema,value),name+' result outside its signed schema')
   return value
  }
  const refused=async(name,args,code,token)=>{
   const {data}=await call(name,args,token)
   assert.equal(data.result?.structuredContent,undefined)
   assert.equal(data.result?._meta?.['com.runeditrun/error']?.code??data.error?.data?.code,code)
  }
  const denied=async(name,args)=>{
   const r=await call(name,args)
   assert.ok([401,403].includes(r.status)||r.data.result?.isError)
   assert.equal(r.data.result?.structuredContent,undefined)
  }
  const receive=async label=>(await app.ok('/api/integrations/email/inbound',{token:gateway,
   body:{from:label+'@buyer.example.test',to,text:'Where is my order?',subject:'Order '+label,messageId:randomUUID()}})).conversationId
  const ticket=id=>native('/api/conversations/'+id)
  const patch=async(id,body)=>native(dashboard+'/conversations/'+id+'/ticket',{method:'PATCH',body:{expected_version:(await ticket(id)).ticket_version,...body}})
  const queued=async(id,content)=>{
   await app.call('/api/conversations/'+id+'/messages',{token:owner.token,body:answer(content,(await ticket(id)).revision),headers:interrupt})
   return (await app.first('SELECT id FROM messages WHERE conversation_id=? AND content=?',id,content)).id
  }
  const settle=async()=>{await app.configure({});await app.scheduled()}
  const contact=async label=>(await native(management+'/contacts',{body:{name:'Synthetic '+label,email:label+'@new.example.test'}})).data.id
  const row=async(id,args={})=>{
   let cursor,found
   do{
    const page=await ok(list,{...stopped,...args,...(cursor?{cursor}:{})})
    found??=page.conversations.find(r=>r.id===id)
    cursor=page.next_cursor
   }while(cursor!==null)
   return found
  }
  // Every stopped reply on the ticket, newest first, through its own continuation.
  const walk=async(id,token)=>{
   const first=await row(id),pages=[first.stopped_replies]
   let next=first.stopped_replies_cursor
   while(next!==null){
    const page=await ok(list,{...stopped,stopped_replies_cursor:next},token)
    assert.deepEqual([page.conversations.map(r=>r.id),page.next_cursor],[[id],null])
    const [r]=page.conversations
    assert.ok(r.stopped_replies.length<=20)
    pages.push(r.stopped_replies)
    next=r.stopped_replies_cursor
   }
   return {first,pages,items:pages.flat()}
  }
  const ids=items=>items.map(r=>r.message_id)

  // Twenty-one replies published for the opener, a requester change, then
  // every claim stops. The replies share one creation time; revisions order them.
  const first=await contact('first'),second=await contact('second')
  const deep=await receive('deep'),other=await receive('other')
  await app.scheduled()
  const replies=[]
  for(let i=1;i<=21;i++)replies.push(await queued(deep,'Stopped answer '+i))
  const otherStop=await queued(other,'Stopped answer elsewhere')
  await patch(deep,{requester_id:first});await patch(other,{requester_id:first})
  await settle()
  const sent=()=>wires.filter(text=>text.includes('Stopped answer'))
  assert.deepEqual(sent(),[])
  await app.db.prepare('UPDATE messages SET created_at=(SELECT min(created_at) FROM messages WHERE id IN (SELECT value FROM json_each(?))) WHERE id IN (SELECT value FROM json_each(?))')
   .bind(JSON.stringify(replies),JSON.stringify(replies)).run()
  // 1,000 later synthetic system turns push every reply out of the transcript window.
  await app.db.batch([
   app.db.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at,bucket_id)
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<1000)
    SELECT 'later-'||c.id||'-'||i,c.project_id,c.id,'later-'||i,'system','system','Synthetic later activity '||i,c.revision+i,?+i,m.bucket_id
    FROM n,conversations c JOIN messages m ON m.id=? WHERE c.id=?`).bind(Date.now(),replies[0],deep),
   app.db.prepare('UPDATE conversations SET revision=revision+1000 WHERE id=?').bind(deep),
  ])
  const newest=[...replies].reverse()

  // The failure: the row carries the newest 20 and a count of 21, and the
  // transcript holds only the latest 1,000 turns, so the oldest stop is nowhere.
  const before=await row(deep),transcript=await ok(read,{id:deep})
  assert.equal(before.stopped_reply_count,21)
  assert.deepEqual(ids(before.stopped_replies),newest.slice(0,20))
  assert.equal(transcript.messages.length,1000)
  assert.ok(replies.every(id=>!transcript.messages.some(m=>m.id===id)))
  assert.equal(new Set(before.stopped_replies.map(r=>r.created_at)).size,1)
  assert.equal(new Set(before.stopped_replies.map(r=>r.requester_changed_at)).size,1)
  assert.equal(typeof before.stopped_replies_cursor,'string','Stop '+replies[0]+' is past the row and the transcript window, with no continuation')

  // Continuation to exhaustion, then the exact read of every stop.
  const effects=()=>Promise.all(['messages','conversations','email_deliveries','conversation_outbox','notification_publications','ticket_history',
   'conversation_reads','conversation_notes','notification_inbox','operator_notifications','contacts'].map(t=>app.sql('SELECT * FROM '+t+' ORDER BY rowid')))
  const quiet=await effects(),network=app.requests.length
  const all=await walk(deep)
  assert.deepEqual(all.pages.map(p=>p.length),[20,1])
  assert.deepEqual(ids(all.items),newest)
  assert.deepEqual(all.items.map(r=>r.message_revision),[...all.items.map(r=>r.message_revision)].sort((a,b)=>b-a))
  assert.equal(typeof all.first.stopped_replies_cursor,'string')
  assert.deepEqual(await walk(deep),all)
  for(const item of all.items){
   const [m]=(await ok(read,{id:deep,stopped_message_id:item.message_id})).messages
   assert.deepEqual([m.id,m.revision,m.mail_stopped],[item.message_id,item.message_revision,{reason:'requester_changed',stopped_at:item.stopped_at,requester_changed_at:item.requester_changed_at}])
   assert.equal(m.email_status.state,'recipient_changed')
  }
  const oldest=(await ok(read,{id:deep,stopped_message_id:replies[0]})).messages[0]
  assert.equal(oldest.content,'Stopped answer 1')
  assert.doesNotMatch(JSON.stringify(all),/@|Stopped answer/)
  // Another ticket's stop stays on its own row and its own exact read.
  const otherRow=await row(other)
  assert.deepEqual([otherRow.stopped_reply_count,ids(otherRow.stopped_replies),otherRow.stopped_replies_cursor],[1,[otherStop],null])
  await refused(read,{id:other,stopped_message_id:replies[0]},'not_found')
  await refused(read,{id:deep,stopped_message_id:otherStop},'not_found')
  const ordinary=await ok(list,{})
  assert.ok(ordinary.conversations.every(r=>!('stopped_replies_cursor' in r)))
  assert.deepEqual(await effects(),quiet)
  assert.equal(app.requests.length,network)

  // A continuation belongs to its ticket, this filter and current access.
  const cursor=all.first.stopped_replies_cursor,[,anchor,target,mac]=cursor.split('.')
  const forged=[`s1.${anchor}.${Buffer.from(other).toString('base64url')}.${mac}`,`s1.${Number(anchor)+1}.${target}.${mac}`,cursor.slice(0,-1)+(cursor.endsWith('0')?'1':'0'),`s1.${anchor}.ff.${mac}`,'v1.20.'+'0'.repeat(32)+'.'+'0'.repeat(64)]
  for(const value of forged)await refused(list,{...stopped,stopped_replies_cursor:value},restart)
  for(const args of [{stopped_replies_cursor:cursor},{...stopped,stopped_replies_cursor:cursor,q:'deep'},{...stopped,stopped_replies_cursor:cursor,limit:1},
   {...stopped,stopped_replies_cursor:cursor,needs_reply:true},{...stopped,stopped_replies_cursor:cursor,cursor:'v1.1.'+'0'.repeat(32)+'.'+'0'.repeat(64)}])await refused(list,args,'invalid_arguments')
  await refused(list,{...stopped,stopped_replies_cursor:cursor},'insufficient_scope',await bearer([read]))

  // Intervening changes: unrelated ticket work, then a newer stop, land
  // mid-walk. The held cursor keeps its place; a fresh row shows the new stop first.
  await patch(deep,{priority:'high'})
  await native(dashboard+'/conversations/'+deep+'/notes',{body:{content:'Synthetic private note'}})
  const late=await queued(deep,'Stopped answer 22')
  await patch(deep,{requester_id:second})
  await settle()
  const held=(await ok(list,{...stopped,stopped_replies_cursor:cursor})).conversations[0]
  assert.deepEqual([held.stopped_reply_count,ids(held.stopped_replies),held.stopped_replies_cursor],[22,[replies[0]],null])
  assert.deepEqual(ids((await walk(deep)).items),[late,...newest])
  assert.deepEqual(sent(),[])

  // Pause, policy, Stop and revocation refuse the continuation like any list page.
  const probe={...stopped,stopped_replies_cursor:cursor}
  await f.setPaused(true)
  await denied(list,probe)
  await f.setPaused(false)
  await f.advanceRevision({...autonomousPolicy(),rules:[{id:'deny',class:'*',do:'blocked'}]})
  await refused(list,probe,'policy_blocked')
  await f.advanceRevision(autonomousPolicy())
  await app.db.prepare('UPDATE bs_settings SET stopped=1 WHERE singleton=1').run()
  await denied(list,probe)
  await app.db.prepare('UPDATE bs_settings SET stopped=0 WHERE singleton=1').run()
  assert.equal((await ok(list,probe)).conversations[0].stopped_replies[0].message_id,replies[0])

  // Erasing the requester the 21 were published for removes their evidence;
  // the held cursor then finds nothing older. Erasing the current requester
  // hides the ticket and the cursor is refused.
  const opener=(await app.first('SELECT actor_id FROM messages WHERE conversation_id=? AND revision=1',deep)).actor_id
  await native(management+'/contacts/'+opener+'/erase',{body:{}})
  const after=(await ok(list,probe)).conversations[0]
  assert.deepEqual([after.stopped_reply_count,after.stopped_replies,after.stopped_replies_cursor],[1,[],null])
  await refused(read,{id:deep,stopped_message_id:replies[0]},'not_found')
  assert.deepEqual(ids((await row(deep)).stopped_replies),[late])
  await native(management+'/contacts/'+second+'/erase',{body:{}})
  await refused(list,probe,'not_found')
  await refused(read,{id:deep,stopped_message_id:late},'not_found')
  await f.revokeConsent(f.context.consent)
  await denied(list,probe)
  console.log('Stopped pages passed: 21 tied stops behind 1,000 turns, continuation to exhaustion, 21 exact reads, other ticket kept apart, forged and wrong-ticket cursors, newer stop mid-walk, Pause, policy, Stop, erasure and revocation, no effects')
 }finally{await app.close()}
}

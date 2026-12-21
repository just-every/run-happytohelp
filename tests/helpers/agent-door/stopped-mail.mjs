import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {answer,interrupt} from '../email/publication.mjs'

const list='happytohelp.conversations.list',read='happytohelp.conversations.read',version='2026-07-28'
const stopped={mail_stopped:'requester_changed'},restart='queue_restart_required'

// A manager finds published replies whose email stopped after a requester
// change, even when nobody wrote back, and reads each one exactly. Native staff
// replies, ticket changes and mail jobs run through the Worker; Resend is the
// only fake. Reads write nothing, queue nothing and send nothing.
export async function stoppedMailJourney(){
 const wires=[]
 const f=await sponsorBindingFixture({withTicket:false,outbound:async request=>{
  if(request.url.startsWith('https://cloudflare-dns.com/'))return Response.json({Status:0,Answer:[{type:15,data:'10 mx.desk.example.test.'}]})
  assert.equal(request.url,'https://api.resend.com/emails')
  wires.push(await request.json())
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
  const ok=async(name,args,token)=>{
   const {status,data}=await call(name,args,token)
   assert.equal(status,200)
   assert.ok(data.result?.structuredContent,JSON.stringify(data.error??data.result?._meta?.['com.runeditrun/error']))
   return data.result.structuredContent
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
  const tools=(await rpc('tools/list')).data.result.tools,tool=name=>tools.find(t=>t.name===name)
  assert.deepEqual(tool(list).inputSchema.properties.mail_stopped.enum,['requester_changed'])
  assert.ok(tool(list).outputSchema.properties.conversations.items.properties.stopped_replies)
  assert.ok(tool(read).inputSchema.properties.stopped_message_id)

  const receive=async(label,replyTo)=>(await app.ok('/api/integrations/email/inbound',{token:gateway,
   body:{from:label+'@buyer.example.test',to,...(replyTo?{replyTo}:{}),text:'Where is my order?',subject:'Order '+label,messageId:randomUUID()}})).conversationId
  const ticket=id=>native('/api/conversations/'+id)
  const patch=async(id,body)=>native(dashboard+'/conversations/'+id+'/ticket',{method:'PATCH',body:{expected_version:(await ticket(id)).ticket_version,...body}})
  // An interrupted outbox write leaves the committed reply for recovery, so
  // a requester change can land between publication and the mail job.
  const queued=async(id,content)=>{
   const revision=(await ticket(id)).revision
   await app.call('/api/conversations/'+id+'/messages',{token:owner.token,body:answer(content,revision),headers:interrupt})
   const message=(await app.first('SELECT id FROM messages WHERE conversation_id=? AND content=?',id,content))
   assert.ok(message,content)
   return message.id
  }
  const answered=async(id,content)=>{
   const revision=(await ticket(id)).revision
   await app.ok('/api/conversations/'+id+'/messages',{token:owner.token,body:answer(content,revision)})
   await app.until(()=>wires.some(w=>w.text.includes(content)))
   return (await app.first('SELECT id FROM messages WHERE conversation_id=? AND content=?',id,content)).id
  }
  const settle=async()=>{await app.configure({});await app.scheduled()}
  const sent=content=>wires.filter(w=>w.text.includes(content))
  const contact=async label=>(await native(management+'/contacts',{body:{name:'Synthetic '+label,email:label+'@new.example.test'}})).data.id
  const scan=async(args,limit)=>{
   const rows=[]
   let cursor
   do{
    const page=await ok(list,{...args,...(limit?{limit}:{}),...(cursor?{cursor}:{})})
    rows.push(...page.conversations)
    cursor=page.next_cursor
   }while(cursor!==null)
   assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
   return rows
  }
  const ids=rows=>rows.map(r=>r.id)

  // Several stopped replies on one ticket that nobody wrote back to.
  const first=await contact('first'),second=await contact('second'),third=await contact('third')
  const quiet=await receive('quiet')
  await app.scheduled()
  const quietOne=await queued(quiet,'Your refund is on its way')
  const quietTwo=await queued(quiet,'A second note on your refund')
  await patch(quiet,{requester_id:first})
  await settle()
  assert.deepEqual([...sent('Your refund'),...sent('second note')],[])

  // A stopped reply followed by an ordinary staff answer that was sent.
  const later=await receive('later')
  await app.scheduled()
  const laterStop=await queued(later,'Your exchange is approved')
  await patch(later,{requester_id:second})
  await settle()
  const laterAnswer=await answered(later,'Following up on the exchange')
  assert.deepEqual(sent('exchange is approved'),[])

  // Controls: a reply sent before the requester change, a ticket whose
  // requester changed without any reply, and a stop with another cause.
  const ordinary=await receive('ordinary')
  await app.scheduled()
  const ordinaryAnswer=await answered(ordinary,'Your parcel left today')
  await patch(ordinary,{requester_id:third})
  const silent=await receive('silent')
  await patch(silent,{requester_id:third})
  const other=await receive('other','first@private.example.test')
  await app.scheduled()
  const otherStop=await queued(other,'Your invoice is attached')
  await patch(other,{status_id:'solved'})
  const another=await receive('other','second@private.example.test')
  assert.notEqual(another,other)
  // Committed after the preference moved: revoked at publication, no requester change.
  const revokedStop=await queued(other,'A corrected invoice')
  await settle()
  const otherRead=await ok(read,{id:other})
  for(const id of [otherStop,revokedStop])assert.equal(otherRead.messages.find(m=>m.id===id).email_status.state,'recipient_changed')
  assert.equal((await app.first("SELECT revoked FROM notification_publications WHERE kind='message' AND work_id=?",revokedStop)).revoked,1)
  assert.deepEqual([...sent('invoice is attached'),...sent('corrected invoice')],[])
  assert.equal((await app.first(`SELECT count(*) n FROM ticket_history h JOIN messages m ON m.id=? WHERE h.conversation_id=m.conversation_id
   AND h.at>=m.created_at AND json_extract(h.changes_json,'$.requester_id.from') IS NOT json_extract(h.changes_json,'$.requester_id.to')`,otherStop)).n,0)

  // Unrelated activity on an affected ticket.
  await patch(quiet,{priority:'high'})
  await native(dashboard+'/conversations/'+quiet+'/notes',{body:{content:'Synthetic private note'}})

  const effects=()=>Promise.all(['messages','conversations','email_deliveries','conversation_outbox','notification_publications','ticket_history',
   'conversation_reads','conversation_notes','macro_drafts','notification_inbox','operator_notifications','contacts'].map(t=>app.sql('SELECT * FROM '+t+' ORDER BY rowid')))
  const before=await effects(),network=app.requests.length,jobs=await app.takeJobs()

  // The waiting queue keeps its meaning and never shows the quiet ticket.
  const waiting=await scan({needs_reply:true})
  assert.ok(!ids(waiting).includes(quiet))
  assert.ok(waiting.every(r=>!('stopped_replies' in r)&&!('stopped_reply_count' in r)))
  const all=await scan({})
  assert.ok(all.every(r=>!('stopped_replies' in r)))

  const found=await scan(stopped)
  assert.deepEqual(ids(found).sort(),[quiet,later].sort())
  assert.deepEqual(ids(found),ids(all).filter(id=>[quiet,later].includes(id)))
  const row=found.find(r=>r.id===quiet)
  assert.equal(row.needs_reply_message_id,null)
  assert.equal(row.requester_id,first)
  assert.equal(row.stopped_reply_count,2)
  assert.deepEqual(row.stopped_replies.map(r=>[r.message_id,r.message_revision]),[[quietTwo,3],[quietOne,2]])
  for(const item of row.stopped_replies){
   assert.ok(item.created_at<=item.requester_changed_at&&item.requester_changed_at<=item.stopped_at)
   assert.deepEqual(Object.keys(item).sort(),['created_at','message_id','message_revision','requester_changed_at','stopped_at'])
  }
  const laterRow=found.find(r=>r.id===later)
  assert.deepEqual(laterRow.stopped_replies.map(r=>r.message_id),[laterStop])
  assert.equal(laterRow.last_message_id,laterAnswer)
  assert.deepEqual(await scan({...stopped,needs_reply:true}),[])
  assert.deepEqual(ids(await scan({...stopped,q:'order QUIET'})),[quiet])
  assert.doesNotMatch(JSON.stringify(found),/@|Your refund|exchange/)

  // Bounded, signed and stable pages.
  const one=await ok(list,{...stopped,limit:1})
  assert.equal(one.conversations.length,1)
  const rest=await ok(list,{...stopped,limit:1,cursor:one.next_cursor})
  assert.deepEqual([...ids(one.conversations),...ids(rest.conversations)],ids(found))
  assert.equal(rest.next_cursor,null)
  await refused(list,{limit:1,cursor:one.next_cursor},restart)
  await refused(list,{...stopped,limit:1,needs_reply:true,cursor:one.next_cursor},restart)

  // The exact read of each listed reply.
  const exact={id:quiet,stopped_message_id:quietOne}
  const reply=await ok(read,exact)
  assert.deepEqual(reply.messages.map(m=>[m.id,m.revision,m.content,m.actor_role,m.author.kind]),[[quietOne,2,'Your refund is on its way','owner','staff']])
  assert.equal(reply.messages[0].email_status.state,'recipient_changed')
  assert.deepEqual(reply.messages[0].mail_stopped,{reason:'requester_changed',stopped_at:row.stopped_replies[1].stopped_at,requester_changed_at:row.stopped_replies[1].requester_changed_at})
  assert.equal(reply.ticket.requester_id,first)
  assert.deepEqual([reply.attachments,reply.activity,reply.jobs],[[],[],[]])
  assert.doesNotMatch(JSON.stringify(reply),/@|original_requester|second note|Where is my order/)
  const transcript=await ok(read,{id:quiet})
  assert.deepEqual(reply.messages[0].email_status,transcript.messages.find(m=>m.id===quietOne).email_status)
  assert.equal((await ok(read,{id:later,stopped_message_id:laterStop})).messages[0].content,'Your exchange is approved')
  for(const args of [{id:later,stopped_message_id:laterAnswer},{id:ordinary,stopped_message_id:ordinaryAnswer},{id:other,stopped_message_id:otherStop},{id:other,stopped_message_id:revokedStop},
   {id:later,stopped_message_id:quietOne},{id:quiet,stopped_message_id:randomUUID()}])await refused(read,args,'not_found')
  for(const args of [{...exact,needs_reply_message_id:quietOne},{...exact,q:'Order'}])await refused(read,args,'invalid_arguments')
  await refused(read,exact,'insufficient_scope',await bearer([list]))
  assert.deepEqual(await effects(),before)
  assert.deepEqual(await app.takeJobs(),[])
  assert.deepEqual(jobs,[])
  assert.equal(app.requests.length,network)

  // A stop landing behind a cursor restarts the scan, even without a ticket change.
  const quietThree=await queued(quiet,'A third refund update')
  await patch(quiet,{requester_id:second})
  const ahead=await ok(list,{...stopped,limit:1})
  assert.deepEqual(ids(ahead.conversations),[quiet])
  await app.configure({});await app.scheduled()
  await refused(list,{...stopped,limit:1,cursor:ahead.next_cursor},restart)
  const grown=(await scan(stopped)).find(r=>r.id===quiet)
  assert.deepEqual(grown.stopped_replies.map(r=>r.message_id),[quietThree,quietTwo,quietOne])
  assert.equal(grown.stopped_reply_count,3)
  assert.deepEqual(sent('third refund'),[])

  // Erasing the requester a reply was published for removes that evidence.
  const former=(await app.first('SELECT actor_id FROM messages WHERE conversation_id=? AND revision=1',quiet)).actor_id
  await native(management+'/contacts/'+former+'/erase',{body:{}})
  const kept=(await scan(stopped)).find(r=>r.id===quiet)
  assert.deepEqual([kept.stopped_reply_count,kept.stopped_replies.map(r=>r.message_id)],[1,[quietThree]])
  await refused(read,exact,'not_found')
  const current={id:quiet,stopped_message_id:quietThree}
  assert.equal((await ok(read,current)).messages[0].content,'A third refund update')

  // Permission changes, Stop and revocation apply on every page.
  const page=await ok(list,{...stopped,limit:1}),more={...stopped,limit:1,cursor:page.next_cursor}
  const probes=[[list,more],[read,current]]
  await f.setPaused(true)
  for(const [name,args] of probes)await denied(name,args)
  await f.setPaused(false)
  await f.advanceRevision({...autonomousPolicy(),rules:[{id:'deny',class:'*',do:'blocked'}]})
  for(const [name,args] of probes)await refused(name,args,'policy_blocked')
  await f.advanceRevision(autonomousPolicy())
  await app.db.prepare('UPDATE bs_settings SET stopped=1 WHERE singleton=1').run()
  for(const [name,args] of probes)await denied(name,args)
  await app.db.prepare('UPDATE bs_settings SET stopped=0 WHERE singleton=1').run()
  assert.equal((await ok(list,more)).next_cursor,null)

  // Erasure: the current requester's ticket leaves the list and its replies close.
  await native(management+'/contacts/'+second+'/erase',{body:{}})
  await refused(list,more,restart)
  await refused(read,current,'not_found')
  await refused(read,{id:later,stopped_message_id:laterStop},'not_found')
  assert.deepEqual(ids(await scan(stopped)),[])
  const consent=f.context.consent
  await f.revokeConsent(consent)
  await denied(list,stopped)
  console.log('Stopped mail passed: several stops without a later turn, a later sent answer, three controls, waiting queue unchanged, signed pages, exact reads, restart on a new stop, former and current requester erasure, Pause, policy, Stop and revocation, no effects')
 }finally{await app.close()}
}

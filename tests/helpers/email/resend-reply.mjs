import {sponsorBindingFixture} from '../agent-door/sponsor-binding-fixture.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {createHmac,randomBytes,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'

export async function resendReplyJourney(){
 const key=randomBytes(32),sender='support@desk.example.test',inbox='intake@desk.example.test',from='customer@buyer.example.test',wires=[]
 const {app,native,owner,connect,adopt,bearer}=await sponsorBindingFixture({document:autonomousPolicy(),outbound:async request=>{
  if(request.url.startsWith('https://cloudflare-dns.com/'))return Response.json({Status:0,Answer:[{type:15,data:'10 mx.desk.example.test.'}]})
  assert.equal(request.url,'https://api.resend.com/emails')
  const body=await request.json(),id=randomUUID()
  wires.push({id,body})
  return Response.json({id})
 }})
 try{
  await connect();await adopt()
  const management='/api/management/projects/'+owner.projectId
  const gateway=randomUUID()
  await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:randomUUID(),RESEND_WEBHOOK_SECRET:'whsec_'+key.toString('base64'),EMAIL_FROM:sender,INBOUND_EMAIL_TOKEN:gateway})
  await native(management+'/email-settings',{method:'PUT',body:{from_name:'Support',from_address:sender,inbound_address:inbox,is_enabled:true}})
  const prefix='happytohelp.conversations.',version='2026-07-28'
  const send=async(name,args,scopes)=>{
   const token=await bearer(scopes)
   return (await await app.call('/mcp',{token,headers:{'Mcp-Method':'tools/call','Mcp-Name':name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':version},
    body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})).data
  }
  const rpc=async(tool,args)=>{
   const data=await send(prefix+tool,args,['read','list','reply','status','no_reply_needed'].map(t=>prefix+t))
   assert.ok(data.result&&!data.result.isError,tool)
   return data.result.structuredContent??data.result
  }
  const route='/api/integrations/email/'
  const receive=(message,to=inbox,ref,marks={})=>app.ok(route+'inbound',{token:gateway,body:{from,to,subject:'Shipping enquiry',text:message,messageId:'<'+message.replaceAll(' ','.')+'@buyer.example.test>',headers:{...(ref?{'In-Reply-To':ref}:{}),...marks}}})
  const {conversationId:id}=await receive('question')
  await app.drainJobs()
  const read=()=>rpc('read',{id})
  const {ticket}=await read()
  const content='Your parcel is ready for collection.'
  const args={id,revision:ticket.revision,last_message_id:ticket.last_message_id,content,idempotency_key:randomUUID()}
  const held=await rpc('reply',args)
  const path='/agents/api/approvals/'+held._meta['com.runeditrun/approval'].id
  const headers={Origin:app.origin,Cookie:'h2h_session='+owner.token}
  const {approval}=await app.ok(path,{headers})
  await app.ok(path+'/approve',{headers,body:{revision:approval.revision,summary_sha256:approval.summary_sha256}})
  await app.drainJobs()
  const {message}=await rpc('reply',args)
  const sends=()=>wires.filter(row=>row.body.text.includes(content))
  const [sent]=sends()
  const state=async()=>(await read()).messages.find(row=>row.id===message.id).email_status
  const waiting=async()=>(await rpc('list',{needs_reply:true})).conversations.find(row=>row.id===id)
  assert.equal(message.email_status.state,'sent')
  assert.equal(await waiting(),undefined)
  const event=(type,at,to=from,email_id=sent.id)=>{
   const body=JSON.stringify({type:'email.'+type,created_at:new Date(at).toISOString(),data:{email_id,to:[to]}})
   const stamp=String(Math.floor(Date.now()/1000)),eventId='msg_'+randomUUID()
   const signature=createHmac('sha256',key).update(eventId+'.'+stamp+'.'+body).digest('base64')
   return {raw:true,body,headers:{'Content-Type':'application/json','svix-id':eventId,'svix-timestamp':stamp,'svix-signature':'v1,'+signature}}
  }
  const post=(options,status=200)=>app.call(route+'resend/events',{...options,status})
  const now=Date.now(),bounce=event('bounced',now)
  await post({...bounce,body:bounce.body+' '},403)
  await post(event('bounced',now,'another@example.test'))
  await post(event('bounced',now,from,randomUUID()))
  assert.equal((await state()).delivery,undefined)
  await post(event('delivered',now-2000))
  assert.equal((await state()).delivery.state,'delivered')
  assert.equal((await state()).requester_copy.copy.delivery,'delivered')
  await post(bounce);await post(bounce)
  const outcome=await state()
  assert.equal(outcome.state,'sent')
  assert.deepEqual(outcome.delivery,{state:'bounced',updatedAt:now,delivered:0,bounced:1,unconfirmed:0})
  // The bounce belongs to the requester's own accepted copy.
  assert.deepEqual([outcome.requester_copy.audience,outcome.requester_copy.copy,outcome.requester_copy.accepted],['included',{state:'sent',primary:true,route:'canonical',delivery:'bounced'},true])
  assert.doesNotMatch(JSON.stringify(outcome),/@/)
  await rpc('status',{id,version:(await read()).ticket.ticket_version,status_id:'solved',idempotency_key:randomUUID()})
  assert.equal((await read()).ticket.status_category,'solved')
  const follow=()=>receive('followup',sent.body.reply_to,sent.body.headers['Message-ID'])
  assert.equal((await follow()).conversationId,id)
  assert.equal((await follow()).duplicate,true)
  await app.drainJobs();await app.configure({})
  await post(event('delivered',now-1000))
  assert.equal((await rpc('reply',args)).message.id,message.id)
  const head=await read(),row=await waiting()
  assert.equal(head.ticket.status_category,'open')
  assert.equal(row.needs_reply_message_id,head.messages.at(-1).id)
  assert.deepEqual(head.messages.map(m=>m.content),['question',content,'followup'])
  assert.deepEqual(head.messages[1].email_status,outcome)
  assert.equal(sends().length,1)

  // Nobody waits on a machine: its answer stays readable on the solved ticket, which stays solved.
  const thread=[sent.body.reply_to,sent.body.headers['Message-ID']]
  const listed=async args=>(await rpc('list',args)).conversations.find(row=>row.id===id)
  const solve=async()=>{await rpc('status',{id,version:(await read()).ticket.ticket_version,status_id:'solved',idempotency_key:randomUUID()});return wires.length}
  const quiet=await solve()
  await receive('Away until Monday',...thread,{'Auto-Submitted':'auto-replied'})
  await app.drainJobs();await app.scheduled()
  const marked=await read(),away=marked.messages.at(-1)
  assert.deepEqual([marked.ticket.status_category,away.content,away.customer_turn.origin],['solved','Away until Monday','automatic_email'])
  assert.deepEqual((await listed({automatic_mail:true})).automatic_mail,{message_id:away.id,created_at:away.created_at,kind:'automatic_reply'})
  assert.equal((await listed({})).excerpt,'followup','the excerpt stays the customer\'s own last words')
  assert.equal(wires.length,quiet,'nothing answers a machine')

  // A person writing through a list waits. So does an absence notice without a mark, until an agent says otherwise.
  await receive('Asked through our team list',...thread,{'List-Id':'<team.buyer.example.test>',Precedence:'list'})
  const listMail=await waiting()
  assert.equal(listMail.excerpt,'Asked through our team list')
  await solve()
  await receive('I am out of the office',...thread)
  const unmarked=(await waiting()).needs_reply_message_id
  const mark=(message_id,no_reply_needed)=>rpc('no_reply_needed',{id,message_id,no_reply_needed,idempotency_key:randomUUID()})
  const origin=async()=>(await read()).messages.find(row=>row.id===unmarked).customer_turn.origin,counted=await origin()
  await mark(unmarked,true)
  assert.equal((await waiting()).needs_reply_message_id,listMail.needs_reply_message_id,'the question before it still waits')
  assert.equal((await listed({automatic_mail:true})).automatic_mail.kind,'marked_by_agent')
  assert.equal(await origin(),'automatic_email')
  await mark(unmarked,false)
  assert.equal((await waiting()).needs_reply_message_id,unmarked)
  assert.equal(await origin(),counted)
  const own=await send(prefix+'no_reply_needed',{id,message_id:away.id,no_reply_needed:false,idempotency_key:randomUUID()},[prefix+'read',prefix+'no_reply_needed'])
  assert.equal(own.result._meta['com.runeditrun/error'].code,'marked_by_sender','the mail\'s own mark stays')

  // A returned answer names its own mail: the ticket says the customer never got it.
  const conversation='/api/conversations/'+id+'/messages',at=await native(conversation)
  const lost=await native(conversation,{body:{localId:randomUUID(),content:'It ships today.',expectedRevision:at.revision,expectedLastMessageId:at.lastMessageId,resolve:true}})
  await app.drainJobs();await app.scheduled();await app.drainJobs()
  const mailed=wires.findLast(wire=>wire.body.text.includes('It ships today.')).body,before=wires.length
  const report=original=>['From: Mail Delivery System <mailer-daemon@mx.buyer.example.test>','To: '+sender,'Message-ID: <'+randomUUID()+'@mx.buyer.example.test>','Subject: Undelivered Mail',
   'MIME-Version: 1.0','Content-Type: multipart/report; report-type=delivery-status; boundary=b','','--b','Content-Type: text/plain','','The address was not found.',
   '--b','Content-Type: message/delivery-status','','Reporting-MTA: dns; mx.buyer.example.test','','Final-Recipient: rfc822; '+from,'Action: failed','Status: 5.1.1','Diagnostic-Code: smtp; 550 No such user','',
   '--b','Content-Type: text/rfc822-headers','','To: '+from,'Message-ID: '+original,'','--b--',''].join('\r\n')
  const count=async()=>(await read()).messages.length,known=await count()
  await app.email(report('<forged@desk.example.test>'),{from:'',to:inbox,direct:true})
  assert.equal(await count(),known,'a report that returns none of our mail is held for review')
  await app.email(report(mailed.headers['Message-ID']),{from:'',to:inbox,direct:true})
  await app.drainJobs();await app.scheduled()
  const failed=await read()
  assert.equal(failed.ticket.status_category,'solved')
  assert.match(failed.messages.at(-1).content,/^Not delivered to customer@buyer\.example\.test: 550 No such user/)
  assert.equal(failed.messages.find(row=>row.id===lost.message.id).email_status.delivery.state,'bounced')
  assert.equal((await listed({automatic_mail:true})).automatic_mail.kind,'delivery_failure')
  assert.equal(wires.length,before)

  // The team's private notes need a grant of their own.
  await native('/api/dashboard/projects/'+owner.projectId+'/conversations/'+id+'/notes',{body:{content:'Call the other number first'}})
  const notes='happytohelp.notes.read',refused=await send(notes,{id},[prefix+'read',prefix+'note'])
  assert.equal(refused.error.data.code,'insufficient_scope')
  const shown=(await send(notes,{id},[notes])).result.structuredContent
  assert.deepEqual(shown.notes.map(note=>note.content),['Call the other number first'])
  assert.doesNotMatch(JSON.stringify(await read()),/other number/)
 }finally{await app.close()}
}

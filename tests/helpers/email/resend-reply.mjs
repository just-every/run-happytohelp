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
  const rpc=async(tool,args)=>{
   const name=prefix+tool,token=await bearer(['read','list','reply','status'].map(t=>prefix+t))
   const {data}=await app.call('/mcp',{token,headers:{'Mcp-Method':'tools/call','Mcp-Name':name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':version},
    body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})
   assert.ok(data.result&&!data.result.isError,tool)
   return data.result.structuredContent??data.result
  }
  const route='/api/integrations/email/'
  const receive=(message,to=inbox,ref)=>app.ok(route+'inbound',{token:gateway,body:{from,to,subject:'Shipping enquiry',text:message,messageId:'<'+message+'@buyer.example.test>',headers:ref?{'In-Reply-To':ref}:{}}})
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
 }finally{await app.close()}
}

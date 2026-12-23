import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from '../agent-door/sponsor-binding-fixture.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {interrupt,race} from './publication.mjs'

export async function sponsoredAudience(){
 const wires=[]
 const {app,owner,native,connect,adopt,bearer,setPaused}=await sponsorBindingFixture({document:autonomousPolicy(),withTicket:false,outbound:async request=>{
  if(request.url.startsWith('https://cloudflare-dns.com/'))return Response.json({Status:0,Answer:[{type:15,data:'10 mx.desk.example.test.'}]})
  assert.equal(request.url,'https://api.resend.com/emails')
  wires.push(await request.json())
  return Response.json({id:randomUUID()})
 }})
 try{
  await connect();await adopt()
  const management='/api/management/projects/'+owner.projectId,dashboard='/api/dashboard/projects/'+owner.projectId
  const to='support@desk.example.test',sender='staff@desk.example.test',gateway=randomUUID()
  await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:randomUUID(),EMAIL_FROM:sender,INBOUND_EMAIL_TOKEN:gateway})
  await native(management+'/email-settings',{method:'PUT',body:{from_name:'Support',from_address:sender,inbound_address:to,is_enabled:true}})
  const prefix='happytohelp.conversations.',version='2026-07-28'
  const rpc=async(tool,args,headers={})=>{
   const name=prefix+tool,token=await bearer([prefix+'read',prefix+'reply'])
   const {data}=await app.call('/mcp',{token,headers:{'Mcp-Method':'tools/call','Mcp-Name':name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':version,...headers},
    body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})
   return data.result?.structuredContent??data.result
  }
  const receive=async(from,replyTo)=>(await app.ok('/api/integrations/email/inbound',{token:gateway,
   body:{from,to,replyTo,text:'Please confirm my order',subject:'Order',messageId:randomUUID()}})).conversationId
  const ticket=async label=>{
   const from=label+'@buyer.example.test',id=await receive(from,label+'@private.example.test')
   await app.scheduled()
   const {ticket}=await rpc('read',{id})
   const args={id,revision:ticket.revision,last_message_id:ticket.last_message_id,content:'Update for order '+label,money:'none',idempotency_key:randomUUID()}
   return {args,from,id,sent:()=>wires.filter(w=>w.text.includes(args.content)).flatMap(w=>w.to)}
  }
  const first=await ticket('approved'),ask=await rpc('reply',first.args)
  const path='/agents/api/approvals/'+ask._meta['com.runeditrun/approval'].id
  const headers={Origin:app.origin,Cookie:'h2h_session='+owner.token}
  const {approval}=await app.ok(path,{headers})
  assert.deepEqual(approval.summary.recipients,[first.from])
  assert.deepEqual(first.sent(),[])
  await app.ok(path+'/approve',{headers,body:{revision:approval.revision,summary_sha256:approval.summary_sha256,yes:approval.yes}})
  assert.deepEqual(first.sent(),[first.from])
  const replacement=(await native(management+'/contacts',{body:{email:'replacement@buyer.example.test'}})).data.id
  for(const change of ['other-ticket','requester','claim','submission','stop']){
   const {args,id,sent,from}=await ticket(change)
   await rpc('reply',args,['claim','submission'].includes(change)?race(id,replacement,change):interrupt)
   const saved=await native('/api/conversations/'+id)
   assert.equal(saved.revision,2)
   assert.deepEqual(sent(),[])
   const patch=body=>native(dashboard+'/conversations/'+id+'/ticket',{method:'PATCH',body:{expected_version:saved.ticket_version,...body}})
   if(change==='other-ticket'){
    await patch({status_id:'solved'})
    const other=await receive(from,'another@private.example.test')
    assert.notEqual(other,id)
    assert.equal((await native('/api/conversations/'+other)).contact_id,saved.contact_id)
   }
   if(change==='requester')await patch({requester_id:replacement})
   if(change==='stop')await setPaused(true)
   await app.configure({});await app.scheduled()
   if(change==='stop')await setPaused(false)
   const {messages,ticket:after}=await rpc('read',{id})
   assert.equal(after.original_requester.kind,'contact')
   assert.deepEqual(messages[0].author,after.original_requester)
   assert.deepEqual(messages[1].author,{kind:'sponsored'})
   assert.equal(messages[1].actor_id,owner.userId)
   if(change==='requester')assert.equal(after.requester_id,replacement)
   assert.equal(messages.length,2)
   const status=messages[1].email_status
   assert.equal(status.state,change==='other-ticket'?'sent':'recipient_changed')
   if(change==='other-ticket')assert.deepEqual(status.primary,{route:'canonical',current_requester:true,matches_preference:false})
   // The requester recorded at publication and their own copy, matched by ticket-local ref.
   const {detail,...own}=status.requester_copy,stays=change==='other-ticket'||change==='stop'
   assert.ok(detail)
   assert.deepEqual(own,{...{
    'other-ticket':{audience:'included',copy:{state:'sent',primary:true,route:'canonical'},accepted:true},
    requester:{audience:'unknown',reason:'stopped',accepted:false},
    claim:{audience:'unknown',reason:'unattributed',accepted:false},
    submission:{audience:'included',copy:{state:'recipient_changed',primary:true,route:'canonical'},accepted:false},
    stop:{audience:'unknown',reason:'stopped',accepted:false},
   }[change],current_requester:stays,ref:after.original_requester.ref,transcript_access:stays})
   assert.doesNotMatch(JSON.stringify(status),/@/)
   assert.ok(messages[1].prepared_by)
   await rpc('reply',args)
   await app.scheduled()
   assert.deepEqual((await rpc('read',{id})).messages.map(m=>m.id),messages.map(m=>m.id))
   assert.deepEqual(sent(),change==='other-ticket'?[from]:[])
  }
 }finally{await app.close()}
}

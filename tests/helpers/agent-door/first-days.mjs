import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const reply='happytohelp.conversations.reply',list='happytohelp.conversations.list',read='happytohelp.conversations.read'
const begin='happytohelp.conversations.start',integrations='happytohelp.integrations.read',operations='happytohelp.operations.read'
const leave='happytohelp.people.do_not_write',setStatus='happytohelp.conversations.status'
const resend='https://api.resend.com/emails',inbound='support-inbound@example.test'
const minute=60000,hour=60*minute

/** A shop's first days: what an agent is told at the start, when a call is wrong and while a reply waits for the owner,
 * and which mail reaches the customer, a supplier's machine and the owner. */
export async function firstDaysJourney(t){
 let refusing=false
 const f=await sponsorBindingFixture({document:autonomousPolicy(),withTicket:false,
  outbound:(request,{body})=>{
   if(request.url!==resend)return Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})
   const {text,to}=JSON.parse(body)
   if(refusing)return Response.json({name:'internal_server_error'},{status:500})
   if(text.includes('Decision for unclear'))return new Response('{') // acknowledgement cut short
   if(text.includes('Decision for pending'))return Response.json({},{status:429})
   if(text.includes('Decision for failed')||text.includes('Decision for mixed')&&to.includes('mixed@example.test'))return Response.json({},{status:422})
   return Response.json({id:'fixture-'+randomUUID()})
  }})
 const {app,owner,context}=f
 t.after(()=>app.close())
 await f.connect();await f.adopt()
 const rpc=async(method,params={},name,meter)=>{
  const version='2026-07-28',token=await f.boundBearer([list,read,reply,begin,integrations,operations,...(name===leave||name===setStatus?[name]:[])],context.consent)
  const response=await app.call('/mcp',{token,headers:{...(meter&&{'x-test-meter-d1':'1'}),'Mcp-Method':method,...(name&&{'Mcp-Name':name}),'MCP-Protocol-Version':version,Accept:'application/json, text/event-stream'},
   body:{jsonrpc:'2.0',id:randomUUID(),method,params:{...params,_meta:{'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})
  if(meter)for(const key of ['statements','rows-read'])meter[key]=Number(response.headers.get('x-test-d1-'+key))
  return response.data.result
 }
 const call=async(name,args={})=>{
  const result=await rpc('tools/call',{name,arguments:args},name),meta=result._meta
  return {content:result.structuredContent,error:meta['com.runeditrun/error'],approval:meta['com.runeditrun/approval']?.id,words:meta['com.happytohelp/approval'],unused:meta['com.happytohelp/arguments_not_used'],text:result.content?.[0]?.text}
 }
 const person=(path,body)=>app.call(path,{body,headers:{Origin:app.origin,Cookie:'h2h_session='+owner.token}})
 const decide=async(id,verb='approve')=>{
  const path='/agents/api/approvals/'+id,{revision,summary_sha256,yes}=(await person(path)).data.approval
  return (await person(path+'/'+verb,{revision,summary_sha256,yes})).data.approval.state
 }
 const settle=async()=>{for(let i=0;i<2;i++){await app.drainJobs();await app.scheduled()}}
 const mail=()=>app.requests.filter(request=>request.url===resend).map(request=>JSON.parse(request.body))
 const write=async(from,subject,text)=>{
  const {conversationId}=await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},body:{from,to:inbound,messageId:`<${randomUUID()}@example.test>`,subject,text}})
  await settle()
  return conversationId
 }
 const answer=async(id,content)=>{
  const {ticket}=(await call(read,{id})).content
  return call(reply,{id,content,revision:ticket.revision,last_message_id:ticket.last_message_id,money:'none',idempotency_key:randomUUID()})
 }

 // The start, before any mail is set up.
 assert.match((await rpc('server/discover')).instructions,/happytohelp\.integrations\.read/)
 const start=(await call(integrations)).content
 assert.equal(start.mail_arrival.arriving,false)
 assert.ok(start.mail_arrival.next_step&&start.mail_arrival.who)
 assert.equal(start.replies.state,'first_reply_asks')
 assert.ok(start.replies.how_to_allow_replies.includes(context.signer.issuer+'/business/'+context.business+'/settings/policy'))
 for(const field of ['external','ask_owner'])assert.ok(start.replies.how_to_allow_replies.includes(field))
 // Settings that look ready do not prove that the public address was ever pointed here.
 await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:'support@example.test',INBOUND_EMAIL_TOKEN:'synthetic-inbound'})
 await app.db.prepare("INSERT OR REPLACE INTO email_settings VALUES(?,'Support','support@example.test',?,1,1)").bind(owner.projectId,inbound).run()
 const empty=(await call(list,{needs_reply:true})).content.mail_arrival
 assert.equal(empty.arriving,false)
 assert.equal(empty.last_received_at,null)
 assert.ok(empty.next_step.includes(inbound));assert.match(empty.next_step,/in Zendesk or.*happytohelp\.import\.zendesk\.pull/)
 // A company that brought its tickets from another service is not sent to Zendesk.
 await app.sql("INSERT INTO contacts(id,project_id,name,external_id,created_at) VALUES('moved-person',?,'Moved','moved-person',1)",owner.projectId)
 await app.sql("INSERT INTO conversations(id,project_id,contact_id,created_at,updated_at) VALUES('moved-ticket',?,'moved-person',1,1)",owner.projectId)
 await app.sql("INSERT INTO move_in_conversations(conversation_id,project_id,vendor,source_id,subject,source_state,source_channel) VALUES('moved-ticket',?,'freshdesk','1','Moved','4','email')",owner.projectId)
 const {next_step:moved}=(await call(integrations)).content.mail_arrival
 assert.match(moved,/in Freshdesk or.*happytohelp\.import\.upload/);assert.doesNotMatch(moved,/zendesk/i)
 for(const [table,key] of [['move_in_conversations','conversation_id'],['conversations','id'],['contacts','id']])await app.sql(`DELETE FROM ${table} WHERE ${key} IN ('moved-ticket','moved-person')`)

 const ann=await write('ann@example.test','Parcel','Where is my parcel?')
 assert.equal((await call(integrations)).content.mail_arrival.arriving,true)
 assert.equal((await call(list,{needs_reply:true})).content.mail_arrival,undefined)
 // A mailbox that waits to be reconnected takes no mail in, whatever arrived before.
 await app.db.prepare("INSERT INTO mailbox_connections(id,project_id,provider,address,display_name,status,connected_by,created_at,updated_at) VALUES('stopped-box',?,'gmail','office@example.test','Office','reconnect_required','owner',1,1)").bind(owner.projectId).run()
 const stopped=(await call(integrations)).content.mail_arrival
 assert.equal(stopped.arriving,false);assert.match(stopped.explanation,/office@example\.test/);assert.match(stopped.next_step,/Reconnect/)
 await app.db.prepare("UPDATE mailbox_connections SET status='disconnected',updated_at=? WHERE id='stopped-box'").bind(Date.now()+hour).run()
 assert.equal((await call(integrations)).content.mail_arrival.arriving,false,'nothing has come in since the mailbox was disconnected')
 await app.db.prepare("UPDATE mailbox_connections SET updated_at=1 WHERE id='stopped-box'").run()
 assert.equal((await call(integrations)).content.mail_arrival.arriving,true,'mail that came in another way since then does arrive')
 // The provider fails: one missed look says nothing, a quarter of an hour does, in the queue too.
 for(const [ago,arriving] of [[2*minute,true],[15*minute,false]]){
  await app.db.prepare("UPDATE mailbox_connections SET status='connected',error_code='sync_failed',last_sync_at=? WHERE id='stopped-box'").bind(Date.now()-ago).run()
  const said=(await call(integrations)).content.mail_arrival;assert.equal(said.arriving,arriving)
  assert.deepEqual((await call(list,{needs_reply:true})).content.mail_arrival,arriving?undefined:said)
 }
 await app.db.prepare("DELETE FROM mailbox_connections WHERE id='stopped-box'").run()

 // An argument the tool does not know is named, so nobody takes the whole list for a narrower one.
 const wide=await call(list,{needs_reply:true,requester_email:'ann@example.test'})
 assert.equal(wide.error,undefined);assert.deepEqual(wide.unused.names,['requester_email']);assert.ok(wide.unused.accepted.includes('email'))
 assert.equal((await call(list,{needs_reply:true})).unused,undefined)

 // A refused call names the argument and what is accepted, and repeats nothing it was given.
 const secret='sk-synthetic-secret'
 const wrong=(await call(reply,{id:ann,[secret]:secret,revision:secret,content:'Hello',last_message_id:null,idempotency_key:randomUUID()})).error
 assert.equal(wrong.code,'invalid_arguments')
 assert.deepEqual(wrong.arguments.map(item=>item.argument),['revision'])
 assert.match(wrong.arguments[0].accepted,/whole number/)
 assert.ok(!JSON.stringify(wrong).includes(secret))
 assert.equal((await answer(ann,'  ')).error.arguments[0].argument,'content')
 assert.match((await call(operations,{id:ann})).error.reason,/operation value/)

 // The held answer says what this yes covers. Approved, the reply goes out by itself and only once.
 const words='Your parcel arrives on Friday.',held=await answer(ann,words)
 assert.match(held.words.covers,/later replies/)
 assert.match(held.words.after_approval,/Nothing more is needed/)
 assert.ok(held.text.includes(held.words.covers))
 assert.equal(held.words.how_to_allow_replies,start.replies.how_to_allow_replies)
 assert.ok(held.text.includes(held.words.how_to_allow_replies))
 assert.equal(await decide(held.approval),'executed')
 await settle()
 const again=await answer(ann,words)
 assert.equal(again.approval,undefined)
 assert.ok(again.content.message.already_sent)
 await settle()
 const sent=()=>mail().filter(item=>item.text.includes(words))
 assert.equal(sent().length,1)
 assert.equal((await app.first("SELECT count(*) n FROM messages WHERE conversation_id=? AND content=?",ann,words)).n,1)
 assert.equal((await call(integrations)).content.replies.state,'allowed')
 assert.match(again.content.message.already_sent,/already went to the customer/)
 // While the mail provider refuses the reply for now, a repeat does not say that it has gone.
 await app.db.prepare("UPDATE email_deliveries SET state='sending',error='The mail provider refused this email for now; it will be sent again automatically' WHERE id=?").bind(`message:${again.content.message.id}:notification`).run()
 const refused=(await answer(ann,words)).content.message
 assert.match(refused.already_sent,/still on its way/);assert.match(refused.email_status.detail,/refused this email for now/)
 // When nobody knows whether the email arrived, the same words are refused and the agent is told to say so.
 await app.db.prepare("UPDATE email_deliveries SET state='uncertain' WHERE id=?").bind(`message:${again.content.message.id}:notification`).run()
 const unsure=(await answer(ann,words)).error
 assert.deepEqual([unsure.code,unsure.uncertain,unsure.message.id],['reply_unconfirmed',true,again.content.message.id])
 await app.db.prepare("UPDATE email_deliveries SET state='failed',error=NULL WHERE id=?").bind(`message:${again.content.message.id}:notification`).run()
 assert.equal((await answer(ann,words)).content.message.already_sent,undefined,'a reply whose email failed can be sent again')

 // A customer hears no time nobody chose, and a supplier's receipt gets no automatic answer.
 await write('receipts@supplier.example.test','Your receipt from Paper Supplier #4481','Total paid 40.00.')
 await write('kim@supplier.example.test','Receipt for my order?','Can you send me one?')
 const automatic=mail().filter(item=>item.text.includes('We received your request'))
 assert.deepEqual(automatic.flatMap(item=>item.to).sort(),['ann@example.test','kim@supplier.example.test'])
 assert.ok(automatic.every(item=>!/business day|expect to reply/.test(item.text)))

 // A customer's second question by a new mail joins the open ticket. The agent sees that mail's own subject.
 const kim=await write('kim@supplier.example.test','Change of address','We move in March.')
 assert.equal(await write('kim@supplier.example.test','Re: Change of address','To Perth.'),kim)
 const subjects=async()=>{const {ticket,messages}=(await call(read,{id:kim})).content;return [ticket.subject,...messages.filter(item=>item.actor_role==='contact').map(item=>item.mail_subject)]}
 assert.deepEqual(await subjects(),['Receipt for my order?',undefined,'Change of address','Re: Change of address'])
 // Each mail that names no ticket counts as a question when the ticket is solved, and no other message does, whatever the ticket is called.
 await app.db.prepare("UPDATE conversations SET subject='Change of address' WHERE id=?").bind(kim).run()
 assert.deepEqual(await subjects(),['Change of address',undefined,undefined,undefined])

 // The provider stops taking mail: the first thing an agent reads says so, until mail leaves again.
 const bo=await write('bo@example.test','Invoice','Where is my invoice?')
 assert.equal((await call(integrations)).content.email.not_leaving,undefined)
 refusing=true;await answer(bo,'It is on its way.');await settle()
 const stuck=(await call(integrations)).content.email.not_leaving
 assert.equal(stuck.messages,1);assert.match(stuck.explanation,/not confirmed/);assert.ok(stuck.since>0&&stuck.next_step&&stuck.who)
 refusing=false;await answer(bo,'Here it is once more.');await settle()
 assert.equal((await call(integrations)).content.email.not_leaving,undefined)

 await ownerMailQueue({t,app,f,rpc,call,write,decide,settle,mail,answer,ann})

 // A reply held for approval: the owner says no, and nothing was sent. (When the owner is mailed about a customer
 // who waits is the journey in helpers/notify/agent-answers.)
 for(const row of (await person('/agents/api/standing')).data.standing.filter(row=>!row.revoked_at))await person('/agents/api/standing/'+row.id+'/take-back',{})
 const dan=await write('dan@example.test','Perth','Dan asks about Perth.'),waiting=await answer(dan,'Yes, we ship to Perth.')
 assert.ok(waiting.approval)
 assert.equal(await decide(waiting.approval,'reject'),'rejected')

 // Where the company's own policy asks each time, the words say so.
 const policy=autonomousPolicy()
 policy.rules.push({id:'own-ask',class:'external',do:'approval',approver:['person:'+context.person.sub],wait:'PT1H'})
 await f.advanceRevision(policy)
 const {replies}=(await call(integrations)).content
 assert.equal(replies.state,'each_reply_asks')
 assert.match(replies.how_to_allow_replies,/own-ask/)
 const single=await answer(dan,'We ship to Perth every week.')
 assert.match(single.words.covers,/one call only/)
 assert.match(single.words.how_to_allow_replies,/own-ask/)

 // The signed external rule covers ordinary replies and mail the agent starts.
 // The same permission cannot send a request for the owner's judgement.
 await f.advanceRevision({...policy,rules:[...autonomousPolicy().rules,{id:'customer-mail',class:'external',do:'autonomous'}]})
 const jo=await write('jo@example.test','Collection','Can I collect tomorrow?')
 assert.ok((await answer(jo,'You can collect from our Perth store.')).content?.message)
 const opening=await call(begin,{people:['jo@example.test'],subject:'Directions',content:'Use the entrance on King Street.',money:'none',idempotency_key:randomUUID()})
 assert.equal(opening.content?.started.length,1)
 await settle()
 assert.ok(mail().some(row=>row.to.includes('jo@example.test')&&row.text.includes('King Street')))
 const {ticket}= (await call(read,{id:dan})).content
 const content='We can guarantee a Saturday delivery.'
 const marked=await call(reply,{id:dan,revision:ticket.revision,last_message_id:ticket.last_message_id,content,
  money:'none',ask_owner:'The carrier has not confirmed the date.',idempotency_key:randomUUID()})
 assert.ok(marked.approval)
 assert.equal((await person('/agents/api/approvals/'+marked.approval)).data.approval.state,'pending')
 await settle()
 assert.ok(!mail().some(row=>row.text.includes(content)))
}

// A message is in the ticket even when its email failed. Returning managers find it beside the waiting turns.
async function ownerMailQueue({t,app,f,rpc,call,write,decide,settle,mail,answer,ann}){
 const queue=async meter=>(await rpc('tools/call',{name:list,arguments:{needs_reply:true}},list,meter)).structuredContent
 const cases={}
 for(const name of ['failed','unclear','mixed','pending','accepted','widget','cancelled','declined']){
  const id=name==='widget'?(await f.intake('Where is my order?')).id:await write(name+'@example.test','Order '+name,'Where is my order?')
  if(name==='mixed')await app.sql("INSERT INTO conversation_participants(id,conversation_id,contact_id,created_at,joined_via) SELECT ?,?,contact_id,?,'operator' FROM conversations WHERE id=?",randomUUID(),id,Date.now(),ann)
  const {ticket:{revision,last_message_id}}=(await call(read,{id})).content
  const schedule=name==='cancelled'?{send_at:new Date(Date.now()+hour).toISOString()}:{}
  const {approval}=await call(reply,{id,revision,last_message_id,...schedule,content:'Decision for '+name+'.',ask_owner:'Please check this.',money:'none',idempotency_key:randomUUID()})
  assert.ok(approval,name)
  const no=name==='declined'
  assert.equal(await decide(approval,no?'reject':'approve'),no?'rejected':'executed')
  if(schedule.send_at){
   const [{id:scheduled_id,state}]=(await call(read,{id})).content.ticket.scheduled_replies
   assert.equal(state,'waiting')
   assert.equal((await call('happytohelp.conversations.unschedule',{id,scheduled_id,idempotency_key:randomUUID()})).content.ticket.state,'cancelled')
  }
  cases[name]=id
 }
 await settle()
 const {failed,unclear,mixed,declined}=cases
 const evidence=async()=>[mail().length,await app.first('SELECT count(*) approvals,(SELECT count(*) FROM messages) messages,(SELECT count(*) FROM email_deliveries) deliveries FROM agent_door_approvals')]
 const before=await evidence(),cost={}
 const check=async()=>{
  const {conversations,owner_answers}=await queue(cost)
  assert.deepEqual(conversations.filter(row=>Object.values(cases).includes(row.id)).map(row=>row.id).sort(),[declined,cases.cancelled].sort())
  assert.deepEqual(owner_answers.tickets.map(row=>[row.id,row.answer]).sort(),[[declined,'no'],[failed,'yes_not_sent'],[unclear,'yes_unknown'],[mixed,'yes_unknown']].sort())
  assert.deepEqual(owner_answers.tickets.filter(row=>row.mail).map(row=>[row.id,row.mail.state]).sort(),[[failed,'failed'],[unclear,'unknown'],[mixed,'partial']].sort())
  assert.match(owner_answers.meaning,/Never send such a reply again/)
  assert.doesNotMatch(JSON.stringify(owner_answers),/Decision for|@example.test|Provider HTTP/)
 }
 await check()
 await app.configure({})
 await check()
 for(const [name,state,accepted] of [['failed','failed'],['unclear','uncertain'],['pending','sending'],['accepted','sent',1],['mixed','failed',1],['widget','not_recorded']]){
  const {messages}=(await call(read,{id:cases[name]})).content
  const status=messages.at(-1).email_status
  assert.deepEqual([status.state,status.accepted_copies],[state,accepted],name)
 }
 assert.equal((await call(list,{needs_reply:true,q:'Order'})).content.owner_answers,undefined)
 assert.deepEqual(await evidence(),before)
 // Even with failed mail, a do-not-write mark stands until the customer writes again.
 const again=text=>app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},
  body:{from:'failed@example.test',to:inbound,messageId:'<'+randomUUID()+'@example.test>',subject:'Re: Order failed',text,conversationId:failed}})
 await again('Please do not write to me again.')
 const {ticket}=(await call(read,{id:failed})).content
 assert.ok((await call(leave,{id:ticket.contact_id,do_not_write:true,message_id:ticket.last_message_id,idempotency_key:randomUUID()})).content)
 const listed=async()=>(await queue()).owner_answers.tickets.map(row=>row.id).sort()
 assert.deepEqual(await listed(),[unclear,mixed,declined].sort())
 await again('One more question, did you check it?')
 assert.deepEqual(await listed(),[failed,unclear,mixed,declined].sort())
 assert.ok((await answer(failed,'We checked the order today.')).content.message.id)
 assert.deepEqual(await listed(),[unclear,mixed,declined].sort())
 for(const id of [unclear,mixed,declined]){
  const {ticket_version:version}=(await call(read,{id})).content.ticket
  assert.ok((await call(setStatus,{id,version,status_id:'solved',idempotency_key:randomUUID()})).content)
 }
 const empty={}
 assert.equal((await queue(empty)).owner_answers,undefined)
 t.diagnostic('Signed needs_reply with four owner answers and with none '+JSON.stringify({cost,empty}))
 assert.ok(empty.statements>0&&cost.statements===empty.statements,JSON.stringify({cost,empty}))
}

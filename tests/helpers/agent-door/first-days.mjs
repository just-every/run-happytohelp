import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const reply='happytohelp.conversations.reply',list='happytohelp.conversations.list',read='happytohelp.conversations.read'
const integrations='happytohelp.integrations.read',operations='happytohelp.operations.read'
const resend='https://api.resend.com/emails',inbound='support-inbound@example.test'
const minute=60000,hour=60*minute

/** A shop's first days: what an agent is told at the start, when a call is wrong and while a reply waits for the owner,
 * and which mail reaches the customer, a supplier's machine and the owner. */
export async function firstDaysJourney(t){
 let refusing=false
 const f=await sponsorBindingFixture({document:autonomousPolicy(),withTicket:false,
  outbound:request=>request.url===resend&&refusing?Response.json({name:'internal_server_error'},{status:500}):Response.json(request.url===resend?{id:'fixture-'+randomUUID()}:{Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})})
 const {app,owner,context}=f
 t.after(()=>app.close())
 await f.connect();await f.adopt()
 const rpc=async(method,params={},name)=>{
  const version='2026-07-28',token=await f.boundBearer([list,read,reply,integrations,operations],context.consent)
  return (await app.call('/mcp',{token,headers:{'Mcp-Method':method,...(name&&{'Mcp-Name':name}),'MCP-Protocol-Version':version,Accept:'application/json, text/event-stream'},
   body:{jsonrpc:'2.0',id:randomUUID(),method,params:{...params,_meta:{'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})).data.result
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
 assert.match(start.replies.how_to_allow_replies,/settings\/policy.*class external.*conversations you start.*ask_owner, always waits/)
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
}

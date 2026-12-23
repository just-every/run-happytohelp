import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {errorCode,resultOf} from './effect-workflow-assertions.mjs'
import {message,recipients} from '../email/app.mjs'
import {openaiStream} from '../openai-stream.mjs'
import {door} from '../notify/automatic.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const held='happytohelp.held_mail.',list='happytohelp.conversations.list',open='happytohelp.conversations.read',reply='happytohelp.conversations.reply',integrations='happytohelp.integrations.read'

/** An agent notices mail that waits in Suspended, reads it and turns it into tickets. The mail arrives through the
 * Worker's email entry; only the mail provider and the model are faked. */
export async function heldMailJourney(){
 const sent=[],prompts=[]
 const f=await sponsorBindingFixture({withTicket:false,outbound:async request=>{
  if(request.url.startsWith('https://cloudflare-dns.com/'))return Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})
  if(request.url==='https://api.resend.com/emails'){sent.push(await request.json());return Response.json({id:randomUUID()})}
  assert.equal(new URL(request.url).hostname,'api.openai.com',request.url)
  prompts.push(await request.text());return openaiStream('AI answer')
 }})
 const {app,native,owner}=f,project=owner.projectId,desk=`/api/management/projects/${project}`,inbox='help@desk.example.test'
 const post=async(from,subject,options={})=>{
  const result=await app.email(message({id:randomUUID()+'@mail.example.test',to:inbox,from,subject,...options}),{from,to:inbox,direct:true})
  assert.equal(result.status,200);await app.scheduled();await app.drainJobs()
 }
 const forward={authenticated:false,headers:'Authentication-Results: mx.cloudflare.net; dkim=fail header.d=shop.example.test; dmarc=fail header.from=shop.example.test\r\n'}
 try{
  await app.configure({OPENAI_API_KEY:'synthetic-held-mail',EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic',EMAIL_FROM:'staff@desk.example.test',INBOUND_EMAIL_TOKEN:'synthetic-inbound'})
  await native(desk+'/email-settings',{method:'PUT',body:{from_name:'Desk',from_address:'staff@desk.example.test',inbound_address:inbox,is_enabled:true}})
  await f.connect();await f.adopt()
  const grants=[...['list','read','release'].map(name=>held+name),list,open,reply,integrations,'happytohelp.notes.read','happytohelp.people.read']
  const {call,done}=await door(f,grants),queue=()=>done(list,{needs_reply:true}),args=id=>({id,idempotency_key:randomUUID()})

  await post('dana@shop.example.test','Parcel 12')
  const quiet=await queue(),theirs=quiet.conversations[0].id
  assert.equal(quiet.held_mail,undefined,'nothing is said while nothing is held')
  assert.equal((await done(integrations)).mail_arrival.next_step,null)

  // A forward breaks the sender check of a message that points at Dana's ticket and carries a file.
  const file='--b\r\nContent-Type: text/plain\r\n\r\nMy parcel is damaged. See the photo.\r\n--b\r\nContent-Type: text/plain\r\nContent-Disposition: attachment; filename=damage.txt\r\n\r\nphoto\r\n--b--'
  await app.sql("UPDATE conversations SET updated_at=updated_at-1 WHERE id=?",theirs)
  await app.email(message({id:'broken@mail.example.test',to:`help+${theirs}@desk.example.test`,from:'dana@shop.example.test',subject:'Damaged parcel',...forward,type:'multipart/mixed; boundary=b',text:file}),{from:'dana@shop.example.test',to:`help+${theirs}@desk.example.test`,direct:true})
  // The team of the ticket it points at hears that mail waits, and nothing of what it says.
  const untold=sent.length;await app.scheduled();const notices=sent.slice(untold)
  assert.equal(notices.length,1);assert.match(notices[0].text,/waits in Suspended mail/);assert.ok(!notices[0].text.includes('damaged'))
  const noticed=(await queue()).held_mail
  // Mail that is held arrives, but does not reach the queue: the answer about arrival says so and what mends a forward.
  const arrival=(await done(integrations)).mail_arrival
  assert.equal(arrival.arriving,true);assert.match(arrival.explanation,/held back/);assert.match(arrival.next_step,/held_mail\.list.*forward/s);assert.ok(arrival.who)
  await post('ezra@shop.example.test','Parcel 13')
  assert.equal((await done(integrations)).mail_arrival.next_step,null,'a new message that became a ticket ends the warning')
  assert.equal(noticed.held,1);assert.ok(noticed.oldest_at>0&&noticed.next_expires_at>noticed.oldest_at)
  const nameless=resultOf(await call(held+'list',{},await f.bearer([held+'list']))).structuredContent.mail[0]
  assert.deepEqual([nameless.claimed_from,nameless.subject],[null,'Damaged parcel'],'the claimed address needs the grant that names people')
  const [waiting]=(await done(held+'list')).mail
  assert.deepEqual([waiting.claimed_from,waiting.reason,waiting.sender_proven,waiting.attachment_count],['dana@shop.example.test','authentication_failed',false,1])
  assert.match(waiting.why,/forward/)
  const {message:shown}=await done(held+'read',{id:waiting.id})
  assert.match(shown.text,/My parcel is damaged/);assert.match(shown.sender,/not proven/)
  assert.deepEqual([shown.suggested_ticket_id,shown.release.becomes,shown.release.ticket_id],[theirs,'private_note',null])

  // The owner is asked, and the question says that nothing proves the sender.
  const free=autonomousPolicy()
  await f.advanceRevision({...free,rules:[{id:'ask',class:'standard',do:'approval',approver:['sponsor'],wait:'PT1H'},...free.rules.filter(rule=>rule.class!=='standard')]})
  const person=(route,body)=>app.ok(route,{body,headers:{Origin:app.origin,Cookie:'h2h_session='+owner.token}})
  // The test plays the owner here and answers yes to what the agent asked.
  const yes=async pending=>{
   const path='/agents/api/approvals/'+resultOf(pending)._meta['com.runeditrun/approval'].id,{approval}=await person(path)
   await person(path+'/approve',{revision:approval.revision,summary_sha256:approval.summary_sha256,yes:approval.yes})
   return approval.summary.items.join('\n')
  }
  const mailed=sent.length,asked=await yes(await call(held+'release',args(waiting.id)))
  for(const words of [/claims to be from dana@shop\.example\.test/,/sender is not proven/,/new ticket of its own/])assert.match(asked,words)
  await f.advanceRevision(free)
  await app.scheduled();await app.drainJobs()

  const after=await done(held+'list'),ticket=after.released[0].id
  assert.deepEqual([after.held,after.released_unanswered,after.released[0].subject],[0,1,'Damaged parcel'])
  assert.notEqual(ticket,theirs)
  assert.equal((await done(open,{id:theirs})).messages.length,1,'the ticket it pointed at is untouched')
  const made=await done(open,{id:ticket})
  assert.equal(made.messages.length,0,'an unproven sender never speaks as the customer')
  assert.deepEqual([made.ticket.requester_email.verified,made.ticket.requester_email.basis],[false,'unauthenticated_mail'])
  const {notes}=await done('happytohelp.notes.read',{id:ticket})
  assert.match(notes[0].content,/unverified sender: dana@shop\.example\.test[^]*My parcel is damaged/)
  const [attachment]=await app.sql('SELECT m.id,m.filename,m.size FROM media m JOIN conversation_note_media n ON n.media_id=m.id WHERE m.conversation_id=?',ticket)
  assert.equal(attachment.filename,'damage.txt');assert.ok(attachment.size>0)
  const bytes=await app.call(`/api/conversations/${ticket}/media/${attachment.id}`,{token:owner.token})
  assert.equal(bytes.status,200);assert.match(String(bytes.text??bytes.data),/photo/)
  assert.equal(sent.length,mailed,'a release writes to nobody')
  assert.equal((await queue()).held_mail.released_unanswered,1)
  assert.equal(errorCode(await call(held+'release',args(waiting.id))),'already_released')

  // Mail that proves its sender and was only marked as spam becomes that customer's waiting message, once.
  await post('bo@garden.example.test','Rake order',{headers:'X-Spam-Flag: YES\r\n'})
  const [spam]=(await done(held+'list')).mail,prompted=prompts.length,out=sent.length
  assert.deepEqual([spam.reason,spam.sender_proven],['spam',true])
  const both=await Promise.all([1,2].map(()=>call(held+'release',args(spam.id))))
  const won=both.filter(answer=>errorCode(answer)===undefined).map(answer=>resultOf(answer).structuredContent)
  assert.equal(won.length,1);assert.equal(won[0].became,'customer_message')
  assert.equal(errorCode(both.find(answer=>errorCode(answer)!==undefined)),'already_released')
  await app.scheduled();await app.drainJobs()
  const waits=(await queue()).conversations
  assert.deepEqual(waits.filter(row=>row.subject==='Rake order').map(row=>row.id),[won[0].ticket_id])
  assert.equal((await app.sql("SELECT id FROM audit_events WHERE action='email.suspended_recovered'")).length,1)
  assert.deepEqual([prompts.length,sent.length],[prompted,out],'neither AI nor a notice answers it')

  // The agent answers the claimed address only once a teammate has confirmed it. That takes the ticket off the list.
  const answer=async()=>call(reply,{id:ticket,content:'We will send a new one.',revision:made.ticket.revision,last_message_id:made.ticket.last_message_id,money:'none',idempotency_key:randomUUID()})
  assert.equal(errorCode(await answer()),'recipient_unavailable','no reply is kept that would reach nobody')
  await native(`${desk}/contacts/${made.ticket.requester.id}`,{method:'PUT',body:{provided_email:'dana@shop.example.test'}})
  await yes(await answer());await app.scheduled()
  assert.deepEqual(sent.slice(out).flatMap(({to})=>recipients({to})),['dana@shop.example.test'])
  assert.equal((await queue()).held_mail,undefined)

  // A request a connected form handed over waits in the same place, and is released as its own kind of ticket.
  await native(desk+'/settings',{method:'PUT',body:{api_abuse_terms:['raffle']}})
  const machine=await native(desk+'/connections/tokens',{body:{name:'Contact form',source_product:'website',scopes:['conversations:create']}})
  const request=await app.call('/api/v1/conversations',{token:machine.token,headers:{'Idempotency-Key':randomUUID()},body:{requester:{email:'kim@lane.example.test'},subject:'Raffle prize',body:'Did I win the raffle?'}})
  assert.equal(request.status,202)
  const [formed]=(await done(held+'list')).mail
  assert.deepEqual([formed.came_by,formed.reason,formed.sender_proven],['form','content_abuse',false])
  const asForm=await done(held+'release',args(formed.id))
  assert.ok((await queue()).conversations.some(row=>row.id===asForm.ticket_id&&row.subject==='Raffle prize'))
  assert.equal(errorCode(await call(held+'release',args(formed.id))),'already_released')

  // A teammate at the Suspended page and the agent release one message together: one ticket, one note.
  await post('eve@road.example.test','Both at once',forward)
  const [shared]=(await done(held+'list')).mail
  await Promise.all([app.call(`${desk}/suspended/${shared.id}/recover`,{token:owner.token,body:{asNote:true,conversationId:''}}),call(held+'release',args(shared.id))])
  const {released}=await done(held+'list')
  assert.deepEqual(released.map(row=>row.subject),['Both at once'])
  assert.equal((await done('happytohelp.notes.read',{id:released[0].id})).notes.length,1)
  assert.equal((await app.sql("SELECT id FROM audit_events WHERE action='email.suspended_recovered_note' AND target_id=?",released[0].id)).length,1)

  // A teammate may answer the claimed address without that.
  const {data}=await native(`/api/dashboard/projects/${project}/conversations/${released[0].id}/ticket`)
  await native(`/api/conversations/${released[0].id}/messages`,{body:{localId:randomUUID(),content:'Thank you.',expectedRevision:data.revision,expectedLastMessageId:data.last_message_id}})
  await app.scheduled()
  assert.deepEqual(recipients({to:sent.at(-1).to}),['eve@road.example.test'])

  // Erasing the person takes the held message and what the door kept of it.
  await post('dana@shop.example.test','Second forward',forward)
  const [last]=(await done(held+'list')).mail
  await done(held+'read',{id:last.id})
  const customer=(await done(open,{id:theirs})).ticket.requester.id
  await native(`${desk}/contacts/${customer}/erase`,{body:{}})
  assert.equal((await done(held+'list')).held,0)
  assert.equal(errorCode(await call(held+'release',args(last.id))),'not_found')
  for(const table of ['agent_door_calls','agent_door_approvals','agent_door_audit'])assert.doesNotMatch(JSON.stringify(await app.sql('SELECT * FROM '+table)),/dana@shop|Second forward/,table)
 }finally{await app.close()}
}

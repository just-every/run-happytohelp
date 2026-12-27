import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {managedEdge} from '../email/rer-edge.mjs'
import {shop} from './ask-owner.mjs'

const reply='happytohelp.conversations.reply',start='happytohelp.conversations.start',read='happytohelp.conversations.read',resend='https://api.resend.com/emails'

/** The mail an owner says yes to is the mail the customer gets. When anything around the words changes after that, nothing leaves on the old yes. */
export async function approvedMailJourney(t){
 await firstSender(t,true)
 await firstSender(t,false)
 const {app,owner,person,call,view,answer,decide,mailed,write,args,shows}=await shop(t)
 const settings=`/api/management/projects/${owner.projectId}/email-settings/agent-mail`
 const lines=body=>app.ok(settings,{method:'PUT',token:owner.token,body})
 const left=()=>app.requests.filter(request=>request.url===resend).map(request=>JSON.parse(request.body))
 const shownAs=(summary,mail)=>{for(const words of [mail.text,'Subject: '+mail.subject,'From: '+mail.from])assert.ok(summary.items.includes(words),JSON.stringify([words,summary.items]))}
 const asks=async(id,content,more={})=>{const body={...await args(id,content,'Check the words first.'),...more},held=await call(reply,body);assert.ok(held.approval,JSON.stringify(held));return {body,held,summary:(await view(held.approval)).summary}}
 const mailOf=async id=>(await call(read,{id})).content.messages.at(-1).email_status

 // In HappyToHelp and in what the Business is given, the whole mail stands as it leaves.
 const ann=await write('ann'),first=await asks(ann,'Your **part** arrives today.')
 const ask=await shows(first.held.request,'pending'),page=await (await app.request('/agents/approvals/'+first.held.approval,{headers:{Origin:app.origin,Cookie:'h2h_session='+owner.token}})).text()
 assert.equal(await decide(first.held.approval),'executed');assert.equal(await mailed(first.body.content),1)
 const mail=left().at(-1);shownAs(first.summary,mail)
 assert.deepEqual([ask.text,ask.subject],[mail.text,mail.subject])
 assert.ok(page.includes(mail.html.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')),'and its formatted view')
 assert.ok(!mail.text.includes('Agent door conformance'),'the name an agent signed in under is not the customer’s to read')

 // The name changes while the owner is asked: the old yes sends nothing, and the new request shows the new mail.
 const bob=await write('bob'),second=await asks(bob,'Your order is packed.')
 const own='Written with an AI assistant, read and approved by the owner'
 assert.equal((await app.call(settings,{method:'PUT',token:owner.token,body:{name:'Har\u202ebour',line:own}})).status,400)
 await lines({name:'Harbour Tours',line:own})
 assert.deepEqual((({state,code})=>({state,code}))((await answer(second.held.approval)).data.approval),{state:'refused',code:'approval_evidence_changed'})
 assert.equal(await mailed(second.body.content),0)
 const again=await asks(bob,second.body.content)
 assert.equal(await decide(again.held.approval),'executed');assert.equal(await mailed(second.body.content),1)
 shownAs(again.summary,left().at(-1))
 assert.deepEqual(left().at(-1).text.split('\n').slice(0,2),['Harbour Tours',own])

 // It changes after the yes, while a first message still queues and a reply waits for its time: neither leaves, and each can be asked anew.
 await write('cat')
 const letter=(who,content)=>({people:[who+'@example.test'],subject:'Friday class',content,money:'none',idempotency_key:randomUUID()})
 const third=letter('cat','The class moves to Friday.'),queued=await call(start,third)
 const dan=await write('dan'),later=await asks(dan,'We open at nine tomorrow.',{send_at:new Date(Date.now()+3600000).toISOString()})
 assert.equal(await decide(later.held.approval),'executed');assert.equal(await decide(queued.approval),'executed')
 const {conversation_id:opened}=(await call(start,third)).content.started[0]
 await lines({name:'Harbour Kayaks',line:own})
 await app.db.prepare("UPDATE workflow_schedules SET due_at=? WHERE state='pending'").bind(Date.now()-1).run()
 assert.equal(await mailed(third.content),0);assert.equal(await mailed(later.body.content),0)
 assert.equal((await mailOf(opened)).state,'mail_changed')
 assert.equal((await call(read,{id:dan})).content.ticket.scheduled_replies[0].state,'cancelled')
 const anew=await asks(dan,later.body.content)
 assert.equal(await decide(anew.held.approval),'executed');assert.equal(await mailed(later.body.content),1)

 // A first message is shown the same way. Mail that nobody read never says that somebody did.
 const fourth=letter('bob','The class moves to Monday.'),{approval}=await call(start,fourth),{summary}=await view(approval)
 assert.equal(await decide(approval),'executed');assert.equal(await mailed(fourth.content),1)
 assert.ok(summary.items.includes(left().at(-1).text));assert.ok(left().at(-1).text.includes(own))
 const eve=await write('eve'),kind=await call(reply,await args(eve,'Your parcel is at the depot.'))
 assert.equal(await decide(kind.approval),'executed')
 const fay=await write('fay'),unread=await call(reply,await args(fay,'Your parcel left today.'))
 assert.ok(unread.content?.message.id,JSON.stringify(unread));assert.equal(await mailed('Your parcel left today.'),1)
 assert.ok(!left().at(-1).text.includes(own)&&left().at(-1).text.startsWith('Harbour Kayaks\n'))

 // Both left out, while a first message waits: the old yes sends nothing. From then on a mail begins with the words, asked about or not.
 const fifth=letter('ann','The class moves to Tuesday.'),waits=await call(start,fifth)
 await lines({name:false,line:false})
 assert.equal((await answer(waits.approval)).data.approval.code,'approval_evidence_changed')
 const bare={...fifth,idempotency_key:randomUUID()},asked=await call(start,bare),{summary:plain}=await view(asked.approval)
 assert.equal(await decide(asked.approval),'executed');assert.equal(await mailed(fifth.content),1)
 assert.ok(plain.items.includes(left().at(-1).text));assert.ok(left().at(-1).text.startsWith(fifth.content))
 await call(reply,await args(await write('gus'),'Your parcel waits here.'));assert.equal(await mailed('Your parcel waits here.'),1)
 assert.ok(left().at(-1).text.startsWith('Your parcel waits here.'));assert.ok(!/AI|<strong>/.test(left().at(-1).html))
}

// Start with the mailbox first claim actually provisions, before a company name is known.
async function firstSender(t,managed){
 const edge=managedEdge(),mail=managed?edge.add('sender'):{EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:'desk@example.test',INBOUND_EMAIL_TOKEN:'synthetic-inbound'}
 const {app,owner,f:{native},call,args,view,decide,answer}=await shop(t,options=>startApp({...options,bindings:{...mail,...options.bindings},outbound:managed?edge.outbound:options.outbound}),{fresh:true})
 const project=owner.projectId,path='/api/management/projects/'+project
 const stored=()=>app.first('SELECT from_name,from_address,inbound_address,is_enabled FROM email_settings WHERE project_id=?',project)
 const seed=await stored(),address=managed?mail.RER_MAIL_ADDRESS:mail.EMAIL_FROM
 assert.deepEqual([seed.from_name,seed.from_address,seed.is_enabled],['My workspace',address,1])
 const rename=(name,brand_name)=>native(path+'/settings',{method:'PUT',body:{name,brand_name}})
 const sender=async()=>(await call('happytohelp.integrations.read')).content.email
 const email='buyer@example.test',contact=(await native(path+'/contacts',{body:{email,name:'Fin'}})).data
 const {id}=await native('/api/conversations',{body:{projectId:project,contactId:contact.id}})
 const ask=async content=>{
  const held=await call(reply,await args(id,content,'Check the words first.'))
  assert.ok(held.approval,JSON.stringify(held))
  return {approval:held.approval,items:(await view(held.approval)).summary.items}
 }
 const settle=async()=>{await app.drainJobs();await app.scheduled();await app.drainJobs()}
 const left=()=>app.requests.filter(r=>r.url===(managed?mail.MAIL_RELAY_URL:resend)).map(r=>JSON.parse(r.body)).filter(row=>row.to.includes(email))
 const send=async(content,from,name=from)=>{
  const before=left().length,read=await sender(),{approval,items}=await ask(content)
  assert.deepEqual([read.from_name,read.from_address,read.above_your_words.name],[from,address,name])
  assert.ok(items.includes('From: '+from+' <'+address+'>'))
  assert.equal(await decide(approval),'executed')
  await settle()
  assert.equal(left().length,before+1)
  const sent=left().at(-1)
  assert.ok(items.includes(sent.text))
  assert.equal(sent.text.split('\n')[0],name)
  assert.ok(sent.html.includes('<strong>'+name.replaceAll('&','&amp;')+'</strong>'))
  if(managed){
   assert.equal(sent.mailboxId,mail.RER_MAILBOX_ID)
   assert.ok(sent.replyTo.startsWith(address.split('@')[0]+'+r.'))
   assert.equal(sent.from,undefined)
  }else assert.equal(sent.from,from+' <'+address+'>')
 }

 if(managed){
  // Same spelling, explicitly chosen in another workspace. It has no first-claim marker.
  const other=await native('/api/management/projects',{body:{name:'My workspace',allowed_origin:'https://other.example.test'}})
  const base='/api/management/projects/'+other.id
  await native(base+'/settings',{method:'PUT',body:{name:'Other shop',brand_name:'Other brand'}})
  assert.equal((await native(base+'/email-settings/agent-mail')).data.company,'My workspace')
 }
 const waiting=await ask('We can help today.')
 await rename('Lake Studio')
 assert.equal((await answer(waiting.approval)).data.approval.code,'approval_evidence_changed')
 await settle()
 assert.equal(left().length,0)
 await send('We can help today.','Lake Studio')

 // The owner already said yes, but this first email has not left the queue.
 const letter={people:[email],subject:'Dispatch',content:'Your parcel is on its way.',money:'none',idempotency_key:randomUUID()}
 const queued=await call(start,letter)
 assert.equal(await decide(queued.approval),'executed')
 const opened=(await call(start,letter)).content.started[0].conversation_id
 await rename('Lake Office','Pine & Oak')
 await settle()
 assert.equal((await call(read,{id:opened})).content.messages.at(-1).email_status.state,'mail_changed')
 assert.equal(left().length,1)
 await send('Your parcel is ready.','Pine & Oak')
 assert.deepEqual(await stored(),seed)

 await native(path+'/email-settings',{method:'PUT',body:{...seed,from_name:'Returns'}})
 await rename('Lake Supply','Other brand')
 await native(path+'/email-settings/agent-mail',{method:'PUT',body:{name:'Packing team'}})
 await send('Please keep the box.','Returns','Packing team')
 assert.equal(left().length,3)
}

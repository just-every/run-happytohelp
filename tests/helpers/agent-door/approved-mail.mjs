import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {shop} from './ask-owner.mjs'

const reply='happytohelp.conversations.reply',start='happytohelp.conversations.start',read='happytohelp.conversations.read',resend='https://api.resend.com/emails'

/** The mail an owner says yes to is the mail the customer gets. When anything around the words changes after that, nothing leaves on the old yes. */
export async function approvedMailJourney(t){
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

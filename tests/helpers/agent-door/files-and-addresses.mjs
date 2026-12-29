import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {shop} from './ask-owner.mjs'

const reply='happytohelp.conversations.reply',start='happytohelp.conversations.start',add='happytohelp.files.add',resend='https://api.resend.com/emails'
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex'),pdf=text=>Buffer.from(`%PDF-1.4\n% ${text}\n%%EOF\n`)

/** A bill goes with a mail after the owner's yes, as the very bytes he could open, and mails to one address he named go by themselves. */
export async function filesAndAddressesJourney(t){
 const {app,owner,person,call,view,decide,mailed,write,args,today}=await shop(t)
 const cookie={Cookie:'h2h_session='+owner.token},page=async path=>(await app.request(path,{headers:cookie})).text()
 const put=(id,body)=>app.request('/agents/files/'+id,{method:'PUT',body,raw:true}).then(response=>response.status)
 const hand=(bytes,whom,filename='bill-2031.pdf')=>call(add,{filename,size:bytes.length,sha256:sha256(bytes),for:whom,idempotency_key:randomUUID()})
 const attached=text=>app.requests.filter(request=>request.url===resend).map(request=>JSON.parse(request.body)).filter(mail=>mail.text.includes(text)).flatMap(mail=>mail.attachments??[]).map(file=>[file.filename,sha256(Buffer.from(file.content,'base64'))])
 const letter=(who,content,more={})=>({people:[who+'@example.test'],subject:'Your bill',content,money:'none',idempotency_key:randomUUID(),...more})

 const files=async yes=>assert.equal((await person('/agents/api/mail-files',{yes})).status,200)
 await files('ask')
 const ann=await write('ann'),bob=await write('bob'),bill=pdf('Ann, 72 euros'),swapped=pdf('Bob, 31 euros')
 for(const name of ['bill.pdf.exe','bill','bill.html'])assert.equal((await hand(bill,ann,name)).error.code,'file_type_refused')
 const {id}=(await hand(bill,ann)).content.file
 assert.equal(await put(id,swapped),422);assert.equal(await put(id,bill),200);assert.equal(await put(id,swapped),422)
 const words='Your bill is attached.',held=await call(reply,{...await args(ann,words),file_ids:[id]})
 assert.ok(held.approval,'the owner chose to review every file');assert.ok((await page('/agents/approvals/'+held.approval)).includes(`href="/agents/files/${id}"`))
 assert.equal(sha256(Buffer.from(await (await app.request('/agents/files/'+id,{headers:cookie})).arrayBuffer())),sha256(bill))
 assert.ok(!(await today(held.request.arguments,{press:true,headers:{'Rer-Business-Today':'v1','Rer-Native-Approval-Press':'v1'}})).data.press,'he answers it where he can open the file')
 assert.equal((await call(reply,{...await args(bob,words),file_ids:[id]})).error.code,'file_for_somebody_else')

 // A second bill for somebody else stands beside it on one page, each with its own file.
 const second=(await hand(swapped,'bob@example.test','bill-2032.pdf')).content.file;await put(second.id,swapped)
 const other=await call(start,letter('bob','Your other bill is attached.',{file_ids:[second.id]})),together=await page('/agents/together')
 for(const [request,file] of [[held.approval,id],[other.approval,second.id]])assert.ok(together.includes(`value="${request}"`)&&together.includes(`href="/agents/files/${file}"`))
 assert.equal(await decide(held.approval),'executed');assert.equal(await mailed(words),1);assert.equal(await mailed('Your other bill'),0,'a yes sends its own mail only')
 assert.deepEqual(attached(words),[['bill-2031.pdf',sha256(bill)]])
 assert.match(await page('/agents/approvals/'+held.approval),new RegExp(`data-mail-state="sent"[\\s\\S]*href="[^"]*${ann}"`),'his page says how the mail stands and links its ticket')
 // The same bytes for the same person, and for somebody else: the agent reads who has them, whatever the words, and nothing stops it.
 for(const [whom,own] of [[ann,true],['ann@example.test',true],[bob,false]]){
  const {earlier_mails:{mails}}=(await hand(bill,whom)).content
  assert.deepEqual(mails.map(mail=>[mail.ticket_id,mail.to_this_person,mail.email_status.state]),[[ann,own,'sent']])
 }
 assert.deepEqual((await hand(pdf('Ann, 73 euros'),ann)).content.earlier_mails.mails,[],'a corrected bill is another file')

 // One address the owner names. Files follow his choice. Other addresses and sums still ask.
 const first=await call(reply,{...await args(ann,'We collect the beans on Friday.'),ask_for_address:true}),asked=await view(first.approval)
 assert.equal(asked.address.address,'ann@example.test');assert.equal(await decide(first.approval),'executed')
 await files('policy')
 const copy=(await hand(bill,ann)).content.file,beans=pdf('Ann, two sacks'),order=(await hand(beans,'ann@example.test','order.pdf')).content.file
 assert.equal(await put(copy.id,bill),200);assert.equal(await put(order.id,beans),200)
 const goes=await call(reply,{...await args(ann,'Friday at nine is fine.'),file_ids:[copy.id]}),anew=await call(start,letter('ann','Two more sacks for January, please.',{file_ids:[order.id]}))
 assert.ok(goes.content?.message&&anew.content?.started.length===1,JSON.stringify([goes,anew]))
 await mailed('Friday at nine')
 assert.deepEqual(attached('Friday at nine'),[['bill-2031.pdf',sha256(bill)]])
 assert.deepEqual(attached('Two more sacks'),[['order.pdf',sha256(beans)]])
 await files('ask')
 const next=(await hand(bill,ann)).content.file
 assert.equal(await put(next.id,bill),200)
 const waits=(await call(start,letter('ann','For next Friday.',{file_ids:[next.id]}))).approval,{revision,summary_sha256,yes:once}=await view(waits)
 // A Pause holds the mail and keeps the question: the page says so and has no Approve, and a yes that comes all the same is not used up.
 assert.equal((await person('/agents/api/pause',{paused:true})).status,200)
 const quiet=await page('/agents/approvals/'+waits);assert.ok(quiet.includes('data-agents-paused')&&!quiet.includes('data-approval-action="approve"'))
 const early=await person(`/agents/api/approvals/${waits}/approve`,{revision,summary_sha256,yes:once})
 assert.deepEqual([early.status,early.data.code,early.data.approval.state],[409,'agents_paused','pending'])
 assert.equal((await person('/agents/api/pause',{paused:false})).status,200)
 assert.equal(await mailed('For next Friday'),0,'the end of a Pause sends nothing')
 assert.equal(await decide(waits),'executed');assert.equal(await mailed('For next Friday'),1)
 for(const more of [await call(reply,await args(bob,'Friday at nine is fine.')),await call(start,letter('bob','Two more sacks.')),await call(start,letter('ann','For both.',{people:['ann@example.test','bob@example.test']})),
  await call(reply,await args(ann,'That makes 412.70 euros.')),await call(reply,await args(ann,'You get a tenth back.',undefined,'decides'))])assert.ok(more.approval,JSON.stringify(more))
 await app.db.prepare('INSERT INTO conversation_participants(id,conversation_id,contact_id,created_at,joined_via) SELECT ?,?,contact_id,?,? FROM conversations WHERE id=?').bind(randomUUID(),ann,Date.now(),'operator',bob).run()
 assert.ok((await call(reply,await args(ann,'Now somebody reads along.'))).approval)
 assert.equal((await call(reply,{...await args(ann,'And may this go?'),ask_for_address:true})).error.code,'invalid_arguments')
 const [yes]=(await person('/agents/api/standing')).data.standing.filter(row=>!row.revoked_at)
 assert.equal(yes.address,'ann@example.test');await person('/agents/api/standing/'+yes.id+'/take-back',{})
 assert.ok((await call(start,letter('ann','And one more sack.'))).approval)
}

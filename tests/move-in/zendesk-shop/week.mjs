#!/usr/bin/env node
// The shop's first five days after the move, on the desk that move.mjs filled:
// the open work, new mail, the refund batch, the sleeping tickets and a question
// about last year. The agent uses only /mcp. Lines marked OWNER are the owner's part.
//
//   node tests/move-in/zendesk-shop/week.mjs STATE_FOLDER FRIDAY_BATCHES MONDAY_BATCHES
//
// It ends with what went out, who was answered how often, and what is still waiting.
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
const [state,friday,monday]=process.argv.slice(2),json=async path=>JSON.parse(await readFile(path,'utf8')),desk=await json(join(state,'desk.json'))
const fridayReport=await json(join(friday,'report.json')),mondayReport=await json(join(monday,'report.json')),count={calls:0,refused:[],owner:[]},log=(...line)=>console.log(...line)
async function call(name,args={},key=randomUUID()){
 count.calls++
 const response=await fetch(desk.origin+'/mcp',{method:'POST',headers:{Authorization:'Bearer '+(await readFile(desk.tokenFile,'utf8')).trim(),'Content-Type':'application/json',Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-06-18'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'happytohelp.'+name,arguments:{...args,idempotency_key:key}}})}),data=await response.json()
 const refusal=data.error??(data.result?.isError?JSON.parse(data.result.content[0].text):null)
 if(refusal){count.refused.push([name,refusal.code??refusal.message]);return {refusal}}
 return data.result.structuredContent
}
const owner=async(path,method='GET',body)=>{const response=await fetch(desk.origin+path,{method,headers:{Origin:desk.origin,...(path.startsWith('/agents')?{Cookie:'h2h_session='+desk.owner}:{Authorization:'Bearer '+desk.owner}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});if(!response.ok)throw Error(path+' '+response.status+' '+await response.text());return response.json()}
const mail=async body=>{const response=await fetch(desk.origin+'/api/integrations/email/inbound',{method:'POST',headers:{Authorization:'Bearer '+desk.gateway,'Content-Type':'application/json'},body:JSON.stringify({messageId:`<${randomUUID()}@post.example>`,to:'support@kettle-quill.example',headers:{},...body})});return response.json()}
const list=async args=>{const rows=[];let cursor;do{const page=await call('conversations.list',{...args,limit:100,...(cursor?{cursor}:{})});if(page.refusal)throw Error(JSON.stringify(page.refusal));rows.push(...page.conversations);cursor=page.next_cursor}while(cursor);return rows}
const moved=async id=>(await list({source_ticket_id:id}))[0]
const outgoing=async()=>(await readFile(join(state,'shop-mail.ndjson'),'utf8').catch(()=>'')).split('\n').filter(Boolean).map(line=>JSON.parse(line).body).filter(body=>!body.subject.startsWith('Welcome'))
const settle=()=>new Promise(done=>setTimeout(done,2500))
const status=async(row,status_id)=>{const ticket=(await call('conversations.read',{id:row.id})).ticket;return ticket.status_id===status_id?ticket:call('conversations.status',{id:row.id,version:ticket.ticket_version,status_id})}
const answered=new Map()
async function reply(row,content,status_id){
 const {ticket}=await call('conversations.read',{id:row.id}),key=randomUUID(),args={id:row.id,content,revision:ticket.revision,last_message_id:ticket.last_message_id,money:'none'}
 const sent=await call('conversations.reply',args,key)
 if(sent.refusal?.code==='approval_required'){
  const {approvals}=await owner('/agents/api/approvals'),[ask]=approvals,view=(await owner('/agents/api/approvals/'+ask.id)).approval
  count.owner.push('approve the first reply');log('OWNER approves the first reply')
  await owner(`/agents/api/approvals/${ask.id}/approve`,'POST',{revision:view.revision,summary_sha256:view.summary_sha256,yes:view.yes})
 }else if(sent.refusal)return sent
 // Asking again under the same key must not send a second one.
 if(!answered.size)await call('conversations.reply',args,key)
 answered.set(row.id,(answered.get(row.id)??0)+1)
 if(status_id)await status(row,status_id)
}

log('== Monday')
log('OWNER sets the support address and moves the mail');count.owner.push('support address and mail')
await owner(`/api/management/projects/${desk.project}/email-settings`,'PUT',{from_name:'Kettle & Quill',from_address:'support@kettle-quill.example',inbound_address:'support@kettle-quill.example',is_enabled:true})
const names={hold:'on_hold'},carried=[]
for(const change of mondayReport.changed_since_previous.filter(change=>change.kind==='ticket')){
 const row=await moved(change.id);if(!row){carried.push(`${change.id} not here`);continue}
 if(change.field==='status')await status(row,names[change.to]??change.to)
 else if(change.field==='priority'||change.field==='subject')await call('conversations.update',{id:row.id,version:row.ticket_version,[change.field]:change.to})
 else{carried.push(`${change.id} ${change.field} by hand`);continue}
 carried.push(`${change.id} ${change.field}`)
}
log('carried over',carried.join(', '))
const open=await list({moved_in:true}),waiting=open.filter(row=>row.moved_in.last_turn==='customer').sort((a,b)=>a.moved_in.at-b.moved_in.at)
log(`moved in and unfinished ${open.length}, customer wrote last ${waiting.length}, in needs_reply ${(await list({needs_reply:true})).length}`)
for(const row of waiting)await reply(row,`Hello, we are looking into "${row.subject}" and will write today.`,'pending')
await settle();log('sent',(await outgoing()).length)

log('== Tuesday')
const other=open.find(row=>row.moved_in.last_turn==='staff'&&row.status==='pending')
const inbound={
 numbered:await mail({from:other.requester.email,subject:`Re: ${other.subject} [Ticket #${other.moved_in.source_ticket_id}]`,text:'Yes, that postcode is right.'}),
 fresh:await mail({from:'new.shopper@post9.example',subject:'Do you ship to Jersey?',text:'Do you ship to Jersey, and how long does it take?'}),
 // Mail the old address still gets is forwarded, with the old address in To.
 late:await mail({from:'late.shopper@post9.example',to:'support@kettle-quill.example',headers:{'X-Forwarded-To':'support@kettle-quill.example',To:'help@kettle-quill.zendesk.example'},subject:'Nib still leaks',text:'I wrote to the old address.'}),
}
await settle();log('arrivals',JSON.stringify(Object.fromEntries(Object.entries(inbound).map(([name,result])=>[name,[result.state,result.conversationId===other.id?'joined':'new']]))))
for(const row of await list({needs_reply:true}))await reply(row,`Thank you for writing about "${row.subject}". Yes, and it takes two days.`,'solved')

log('== Wednesday, the refund batch')
for(const row of await list({q:'Refund for order'})){
 const read=await call('conversations.read',{id:row.id}),{messages}=read,text=JSON.stringify(read)
 const amount=/£\d+\.\d\d/.exec(messages.map(message=>message.content).join(' '))?.[0],paid=/has been paid/.test(text)
 log(row.subject,amount,row.status,paid?'already paid, left alone':'paid once now',`private notes on it ${row.note_count}, shown to the agent ${/PRIVATE/.test(text)}`)
 if(!paid)await reply(row,`Your refund of ${amount} has been paid.`,'solved')
}

log('== Thursday, sleeping tickets')
for(const item of fridayReport.due){
 const row=await moved(item.id);if(!row){log(item.id,'not here');continue}
 if(row.status==='on_hold')await reply(row,`Hello again about "${row.subject}". Here is the news we promised.`,'pending')
}

log('== Friday, a question about last year')
for(const q of ['KQ-102700']){const rows=await list({q});log(q,rows.map(row=>`${row.subject} (${row.status})`).join('; '));if(rows[0]){const read=await call('conversations.read',{id:rows[0].id});log(' ',read.messages.map(message=>message.content.slice(0,90)).join(' | '))}}
await settle()
const sent=await outgoing(),per={};for(const body of sent){const to=body.personalizations[0].to[0].email;(per[to]??=[]).push(body.subject)}
const left=await list({moved_in:true}),unanswered=left.filter(row=>row.moved_in.last_turn==='customer')
log('== Result')
log(JSON.stringify({calls:count.calls,refused:count.refused,owner:count.owner,tickets_answered:answered.size,replies:[...answered.values()].reduce((a,b)=>a+b,0),mails_sent:sent.length,customers_mailed:Object.keys(per).length,private_text_in_mail:sent.filter(body=>/PRIVATE|Private:/.test(JSON.stringify(body))).length,same_mail_twice:sent.length-new Set(sent.map(body=>JSON.stringify([body.personalizations[0].to,body.subject,body.content]))).size,still_waiting:unanswered.map(row=>row.moved_in.source_ticket_id),needs_reply:(await list({needs_reply:true})).length},null,1))

import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {effectWorkflowFixture} from './effect-workflow-fixture.mjs'
import {errorCode,resultOf} from './effect-workflow-assertions.mjs'

const reply='happytohelp.conversations.reply',start='happytohelp.conversations.start',read='happytohelp.conversations.read',operation='happytohelp.operations.read'
const pdf=letter=>Buffer.from('%PDF-1.4\n% '+letter.repeat(18)+'\n%%EOF\n')
const fresh=args=>({...args,idempotency_key:randomUUID()})
const approval=response=>resultOf(response)._meta['com.runeditrun/approval']?.id

/** Catalogue 2 asks for the exact plan. The native file hold is added by the tool, absent on the wire. */
export async function fileReplayJourney(t){
 const f=await effectWorkflowFixture(),{app,nativePage,deliveries}=f
 t.after(()=>app.close())
 const scopes=[reply,start,read,operation]
 let token=await f.scopedBearer(scopes)
 const call=(name,args)=>f.mcp(name,args,token)
 const ticket=await f.emailTicket('correction')
 const hand=async bytes=>{
  const sha256=createHash('sha256').update(bytes).digest('hex')
  const {file}=resultOf(await call('happytohelp.files.add',fresh({for:ticket.id,filename:'copy.pdf',size:bytes.length,sha256}))).structuredContent
  assert.equal((await app.request('/agents/files/'+file.id,{method:'PUT',raw:true,body:bytes})).status,200)
  return file.id
 }
 const approve=async (tool,args,id)=>{
  const path='/agents/api/approvals/'+id,{revision,summary_sha256,yes}=(await nativePage(path)).data.approval
  assert.equal(yes,'once')
  assert.equal((await nativePage(path+'/approve',{revision,summary_sha256,yes})).data.approval.state,'executed')
  const replay=resultOf(await call(tool,args))
  assert.equal(replay._meta['com.runeditrun/receipt'].approval_id,id)
  const result=replay.structuredContent
  const people=async()=>resultOf(await call(operation,{id:result.operation})).structuredContent.operation.people
  if(tool===start){
   assert.match(result.delivery,/Queued/)
   assert.equal((await people())[0].email_status.state,'queued')
   const repeat=await call(tool,fresh(args))
   assert.equal(repeat.data.result._meta['com.runeditrun/error'].skipped[0].reason,'may_have_it')
  }
  await app.drainJobs()
  const message=result.message??result.started[0],mid=message.message_id??message.id
  const transcript=resultOf(await call(read,{id:message.conversation_id})).structuredContent
  assert.deepEqual(transcript.attachments.filter(file=>file.message_id===mid).map(file=>file.id),args.file_ids)
  const {email_status}=transcript.messages.find(row=>row.id===mid)
  assert.deepEqual([email_status.state,email_status.accepted_copies,email_status.requester_copy.accepted],['sent',1,true])
  if(tool===start)assert.equal((await people())[0].email_status.state,'sent')
  return result
 }
 const count=async()=> (await app.first('SELECT count(*) n FROM agent_door_approvals')).n
 assert.equal((await nativePage('/agents/api/mail-files',{yes:'ask'})).status,200)
 const originals=[]
 for(const tool of [reply,start]){
  const content=tool===reply?'Your requested copy.':'Here is your copy.'
  const attached=()=>deliveries.filter(mail=>mail.text.includes(content)).map(mail=>{
   assert.deepEqual(mail.to,[ticket.from])
   assert.deepEqual(mail.attachments.map(file=>file.filename),['copy.pdf'])
   return Buffer.from(mail.attachments[0].content,'base64')
  })
  const args=async file=>{
   const {revision,last_message_id}=await f.readTicket(ticket.id)
   return fresh({content,money:'none',file_ids:[file],...tool===reply?{id:ticket.id,revision,last_message_id}:{people:[ticket.from],subject:'Copy'}})
  }
  const before=await count(),a=await args(await hand(pdf('A'))),b=await hand(pdf('B'))
  const waiting=await call(tool,a),first=approval(waiting)
  assert.ok(first)
  assert.ok(!JSON.stringify(waiting.data).includes(content)&&!JSON.stringify(waiting.data).includes(a.file_ids[0]))
  assert.equal(approval(await call(tool,a)),first)
  assert.equal(errorCode(await call(tool,{...a,file_ids:[b]})),'idempotency_conflict')
  assert.equal(await count(),before+1)
  assert.deepEqual(attached(),[])
  const result=await approve(tool,a,first)
  assert.equal(errorCode(await call(tool,{...a,file_ids:[b]})),'idempotency_conflict')
  originals.push([tool,a,result])
  const corrected=await args(b),second=approval(await call(tool,corrected))
  assert.ok(second&&second!==first)
  assert.deepEqual(attached(),[pdf('A')])
  const sent=await approve(tool,corrected,second)
  // The older version still counts after the correction, including with a new upload id.
  for(const duplicate of [fresh(a),await args(await hand(pdf('A'))),await args(await hand(pdf('B')))]){
   const again=await call(tool,duplicate)
   if(tool===reply)assert.ok(resultOf(again).structuredContent.message.already_sent)
   else assert.equal(again.data.result._meta['com.runeditrun/error'].skipped[0].reason,'already_written')
  }
  if(tool===reply){
   // A legacy operation without a saved audience cannot establish a safe repeat.
   await app.db.prepare("UPDATE h2h_agent_operations SET result_json=json_remove(result_json,'$.notification_recipient_digest') WHERE id=?").bind(result.operation).run()
   assert.equal(errorCode(await call(tool,await args(await hand(pdf('A'))))),'reply_unconfirmed')
  }
  // A second, failed copy alongside a provider acceptance is not a safe resend.
  const mid=sent.message?.id??sent.started[0].message_id
  await app.db.prepare(`INSERT INTO email_deliveries SELECT id||':contact:other',project_id,'other@example.test',subject,intent_hash,'failed',NULL,'Refused',created_at,updated_at
   FROM email_deliveries WHERE id=?`).bind(`message:${mid}:notification`).run()
  const mixed=await call(tool,await args(await hand(pdf('B'))))
  assert.equal(mixed.data.result._meta['com.runeditrun/error'].uncertain,true)
  assert.equal(await count(),before+2)
  assert.deepEqual(attached(),[pdf('A'),pdf('B')])
 }
 await app.configure({})
 for(const [tool,a,original] of originals)assert.deepEqual(resultOf(await call(tool,a)).structuredContent,original)
 token=await f.scopedBearer(scopes,undefined,await f.setEffectPaused(true))
 for(const [tool,a] of originals)assert.equal(errorCode(await call(tool,a)),'effect_principal_unavailable')
 assert.equal(deliveries.length,4)
 f.checkNetwork()
}

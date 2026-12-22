import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const reply='happytohelp.conversations.reply',read='happytohelp.conversations.read',integrations='happytohelp.integrations.read'
const resend='https://api.resend.com/emails',inbound='support-inbound@example.test'

/** A reply marked with ask_owner waits for a yes of its own, and that yes allows nothing else. */
export async function askOwnerJourney(t){
 const f=await sponsorBindingFixture({document:autonomousPolicy(),withTicket:false,
  outbound:request=>Response.json(request.url===resend?{id:'fixture-'+randomUUID()}:{Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})})
 const {app,owner,context}=f
 t.after(()=>app.close())
 await f.connect();await f.adopt()
 await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:'support@example.test',INBOUND_EMAIL_TOKEN:'synthetic-inbound'})
 await app.db.prepare("INSERT OR REPLACE INTO email_settings VALUES(?,'Support','support@example.test',?,1,1)").bind(owner.projectId,inbound).run()
 const call=async(name,args={},version='2026-07-28')=>{
  const response=await app.call('/mcp',{token:await f.boundBearer([read,reply,integrations],context.consent),
   headers:{'Mcp-Method':'tools/call','Mcp-Name':name,'MCP-Protocol-Version':version,Accept:'application/json, text/event-stream'},
   body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':version}}}})
  assert.ok(response.data.result,JSON.stringify(response.data))
  const {structuredContent,_meta:meta}=response.data.result,error=meta['com.runeditrun/error']
  return {content:structuredContent,error,approval:(meta['com.runeditrun/approval']??error?.approval)?.id,words:meta['com.happytohelp/approval'],receipt:meta['com.runeditrun/receipt']}
 }
 const person=(path,body)=>app.call(path,{body,headers:{Origin:app.origin,Cookie:'h2h_session='+owner.token}})
 const view=async id=>(await person('/agents/api/approvals/'+id)).data.approval
 const decide=async(id,verb='approve')=>{
  const {revision,summary_sha256,yes}=await view(id)
  return (await person(`/agents/api/approvals/${id}/${verb}`,{revision,summary_sha256,yes})).data.approval.state
 }
 const standing=async()=>(await person('/agents/api/standing')).data.standing.filter(row=>!row.revoked_at)
 const settle=async()=>{for(let i=0;i<2;i++){await app.drainJobs();await app.scheduled()}}
 const mailed=async text=>{await settle();return app.requests.filter(request=>request.url===resend).map(request=>JSON.parse(request.body)).filter(item=>item.text?.includes(text)).length}
 const write=async name=>(await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer synthetic-inbound'},
  body:{from:name+'@example.test',to:inbound,messageId:`<${randomUUID()}@example.test>`,subject:'Order of '+name,text:'Can you help me with my order?'}})).conversationId
 const args=async(id,content,ask_owner)=>{
  const {ticket}=(await call(read,{id})).content
  return {id,content,revision:ticket.revision,last_message_id:ticket.last_message_id,idempotency_key:randomUUID(),...(ask_owner&&{ask_owner})}
 }
 const permission=async()=>(await call(integrations)).content.replies.state

 // Before any yes: the mark asks for these words alone, and an ordinary first reply still asks afterwards.
 const ann=await write('ann'),reason='Refunds 12 pounds after the return window.'
 assert.equal((await call(reply,await args(ann,'Hello.','   '))).error.arguments[0].argument,'ask_owner')
 const early=await args(ann,'We refund 12 pounds today.',reason),opened=await call(reply,early)
 assert.ok(opened.approval,JSON.stringify(opened))
 assert.match(opened.words.covers,/one reply/)
 assert.match(opened.words.does_not_cover,/no other reply/)
 const shown=await view(opened.approval)
 assert.deepEqual([shown.yes,shown.standing],['once',undefined])
 const page=(await person('/agents/approvals/'+opened.approval)).data
 for(const text of [reason,early.content,'Your yes sends this reply only.'])assert.ok(page.includes(text),text)
 assert.ok(!page.includes('from now on'))
 assert.equal(await mailed(early.content),0)
 assert.equal(await decide(opened.approval),'executed')
 assert.equal(await mailed(early.content),1)
 assert.deepEqual(await standing(),[])
 assert.equal(await permission(),'first_reply_asks')
 const bob=await write('bob'),first=await call(reply,await args(bob,'Your parcel is at the depot.'))
 assert.ok(first.approval,'an ordinary first reply still asks')
 const ordinary=await view(first.approval)
 assert.equal(ordinary.yes,'standing')
 assert.match(ordinary.standing.words,/told to ask you again.*does not check the words/)
 assert.equal(await decide(first.approval),'executed')
 const [grant]=await standing()
 assert.equal(await permission(),'allowed')

 // Under the lasting yes: without the mark even a refund goes out at once, with it the reply waits. Both send once.
 const cat=await write('cat'),plain=await args(cat,'We refund 34 pounds today.'),sent=await call(reply,plain)
 assert.equal(sent.receipt.standing_approval,grant.id)
 assert.equal((await call(reply,plain)).content.message.id,sent.content.message.id)
 assert.equal(await mailed(plain.content),1)
 const dan=await write('dan'),marked=await args(dan,'We refund 35 pounds today.',reason),held=await call(reply,marked)
 assert.ok(held.approval,JSON.stringify(held))
 assert.equal((await call(reply,marked)).approval,held.approval,'a repeat asks nothing new')
 assert.equal((await call(reply,marked,'2025-11-25')).error.code,'approval_required')
 const {ask_owner:_mark,...unmarked}=marked
 assert.equal((await call(reply,unmarked)).error.code,'idempotency_conflict','the mark cannot be dropped under its key')
 assert.equal(await mailed(marked.content),0)
 assert.equal(await decide(held.approval),'executed')
 const done=await call(reply,marked)
 assert.equal(done.receipt.approval_id,held.approval)
 assert.equal((await call(reply,marked)).content.message.id,done.content.message.id)
 assert.equal(await mailed(marked.content),1)
 assert.deepEqual(await standing(),[grant],'the yes he already gave stays as it was')
 const refused=await call(reply,await args(dan,'We refund 36 pounds as well.',reason))
 assert.equal(await decide(refused.approval,'reject'),'rejected')
 assert.equal(await mailed('We refund 36 pounds'),0)

 // Taking the lasting yes back leaves a marked reply waiting, and its yes does not bring the lasting one back.
 const eve=await write('eve'),waiting=await call(reply,await args(eve,'We refund 37 pounds today.',reason))
 await person('/agents/api/standing/'+grant.id+'/take-back',{})
 assert.equal(await decide(waiting.approval),'executed')
 assert.equal(await mailed('We refund 37 pounds'),1)
 assert.deepEqual(await standing(),[])
 const fay=await write('fay'),later=await call(reply,await args(fay,'Your parcel left today.'))
 assert.equal((await view(later.approval)).yes,'standing')
 assert.equal(await decide(later.approval,'reject'),'rejected')

 // His own rule that names customer sends and lets them go is his yes: a first ask already waiting still sends on his
 // yes, for those words only.
 const own=rule=>{const policy=autonomousPolicy();policy.rules.push({id:'own-rule',class:'external',...rule});return f.advanceRevision(policy)}
 const hal=await write('hal'),pending=await call(reply,await args(hal,'Your parcel is due on Tuesday.'))
 assert.ok(pending.approval,'the open policy alone still asks')
 await own({do:'autonomous'})
 assert.equal((await view(pending.approval)).yes,'once')
 assert.equal(await decide(pending.approval),'executed')
 assert.equal(await mailed('due on Tuesday'),1)
 assert.equal(await permission(),'allowed')

 // A policy that decides replies itself, by name, limit or review, cannot let a marked one pass.
 for(const [index,rule] of [{do:'autonomous'},{do:'autonomous',max_per_day:20,seed:'happytohelp'},{do:'review'}].entries()){
  await own(rule)
  const id=await write('gus-'+index),free=await call(reply,await args(id,`Your parcel is packed (${index}).`))
  assert.ok(free.content?.message.id,JSON.stringify(free))
  const words=`We refund 38 pounds today (${index}).`,asked=await call(reply,await args(id,words,reason))
  assert.ok(asked.approval,JSON.stringify(asked))
  assert.equal(await mailed(words),0)
  assert.equal(await decide(asked.approval),'executed')
  assert.equal(await mailed(words),1)
  assert.deepEqual(await standing(),[])
 }
}

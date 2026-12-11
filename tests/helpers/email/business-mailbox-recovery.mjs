import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

const tool='happytohelp.conversations.reconcile_email'
const deliveryId=id=>`message:${id}:notification`

export async function reconcileBusinessMailboxReplies({app,edge,owner,native,rpcResponse,conversation,contact,answer,expectOutcome,unknown}){
 const path=id=>`/api/dashboard/projects/${owner.projectId}/conversations/${id}`
 const reconcilePath=(id,messageId)=>`${path(id)}/messages/${messageId}/email-outcome`
 const args=(messageId,id=conversation.id)=>({id,message_id:messageId,idempotency_key:randomUUID()})
 const nativeOutcome=async messageId=>(await native(reconcilePath(conversation.id,messageId),{method:'POST'})).data
 const managerOutcome=async input=>{
  const {status,data}=await rpcResponse(tool,input)
  assert.equal(status,200)
  assert.ok(data.result&&!data.result.isError&&data.result.resultType!=='input_required','the authorized manager reconciles the existing reply')
  return data.result.structuredContent
 }
 const stored=id=>app.first('SELECT state,provider_id FROM email_deliveries WHERE id=?',deliveryId(id))
 const audit=id=>app.sql("SELECT source FROM audit_events WHERE project_id=? AND action='managed_mail.reconciled' AND target_id=?",owner.projectId,deliveryId(id))
 const posts=()=>edge.sends.length+edge.relayed.length
 const snapshot=async()=>({
  posts:posts(),
  entries:await app.sql('SELECT id FROM messages WHERE project_id=? UNION ALL SELECT n.id FROM conversation_notes n JOIN conversations c ON n.conversation_id=c.id WHERE c.project_id=? ORDER BY id',owner.projectId,owner.projectId),
  deliveries:await app.sql('SELECT id FROM email_deliveries WHERE project_id=? ORDER BY id',owner.projectId),
  head:await app.first('SELECT revision,last_message_id FROM conversations WHERE id=?',conversation.id),
 })

 const other=await native('/api/conversations',{body:{projectId:owner.projectId,contactId:contact.id}})
 const email='mailbox-collaborator@example.test',password=randomUUID()+'aA!'
 const {data:invite}=await native(`/api/management/projects/${owner.projectId}/agents`,{body:{email,role:'collaborator'}})
 await app.ok('/api/identity/accept-token',{body:{token:new URL(invite.invitationUrl).searchParams.get('token'),name:'Mailbox collaborator',password}})
 const collaborator=await app.ok('/api/identity/login',{body:{email,password}})
 await app.ok(path(conversation.id),{token:collaborator.token})
 await app.drainJobs()

 // Post once for each committed reply. The app sees a lost response, while the relay retains a final outcome.
 const pending=[]
 for(const [relayOutcome,state,source,content] of [
  ['accepted','sent','api','We refunded your order.'],
  ['before_provider_dispatch','failed','dashboard','Your proof of return has arrived.'],
  ['accepted','sent','both','The adjustment is on your receipt.'],
 ]){
  const before=posts()
  edge.loseResponseFor=relayOutcome
  const result=await answer(content)
  edge.loseResponseFor=null
  assert.ok(!result.isError&&result.resultType!=='input_required','the original reply is committed')
  const {message}=result.structuredContent
  assert.equal(message.email_status.state,'uncertain')
  assert.deepEqual(await stored(message.id),{state:'uncertain',provider_id:null})
  assert.equal(posts(),before+1,'one original POST reaches the relay')
  const providerId=state==='sent'?edge.receipts.at(-1).messageId:null
  pending.push({id:message.id,key:edge.sends.at(-1).messageKey,state,providerId,source})
  await expectOutcome(message.id,'uncertain')
 }

 const before=await snapshot(),lookupsBefore=edge.lookups.length
 const [scoped,roleDenied,wrongNative,wrongManager]=await Promise.all([
  rpcResponse(tool,args(unknown.id),{scope:'happytohelp.conversations.read'}),
  app.call(reconcilePath(conversation.id,unknown.id),{token:collaborator.token,method:'POST'}),
  app.call(reconcilePath(other.id,unknown.id),{token:owner.token,method:'POST'}),
  rpcResponse(tool,args(unknown.id,other.id)),
 ])
 assert.equal(scoped.status,403)
 assert.equal(scoped.data.error.data.code,'insufficient_scope')
 assert.equal(roleDenied.status,403)
 assert.equal(wrongNative.status,404)
 assert.equal(wrongManager.status,200)
 assert.equal(wrongManager.data.result?.isError,true)
 assert.equal(wrongManager.data.result?._meta?.['com.runeditrun/error']?.code,'not_found')
 assert.equal(edge.lookups.length,lookupsBefore,'refusals perform zero receipt lookups')

 // An absent receipt stays uncertain. Each public door can read the same command without resending it.
 for(const outcome of [await nativeOutcome(unknown.id),await managerOutcome(args(unknown.id))]){
  assert.equal(outcome.state,'uncertain')
 }
 assert.deepEqual(edge.lookups.slice(lookupsBefore),[unknown.key,unknown.key])
 assert.deepEqual(await stored(unknown.id),{state:'uncertain',provider_id:null})
 assert.equal((await audit(unknown.id)).length,0)
 await expectOutcome(unknown.id,'uncertain')

 let transitions=0
 for(const {id,key,state,providerId,source} of pending){
  const lookupCount=edge.lookups.length,input=args(id)
  const checkDashboard=()=>nativeOutcome(id),checkManager=()=>managerOutcome(input)
  const outcomes=source==='both'?await Promise.all([checkDashboard(),checkManager()]):
   [await (source==='api'?checkManager():checkDashboard())]
  const [outcome]=outcomes
  assert.equal(outcome.state,state)
  if(source==='both')assert.deepEqual(outcomes[1],outcome)
  assert.equal(typeof outcome.detail,'string')
  assert.doesNotMatch(JSON.stringify(outcome),/@|"(?:headers|replyTo|inReplyTo|references)"/i)
  if(state==='failed')assert.match(outcome.detail,/before[ _-]provider[ _-]dispatch/i)
  const lookups=edge.lookups.slice(lookupCount)
  assert.ok(lookups.length>0,'reconciliation reads the existing receipt')
  assert.ok(lookups.every(observed=>observed===key),'each lookup names the original command')
  assert.deepEqual(await stored(id),{state,provider_id:providerId})
  await expectOutcome(id,state)

  const afterLookup=edge.lookups.length
  for(const repeated of await Promise.all([checkDashboard(),checkManager(),managerOutcome(args(id))])){
   assert.deepEqual(repeated,outcome)
  }
  const events=await audit(id)
  assert.equal(events.length,1,'one audit event records the state transition')
  if(source!=='both')assert.equal(events[0].source,source,'the requested door records the transition')
  transitions+=events.length
  assert.equal(edge.lookups.length,afterLookup,'a settled reply keeps its outcome without another lookup')
 }
 await app.scheduled();await app.drainJobs()
 const after=await snapshot()
 assert.deepEqual(after,before,'reconciliation adds no POST, delivery, or transcript entry')

 const fresh=await answer('We can help with your next order.')
 assert.ok(!fresh.isError&&fresh.resultType!=='input_required')
 const {message}=fresh.structuredContent
 assert.equal(message.email_status.state,'sent')
 assert.equal(posts(),before.posts+1,'a new reply still sends once')
 assert.deepEqual(await stored(message.id),{state:'sent',provider_id:edge.receipts.at(-1).messageId})
 await expectOutcome(message.id,'sent')
 // Acceptance can survive a process stopping before it updates the delivery projection.
 const freshId=deliveryId(message.id),acceptedId=edge.receipts.at(-1).messageId
 await app.sql("UPDATE email_deliveries SET state='uncertain',provider_id=NULL WHERE id=?",freshId)
 const networkReads=edge.lookups.length
 assert.equal((await managerOutcome(args(message.id))).state,'sent')
 assert.deepEqual(await stored(message.id),{state:'sent',provider_id:acceptedId})
 assert.equal(edge.lookups.length,networkReads,'a durable local acceptance needs no relay request')
 assert.equal(posts(),before.posts+1,'repairing the interrupted projection does not send again')
 console.log('Business mailbox recovery '+JSON.stringify({lookupRequests:edge.lookups.length-lookupsBefore,transitions,localReceiptRepairs:1,extraPosts:after.posts-before.posts,extraEntries:after.entries.length-before.entries.length,freshPosts:posts()-after.posts}))
}

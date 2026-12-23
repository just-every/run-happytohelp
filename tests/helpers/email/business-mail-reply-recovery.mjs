import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {inboundPath,ingressOptions,mime} from './rer-edge.mjs'

export async function businessMailReplyRecovery({app,edge,native,project,rpc}){
 const recipient='synthetic-recovery-customer@example.test',inboundId='synthetic-recovery-inbound'
 const raw=mime({id:inboundId,from:recipient})
 const ingress=await app.ok(inboundPath,ingressOptions({...edge.assigned.settings,...edge.assigned.secret},raw,{
  workspaceId:project,envelopeFrom:recipient,deliveryId:'synthetic-recovery-delivery',
 }))
 const id=ingress.conversationId,path='/api/conversations/'+id
 const bucket=async()=>(await native(`/api/dashboard/projects/${project}/conversations/${id}/buckets/${id}`)).data.messages
 const managerRead=async()=>{
  const result=await rpc('happytohelp.conversations.read',{id})
  assert.ok(!result.isError&&result.structuredContent,JSON.stringify(result))
  return result.structuredContent.messages
 }
 const settle=async()=>{await app.drainJobs();await app.scheduled();await app.drainJobs()}
 await settle()
 const existingCommands=await app.first('SELECT count(*) n FROM rer_mail_commands WHERE conversation_id=?',id)
 // Ingress can send a customer acknowledgement first. Thread the desk response
 // beneath the latest email this recipient actually received.
 const acknowledgement=edge.receipts.findLast(receipt=>JSON.parse(receipt.digest).to.includes(recipient))
 const priorId=acknowledgement?.messageId??`<${inboundId}@example.test>`
 const bytes=Buffer.from('Synthetic return label for attachment and threading verification.')
 const upload=await native(path+'/media',{raw:true,body:bytes,headers:{'Content-Type':'text/plain','X-Filename':'return-label.txt'}})
 const cc=['copy-one@example.test','copy-two@example.test'],bcc=['private-copy@example.test']
 const checks=[]
 for(const [mode,state,providerCalls,retryPosts] of [
  ['transient','sent',1,1],['lost','sent',1,1],['lost-unknown','uncertain',1,1],
  ['permanent','uncertain',0,0],['legacy','uncertain',0,0],['insert','uncertain',0,0],['lost-policy','uncertain',0,0],['policy','failed',0,0],['allowance','failed',0,0],
  ['after','uncertain',0,0],['denied','uncertain',0,0],['timeout','uncertain',0,0],['gateway-timeout','uncertain',0,0],
  ['conflict','failed',0,1],['unknown','uncertain',1,0],['consumed','failed',0,0],['accepted','sent',1,0],
 ]){
  const attempts=edge.recovery.expect(mode,recipient),content='Synthetic reply for the '+mode+' outcome.'
  const head=await native(path),key=randomUUID(),before=(await bucket()).length
  const desk=mode==='transient'
  const command=desk
   ?{localId:key,content,expectedRevision:head.revision,expectedLastMessageId:head.last_message_id,cc,bcc,mediaIds:[upload.id]}
   :{id,content,revision:head.revision,last_message_id:head.last_message_id,money:'none',idempotency_key:key}
  const submit=async()=>{
   if(desk)return (await native(path+'/messages',{body:command})).message
   const result=await rpc('happytohelp.conversations.reply',command)
   assert.ok(!result.isError&&result.structuredContent?.message,mode+' reply commits: '+JSON.stringify(result))
   return result.structuredContent.message
  }
  const sent=await submit()
  if(!desk)assert.equal(sent.email_status?.state,state,mode+' in the manager reply result')
  await settle()
  assert.equal((await bucket()).length,before+1,mode+' adds one ticket message')
  const readStatus=(messages,messageId)=>messages.find(message=>message.id===messageId)?.email_status?.state
  assert.equal(readStatus(await bucket(),sent.id),state,mode+' in the desk transcript')
  assert.equal(readStatus(await managerRead(),sent.id),state,mode+' in the manager transcript')
  assert.equal((await submit()).id,sent.id,mode+' duplicate command names the original message')
  await settle()
  assert.equal((await bucket()).length,before+1,mode+' duplicate command adds no message')
  const originals=attempts.requests.filter(row=>row.method==='POST'&&!row.path.endsWith('/retry'))
  const retries=attempts.requests.filter(row=>row.method==='POST'&&row.path.endsWith('/retry'))
  assert.equal(originals.length,1,mode+' original POST count')
  assert.equal(retries.length,retryPosts,mode+' retry POST count')
  assert.equal(attempts.providerCalls,providerCalls,mode+' provider calls')
  assert.equal(edge.sends.filter(payload=>payload.to.includes(recipient)&&payload.text.includes(content)).length,1,mode+' never creates another original under a fresh key')
  const original=JSON.parse(originals[0].body)
  if(retryPosts){
   assert.equal(retries[0].body,originals[0].body,mode+' exact serialized mail on retry')
   assert.deepEqual(attempts.requests.map(({method,path})=>[method,path]),[
    ['POST','/api/managed-mail/happytohelp/v1/send'],['GET',attempts.path],['POST',attempts.path+'/retry'],
    ...(mode.startsWith('lost')?[['GET',attempts.path]]:[]),
   ],mode+' scoped recovery request sequence')
  }
  if(desk){
   assert.deepEqual(original.to,[recipient]);assert.deepEqual(original.cc,cc);assert.deepEqual(original.bcc,bcc)
   assert.equal(original.inReplyTo,priorId);assert.equal(original.references,priorId)
   assert.ok(original.replyTo);assert.ok(original.subject);assert.ok(original.text.includes(content))
   assert.deepEqual(original.attachments,[{filename:'return-label.txt',content:bytes.toString('base64'),type:'text/plain',disposition:'attachment'}])
  }
  const deliveryId=`message:${sent.id}:notification`
  const commandRow=await app.first('SELECT command_id,message_key FROM rer_mail_commands WHERE message_key=?',original.messageKey)
  assert.deepEqual(commandRow,{command_id:deliveryId,message_key:original.messageKey},mode+' retains the same delivery identity')
  const accepted=await app.first("SELECT count(*) n FROM audit_events WHERE project_id=? AND target_id=? AND action='managed_mail.send_accepted'",project,deliveryId)
  assert.equal(accepted.n,state==='sent'?1:0,mode+' acceptance audit count')
  if(state==='sent'){
   assert.equal((await app.first('SELECT provider_id FROM email_deliveries WHERE id=?',deliveryId)).provider_id,attempts.messageId)
   assert.ok(await app.first('SELECT 1 FROM email_threading_keys WHERE conversation_id=? AND key_value=?',id,attempts.messageId))
  }
  checks.push({sent,state,attempts,count:attempts.requests.length})
 }
 await settle()
 const dashboard=await bucket(),manager=await managerRead()
 for(const {sent,state,attempts,count} of checks){
  for(const messages of [dashboard,manager])assert.equal(messages.find(row=>row.id===sent.id)?.email_status?.state,state)
  assert.equal(attempts.requests.length,count,'later messages, reads and scheduling cannot reissue a settled request')
 }
 assert.equal((await app.first('SELECT count(*) n FROM rer_mail_commands WHERE conversation_id=?',id)).n,existingCommands.n+checks.length,'one retained mail command per reply')
}

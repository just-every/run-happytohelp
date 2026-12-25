import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {externalAudienceChecks} from './external-audience.mjs'
import {followUpChecks} from './follow-up.mjs'

const reply='happytohelp.conversations.reply',publish='happytohelp.articles.publish'
const inbound='safety-inbound@example.test',sender='safety-support@example.test'
const quoted=value=>"'"+value.replaceAll("'","''")+"'"

export async function externalSafetyJourney({app,native,owner,context,rpc,call,adopt}){
 const project=owner.projectId,management=`/api/management/projects/${project}`
 const mail=()=>app.requests.filter(request=>request.url==='https://api.resend.com/emails').map(request=>JSON.parse(request.body))
 const failures=[]
 const check=async(name,run)=>{
  try{await run();console.log(`Agent door safety passed: ${name}`)}
  catch(error){failures.push(`${name}: ${error.message.split('\n')[0]}`)}
 }
 const argsFor=async(id,content='We’ll send another update tomorrow.')=>{
  const ticket=await native(`/api/conversations/${id}`)
  return {id,content,revision:ticket.revision,last_message_id:ticket.last_message_id,money:'none',idempotency_key:randomUUID()}
 }
 const emailTicket=async(label,subject='Shipping update')=>{
  const from=`safety-${label}@example.test`
  const received=await app.ok('/api/integrations/email/inbound',{headers:{Authorization:'Bearer safety-test-inbound'},
   body:{from,to:inbound,subject,messageId:`<safety-${label}@example.test>`,text:'Could you check the shipping date?'}})
  return {id:received.conversationId,from}
 }
 const widgetTicket=async()=>{
  const contact=(await native(management+'/contacts',{body:{name:'Synthetic widget customer'}})).data
  return (await native('/api/conversations',{body:{projectId:project,contactId:contact.id}})).id
 }
 const settings=await app.first('SELECT * FROM email_settings WHERE project_id=?',project)
 await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend',EMAIL_FROM:sender,INBOUND_EMAIL_TOKEN:'safety-test-inbound'})
 await native(management+'/email-settings',{method:'PUT',body:{from_name:'Support',from_address:sender,inbound_address:inbound,is_enabled:true}})
 try{
  await adopt({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'autonomous'},{id:'hold-sensitive',class:'sensitive',do:'approval',approver:['sponsor'],wait:'PT1H'}]})
  for(const fixture of [
   {name:'protected subject',subject:'Synthetic case 321-54-6789'},
   {name:'protected text at the start of the body',body:'321-54-6789 is the synthetic reference.'},
   {name:'protected text at the start of a new line',body:'Synthetic reference follows.\n321-54-6789'},
   {name:'protected attachment filename',filename:'synthetic-321-54-6789.txt',bytes:'Ordinary shipping notes'},
   {name:'protected opaque attachment bytes',filename:'order.txt',bytes:'Synthetic case 321-54-6789'},
  ])await check(fixture.name,async()=>{
   const {id}=await emailTicket(fixture.name.replaceAll(' ','-'),fixture.subject),args=await argsFor(id,fixture.body)
   if(fixture.filename){
    const {id:mediaId}=await app.ok(`/api/conversations/${id}/media`,{token:owner.token,method:'POST',raw:true,
     headers:{'Content-Type':'text/plain','X-Filename':fixture.filename},body:fixture.bytes})
    args.media_ids=[mediaId]
   }
   const before=mail().length,result=await call(reply,args)
   assert.equal(result.outcome,'pending','sensitive policy holds the reply')
   assert.equal(mail().length,before,'a held reply sends nothing')
  })

  await adopt()
  await check('first reply on an untitled ticket returns its committed receipt',async()=>{
   const id=await widgetTicket(),args=await argsFor(id),result=await call(reply,args)
   const {messages}=await native(`/api/conversations/${id}/messages`)
   assert.equal(messages.length,1)
   assert.equal(result.outcome,'done','the committed reply is reported as done')
   assert.equal(result.result.message.id,messages[0].id)
   assert.equal((await call(reply,args)).result.message.id,messages[0].id)
  })

  await check('a shared Slack thread cannot authorize a known one-person send',async()=>{
   const id=await widgetTicket()
   await app.db.prepare("UPDATE conversations SET channel='slack',subject='Shared delivery thread' WHERE id=?").bind(id).run()
   const result=await call(reply,await argsFor(id))
   assert.equal(result.code,'reply_channel_unsupported')
   assert.equal((await native(`/api/conversations/${id}/messages`)).messages.length,0)
  })

  const retained=await emailTicket('erasure'),contact=(await native(`/api/conversations/${retained.id}`)).contact_id
  const participant=(await native(management+'/contacts',{body:{name:'Synthetic shipping contact',email:'safety-participant@example.test'}})).data
  await app.db.prepare("INSERT INTO conversation_participants(id,conversation_id,contact_id,created_at,joined_via) VALUES(?,?,?,?,'operator')").bind(randomUUID(),retained.id,participant.id,Date.now()).run()
  const sent=await call(reply,await argsFor(retained.id))
  assert.equal(sent.outcome,'done')
  const {message:{id:messageId},operation}=sent.result
  await check('customer mail says an AI wrote it, under the name of the company and not of the sign-in',async()=>{
   const delivery=mail().findLast(delivery=>delivery.to.includes(retained.from))
   assert.match(delivery.text,/AI assistant/i)
   assert.doesNotMatch(delivery.text,/Agent door conformance/)
  })
  await check('erasing a removed recipient removes the reply fingerprints',async()=>{
   assert.ok(mail().some(delivery=>delivery.to.includes('safety-participant@example.test')),'fixture recipient received the original reply')
   await app.db.prepare('DELETE FROM conversation_participants WHERE conversation_id=? AND contact_id=?').bind(retained.id,participant.id).run()
   await native(management+`/contacts/${participant.id}/erase`,{body:{}})
   const receipt=await app.first('SELECT result_json FROM h2h_agent_operations WHERE id=?',operation)
   assert.deepEqual(JSON.parse(receipt.result_json),{message_id:messageId,notification_recipient_ids:[contact,null]})
  })
  await check('erasure clears retained mail subjects',async()=>{
   const key=`message:${messageId}:notification`
   const rows=()=>app.sql('SELECT recipient,subject FROM email_deliveries WHERE project_id=? AND id>=? AND id<?',project,key,key+';')
   assert.ok((await rows()).some(row=>row.subject.includes('Shipping update')))
   await native(management+`/contacts/${contact}/erase`,{body:{}})
   assert.ok((await rows()).every(row=>row.recipient===''&&row.subject===''))
  })

  await externalAudienceChecks({app,native,owner,rpc,call,adopt,check,argsFor,widgetTicket,emailTicket,mail})
  await followUpChecks({app,native,owner,context,rpc,call,adopt,check,argsFor,widgetTicket,emailTicket,mail})

  for(const tool of [reply,publish])await check(`a newer signed policy stops ${tool} before it commits`,async()=>{
   await adopt()
   let args
   if(tool===reply){const {id}=await emailTicket('policy-race');args=await argsFor(id)}
   else{
    const article=await native(`/api/knowledge/${project}/articles`,{body:{title:'Shipping dates',content:'Look in Orders for an estimate.',status:'draft'}})
    const current=(await call('happytohelp.articles.read',{id:article.id})).result.article
    args={id:article.id,source_revision:current.source_revision,idempotency_key:randomUUID()}
   }
   const policy=()=>app.first('SELECT envelope FROM agent_door_state WHERE id=1')
   const prior=(await policy()).envelope
   await adopt({...autonomousPolicy(),rules:[{id:'hold-all',class:'*',do:'approval',approver:['sponsor'],wait:'PT1H'}]})
   const changed=(await policy()).envelope
   await app.db.prepare('UPDATE agent_door_state SET envelope=? WHERE id=1').bind(prior).run()
   const before=mail().length
   const response=await rpc('tools/call',{name:tool,arguments:args},undefined,{
    'x-test-statement':'SELECT envelope,local_document,local_revision FROM agent_door_state',
    'x-test-before-statement':`UPDATE agent_door_state SET envelope=${quoted(changed)} WHERE id=1`,
   })
   assert.equal((await policy()).envelope,changed,'the signed policy changed at native execution')
   assert.equal(response.data.result._meta?.['com.runeditrun/error']?.code,'policy_changed')
   assert.equal(mail().length,before)
   if(tool===reply)assert.equal((await native(`/api/conversations/${args.id}/messages`)).messages.length,1)
   else assert.equal((await app.first('SELECT status FROM knowledge_articles WHERE id=?',args.id)).status,'draft')
  })
 }finally{
  await adopt()
  if(settings)await app.db.prepare('INSERT OR REPLACE INTO email_settings VALUES(?,?,?,?,?,?)').bind(...Object.values(settings)).run()
  else await app.db.prepare('DELETE FROM email_settings WHERE project_id=?').bind(project).run()
  await app.configure({EMAIL_PROVIDER:undefined,EMAIL_API_KEY:undefined,EMAIL_FROM:undefined,INBOUND_EMAIL_TOKEN:undefined})
 }
 assert.deepEqual(failures,[],'all external-action safety checks')
}

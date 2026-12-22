import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {heldReplyErasure} from './held-reply-erasure.mjs'

const reply='happytohelp.conversations.reply'
const quote=value=>"'"+value.replaceAll("'","''")+"'"

export async function externalAudienceChecks({app,native,owner,rpc,call,adopt,check,argsFor,widgetTicket,emailTicket,mail}){
 const project=owner.projectId,management=`/api/management/projects/${project}`
 const contact=async(id)=>(await native(`/api/conversations/${id}`)).contact_id

 await check('widget and company portal readers are counted and named before approval',async()=>{
  const id=await widgetTicket(),address='safety-company-reader@example.test'
  const peer=(await native(management+'/contacts',{body:{name:'Company portal reader',email:address}})).data
  const company=(await native(management+'/companies',{body:{name:'Synthetic shipment account',portalCompanyView:true}})).company
  const members=management+`/companies/${company.id}/members/`
  for(const member of [await contact(id),peer.id])await native(members+member,{method:'PUT',body:{}})
  await app.db.prepare('INSERT INTO portal_identities(project_id,email,contact_id,verified_at) VALUES(?,?,?,?)').bind(project,address,peer.id,Date.now()).run()
  await adopt({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'autonomous'},{id:'external-review',class:'external',do:'approval',approver:['sponsor'],wait:'PT1H'}]})
  const result=(await rpc('tools/call',{name:reply,arguments:await argsFor(id)})).data.result
  assert.equal(result.resultType,'input_required')
  assert.equal(result._meta['com.runeditrun/decision'].classes.find(entry=>entry.class==='external').facts.measure,2)
  const headers={Origin:app.origin,Cookie:'h2h_session='+owner.token}
  const approvalPath='/agents/api/approvals/'+result._meta['com.runeditrun/approval'].id
  const {approval}=await app.ok(approvalPath,{headers})
  assert.ok(approval.summary.items.some(item=>item.includes('Widget chat')&&item.includes('Synthetic widget customer')))
  assert.ok(approval.summary.items.some(item=>item.includes('Customer portal')&&item.includes(address)))
  await native(members+peer.id,{method:'DELETE'})
  const response=await app.ok(approvalPath+'/approve',{headers,body:{revision:approval.revision,summary_sha256:approval.summary_sha256,yes:approval.yes}})
  assert.equal(response.approval.code,'approval_evidence_changed')
  assert.equal((await native(`/api/conversations/${id}/messages`)).messages.length,0)
 })

 await check('a widget requester on an email ticket appears in approval without receiving mail',async()=>{
  const {id}=await emailTicket('widget-email-reader'),requester=await contact(id),token=randomUUID()
  await app.db.batch([
   app.db.prepare(`UPDATE contacts SET name='Synthetic signed-in customer',metadata_json=json_set(metadata_json,'$.portal_notification_emails',0) WHERE id=?`).bind(requester),
   app.db.prepare("INSERT INTO sessions(token_hash,actor_id,project_id,role,contact_id,expires_at) VALUES(?,?,?,'contact',?,?)")
    .bind(createHash('sha256').update(token).digest('hex'),requester,project,requester,Date.now()+60000),
  ])
  const path=`/api/conversations/${id}/messages`,before=mail().length
  assert.equal((await app.ok(path,{token})).messages.length,1)
  const result=(await rpc('tools/call',{name:reply,arguments:await argsFor(id)})).data.result
  assert.equal(result.resultType,'input_required')
  assert.equal(result._meta['com.runeditrun/decision'].classes.find(entry=>entry.class==='external').facts.measure,1)
  const approvalPath='/agents/api/approvals/'+result._meta['com.runeditrun/approval'].id
  const headers={Origin:app.origin,Cookie:'h2h_session='+owner.token}
  const {approval}=await app.ok(approvalPath,{headers})
  assert.ok(approval.summary.items.some(item=>item.includes('Widget chat')&&item.includes('Synthetic signed-in customer')))
  assert.equal((approval.summary.recipients??[]).length,0)
  const response=await app.ok(approvalPath+'/approve',{headers,body:{revision:approval.revision,summary_sha256:approval.summary_sha256,yes:approval.yes}})
  assert.equal(response.approval.state,'executed')
  assert.equal((await app.ok(path,{token})).messages.length,2)
  assert.equal(mail().length,before)
 })

 await heldReplyErasure({app,native,owner,rpc,call,adopt,check,argsFor,emailTicket,mail})

 await adopt()
 await check('erasure follows a mailbox alias to its original admitted recipient',async()=>{
  const {id}=await emailTicket('canonical-erasure'),address='safety-canonical-mailbox@example.test'
  const requester=await contact(id)
  const alias=(await native(management+'/contacts',{body:{name:'Former recipient',email:address}})).data
  await app.db.prepare("INSERT INTO conversation_participants(id,conversation_id,contact_id,created_at,joined_via) VALUES(?,?,?,?,'operator')").bind(randomUUID(),id,alias.id,Date.now()).run()
  const sent=await call(reply,await argsFor(id))
  assert.equal(sent.outcome,'done')
  assert.ok(mail().some(delivery=>delivery.to.includes(address)))
  // This is the native reconciliation state after the portal merges the mailbox.
  await app.db.prepare('UPDATE contacts SET email=NULL WHERE project_id=? AND id=?').bind(project,alias.id).run()
  const canonical=(await native(management+'/contacts',{body:{name:'Canonical recipient',email:address}})).data
  assert.notEqual(canonical.id,alias.id)
  await app.db.batch([
   app.db.prepare('INSERT INTO mailbox_contact_aliases(project_id,contact_id,canonical_id) VALUES(?,?,?)').bind(project,alias.id,canonical.id),
   app.db.prepare('DELETE FROM conversation_participants WHERE conversation_id=? AND contact_id=?').bind(id,alias.id),
  ])
  await native(management+`/contacts/${canonical.id}/erase`,{body:{}})
  const receipt=await app.first('SELECT result_json FROM h2h_agent_operations WHERE id=?',sent.result.operation)
  assert.deepEqual(JSON.parse(receipt.result_json),{message_id:sent.result.message.id,notification_recipient_ids:[requester,null]})
 })

 await check('canonical erasure clears primary and additional deliveries to a historical address',async()=>{
  const address='safety-before-mailbox-change@example.test'
  const alias=(await native(management+'/contacts',{body:{name:'Former mailbox identity',email:address}})).data
  const ids=[]
  for(const first of [false,true]){
   const {id,from}=await emailTicket('former-recipient-'+first)
   if(first)await app.db.prepare("UPDATE contacts SET metadata_json=json_set(metadata_json,'$.portal_notification_emails',0) WHERE id=?").bind(await contact(id)).run()
   await app.db.prepare("INSERT INTO conversation_participants(id,conversation_id,contact_id,created_at,joined_via) VALUES(?,?,?,?,'operator')").bind(randomUUID(),id,alias.id,Date.now()).run()
   const sent=await call(reply,await argsFor(id))
   assert.equal(sent.outcome,'done')
   const key=`message:${sent.result.message.id}:notification`
   const deliveryId=first?key:`${key}:contact:${alias.id}`
   const delivery=await app.first('SELECT recipient,subject FROM email_deliveries WHERE id=?',deliveryId)
   assert.equal(delivery.recipient,address)
   assert.ok(delivery.subject.includes('Shipping update'))
   ids.push({key,deliveryId,from,first})
  }
  const canonical=(await native(management+'/contacts',{body:{name:'Current mailbox identity',email:'safety-after-mailbox-change@example.test'}})).data
  await app.db.batch([
   app.db.prepare("UPDATE contacts SET email=NULL,metadata_json=json_set(metadata_json,'$.is_deleted',1,'$.is_blocked',1) WHERE id=?").bind(alias.id),
   app.db.prepare('INSERT INTO mailbox_contact_aliases(project_id,contact_id,canonical_id) VALUES(?,?,?)').bind(project,alias.id,canonical.id),
   app.db.prepare('DELETE FROM conversation_participants WHERE contact_id=?').bind(alias.id),
  ])
  await native(management+`/contacts/${canonical.id}/erase`,{body:{}})
  for(const {key,deliveryId,from,first} of ids){
   assert.deepEqual(await app.first('SELECT recipient,subject FROM email_deliveries WHERE id=?',deliveryId),{recipient:'',subject:''})
   if(!first)assert.equal((await app.first('SELECT recipient FROM email_deliveries WHERE id=?',key)).recipient,from)
  }
 })

 await check('an erased reply cannot claim a delivery prepared before erasure',async()=>{
  const {id}=await emailTicket('erasure-claim','Private repair reference'),before=mail().length
  // Commit the same receipt invalidation as erasure, immediately before the real delivery INSERT.
  const response=await rpc('tools/call',{name:reply,arguments:await argsFor(id)},undefined,{
   'x-test-statement':'INSERT INTO email_deliveries SELECT',
   'x-test-before-statement':`UPDATE h2h_agent_operations SET result_json=json_remove(result_json,'$.notification_recipient_digest','$.notification_recipient_ids','$.notification_subject_digest') WHERE target_id=${quote(id)} AND tool=${quote(reply)}`,
  })
  const {message,operation}=response.data.result.structuredContent
  const receipt=await app.first('SELECT result_json FROM h2h_agent_operations WHERE id=?',operation)
  assert.deepEqual(JSON.parse(receipt.result_json),{message_id:message.id},'the erasure fence ran before the delivery claim')
  assert.equal(await app.first('SELECT 1 FROM email_deliveries WHERE id=?',`message:${message.id}:notification`),null)
  assert.equal(mail().length,before)
 })
}

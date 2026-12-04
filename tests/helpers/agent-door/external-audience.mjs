import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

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
  const response=await app.ok(approvalPath+'/approve',{headers,body:{revision:approval.revision,summary_sha256:approval.summary_sha256}})
  assert.equal(response.approval.code,'approval_evidence_changed')
  assert.equal((await native(`/api/conversations/${id}/messages`)).messages.length,0)
 })

 await adopt()
 await check('erasure follows a mailbox alias to its original admitted recipient',async()=>{
  const {id}=await emailTicket('canonical-erasure'),address='safety-canonical-mailbox@example.test'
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
  assert.deepEqual(JSON.parse(receipt.result_json),{message_id:sent.result.message.id})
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

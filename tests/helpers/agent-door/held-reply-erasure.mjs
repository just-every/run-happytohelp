import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {applyMigrations} from '../../journeys/kit/app.mjs'

const reply='happytohelp.conversations.reply'

export async function heldReplyErasure({app,native,owner,rpc,call,adopt,check,argsFor,emailTicket,mail}){
 const project=owner.projectId,management=`/api/management/projects/${project}`
 const headers={Origin:app.origin,Cookie:'h2h_session='+owner.token}
 const hold=async(id,content)=>{
  const args=await argsFor(id,content)
  const result=(await rpc('tools/call',{name:reply,arguments:args})).data.result
  assert.equal(result.resultType,'input_required')
  const approvalId=result._meta['com.runeditrun/approval'].id
  return {approvalId,args,path:'/agents/api/approvals/'+approvalId}
 }
 const participant=(ticket,id)=>app.db.prepare("INSERT INTO conversation_participants(id,conversation_id,contact_id,created_at,joined_via) VALUES(?,?,?,?,'operator')")
  .bind(randomUUID(),ticket,id,Date.now()).run()

 await check('erasure retires existing and newly bound held replies without sending',async()=>{
  const oldAddress='safety-held-former-address@example.test',before=mail().length
  const alias=(await native(management+'/contacts',{body:{name:'Former shipping contact',email:oldAddress}})).data
  const unrelated=await emailTicket('held-unrelated'),unrelatedHold=await hold(unrelated.id)
  const unchanged=await emailTicket('held-unchanged'),controlAddress='safety-unchanged-cc@example.test'
  const controlCc=(await native(management+'/contacts',{body:{name:'Copy recipient',email:controlAddress}})).data
  await participant(unchanged.id,controlCc.id)
  const unchangedHold=await hold(unchanged.id,`Email recipient: Copy recipient (${controlCc.id})`)
  const held=[]
  for(const legacy of [true,false]){
   const ticket=await emailTicket('held-erasure-'+legacy)
   await app.db.prepare("INSERT INTO conversation_participants(id,conversation_id,contact_id,created_at,joined_via) VALUES(?,?,?,?,'operator')").bind(randomUUID(),ticket.id,alias.id,Date.now()).run()
   const approval=await hold(ticket.id)
   assert.ok((await app.ok(approval.path,{headers})).approval.summary.recipients.includes(oldAddress))
   if(legacy){
    // Model approvals saved by a Worker without explicit mail recipient IDs.
    await app.db.prepare(`UPDATE agent_door_approvals SET saved=json_set(saved,'$.summary.items',
     (SELECT json_group_array(value) FROM json_each(saved,'$.summary.items') WHERE instr(value,?)=0)) WHERE id=?`).bind(alias.id,approval.approvalId).run()
   }
   held.push({ticket,...approval})
  }
  const unrelatedRequester=(await native(`/api/conversations/${unrelated.id}`)).contact_id
  await app.db.prepare('UPDATE contacts SET email=? WHERE id=?').bind('safety-unrelated-new-address@example.test',unrelatedRequester).run()
  const canonical=(await native(management+'/contacts',{body:{name:'Current shipping contact',email:'safety-held-current-address@example.test'}})).data
  await app.db.batch([
   app.db.prepare("UPDATE contacts SET email=NULL,metadata_json=json_set(metadata_json,'$.is_deleted',1,'$.is_blocked',1) WHERE id=?").bind(alias.id),
   app.db.prepare('INSERT INTO mailbox_contact_aliases(project_id,contact_id,canonical_id) VALUES(?,?,?)').bind(project,alias.id,canonical.id),
   app.db.prepare('UPDATE conversation_participants SET contact_id=? WHERE contact_id=?').bind(canonical.id,alias.id),
  ])
  // A different participant can now receive the former address. The new
  // approval still belongs to its original recipient, even with that reuse.
  const reassigned=(await native(management+'/contacts',{body:{name:'New mailbox user',email:oldAddress}})).data
  for(const {ticket} of held)await participant(ticket.id,reassigned.id)
  await native(management+`/contacts/${canonical.id}/erase`,{body:{}})
  assert.ok((await app.ok(held[0].path,{headers})).approval.summary.recipients.includes(oldAddress))
  // Apply the first shipping migration to a persisted old approval after erasure.
  // It never guesses who held an address that has since been assigned again.
  const upgrade=name=>name==='357_agent_reply_approval_upgrade.sql'
  await applyMigrations(app.db,upgrade)
  await applyMigrations(app.db,upgrade)
  const after=await app.ok(unrelatedHold.path,{headers})
  assert.equal(after.approval.state,'pending','an unrelated stale approval remains available')
  assert.deepEqual(after.approval.summary.recipients,[unrelated.from])
  for(const [index,{ticket,args,path,approvalId}] of held.entries()){
   const current=await app.ok(path,{headers})
   assert.equal(current.approval.code,'subject_erased',`held approval ${index+1} is retired`)
   assert.ok(!JSON.stringify(current).includes(oldAddress))
   assert.ok(!(await app.ok('/agents/approvals/'+approvalId,{headers})).includes(oldAddress))
   assert.equal((await native(`/api/conversations/${ticket.id}/messages`)).messages.length,1,'erasure leaves just the inbound message')
   const replay=await call(reply,args)
   assert.equal(replay.outcome,'refused',`held approval ${index+1} cannot be replayed`)
   if(index!==0)assert.equal(replay.code,'subject_erased')
  }
  assert.equal(mail().length,before,'closing erased approvals never sends mail')
  const {approval:control}=await app.ok(unchangedHold.path,{headers})
  assert.equal(control.state,'pending','the unchanged, recipient-bound control survives upgrade')
  const approved=await app.ok(unchangedHold.path+'/approve',{headers,body:{revision:control.revision,summary_sha256:control.summary_sha256,yes:control.yes}})
  assert.equal(approved.approval.state,'executed','the unchanged control still approves under the original policy')
  assert.deepEqual(mail().slice(before).flatMap(delivery=>delivery.to).sort(),[unchanged.from,controlAddress].sort())
 })

 await check('delivery erasure preserves an approval bound to the current holder of the address',async()=>{
  await adopt()
  const oldAddress='safety-reassigned-delivery@example.test',original=(await native(management+'/contacts',{body:{name:'Original contact',email:oldAddress}})).data
  const oldTicket=await emailTicket('original-mailbox-owner')
  await participant(oldTicket.id,original.id)
  const sent=await call(reply,await argsFor(oldTicket.id))
  assert.equal(sent.outcome,'done')
  const originalDelivery=`message:${sent.result.message.id}:notification:contact:${original.id}`
  assert.equal((await app.first('SELECT recipient FROM email_deliveries WHERE id=?',originalDelivery)).recipient,oldAddress)
  const canonical=(await native(management+'/contacts',{body:{name:'Original contact',email:'safety-original-new-mailbox@example.test'}})).data
  await app.db.batch([
   app.db.prepare("UPDATE contacts SET email=NULL,metadata_json=json_set(metadata_json,'$.is_deleted',1,'$.is_blocked',1) WHERE id=?").bind(original.id),
   app.db.prepare('INSERT INTO mailbox_contact_aliases(project_id,contact_id,canonical_id) VALUES(?,?,?)').bind(project,original.id,canonical.id),
   app.db.prepare('UPDATE conversation_participants SET contact_id=? WHERE contact_id=?').bind(canonical.id,original.id),
  ])
  await adopt({...autonomousPolicy(),rules:[{id:'all',class:'*',do:'autonomous'},{id:'external-review',class:'external',do:'approval',approver:['sponsor'],wait:'PT1H'}]})
  const newTicket=await emailTicket('replacement-mailbox-owner'),before=mail().length
  const current=(await native(management+'/contacts',{body:{name:'Replacement contact',email:oldAddress}})).data
  await participant(newTicket.id,current.id)
  const approval=await hold(newTicket.id)
  await native(management+`/contacts/${canonical.id}/erase`,{body:{}})
  assert.deepEqual(await app.first('SELECT recipient,subject FROM email_deliveries WHERE id=?',originalDelivery),{recipient:'',subject:''})
  const {approval:preserved}=await app.ok(approval.path,{headers})
  assert.equal(preserved.state,'pending')
  assert.ok(preserved.summary.recipients.includes(oldAddress))
  assert.equal(mail().length,before)
 })

 await check('erasure prevents saving an approval prepared just before the fence',async()=>{
  const ticket=await emailTicket('held-erasure-fence'),before=mail().length
  const participant=(await native(management+'/contacts',{body:{name:'Shipping verifier',email:'safety-held-fence@example.test'}})).data
  await app.db.prepare("INSERT INTO conversation_participants(id,conversation_id,contact_id,created_at,joined_via) VALUES(?,?,?,?,'operator')").bind(randomUUID(),ticket.id,participant.id,Date.now()).run()
  const escaped="'"+participant.id.replaceAll("'","''")+"'"
  const response=await rpc('tools/call',{name:reply,arguments:await argsFor(ticket.id)},undefined,{
   'x-test-statement':'INSERT INTO agent_door_approvals',
   'x-test-before-statement':`UPDATE contacts SET metadata_json=json_set(metadata_json,'$.is_erasing',1) WHERE id=${escaped}`,
  })
  assert.ok(response.status>=400||response.data.error||response.data.result?.isError)
  assert.equal((await app.first("SELECT json_extract(metadata_json,'$.is_erasing') AS fenced FROM contacts WHERE id=?",participant.id)).fenced,1)
  assert.equal(await app.first("SELECT 1 FROM agent_door_approvals WHERE json_extract(saved,'$.args.id')=?",ticket.id),null)
  assert.equal((await native(`/api/conversations/${ticket.id}/messages`)).messages.length,1)
  assert.equal(mail().length,before)
 })
}

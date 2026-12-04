import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

const reply='happytohelp.conversations.reply'

export async function heldReplyErasure({app,native,owner,rpc,call,check,argsFor,emailTicket,mail}){
 const project=owner.projectId,management=`/api/management/projects/${project}`
 const headers={Origin:app.origin,Cookie:'h2h_session='+owner.token}
 const hold=async(id)=>{
  const args=await argsFor(id)
  const result=(await rpc('tools/call',{name:reply,arguments:args})).data.result
  assert.equal(result.resultType,'input_required')
  const approvalId=result._meta['com.runeditrun/approval'].id
  return {approvalId,args,path:'/agents/api/approvals/'+approvalId}
 }

 await check('erasure retires existing and newly bound held replies without sending',async()=>{
  const oldAddress='safety-held-former-address@example.test',before=mail().length
  const alias=(await native(management+'/contacts',{body:{name:'Former shipping contact',email:oldAddress}})).data
  const unrelated=await emailTicket('held-unrelated'),unrelatedHold=await hold(unrelated.id)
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
  const canonical=(await native(management+'/contacts',{body:{name:'Current shipping contact',email:'safety-held-current-address@example.test'}})).data
  await app.db.batch([
   app.db.prepare("UPDATE contacts SET email=NULL,metadata_json=json_set(metadata_json,'$.is_deleted',1,'$.is_blocked',1) WHERE id=?").bind(alias.id),
   app.db.prepare('INSERT INTO mailbox_contact_aliases(project_id,contact_id,canonical_id) VALUES(?,?,?)').bind(project,alias.id,canonical.id),
   app.db.prepare('UPDATE conversation_participants SET contact_id=? WHERE contact_id=?').bind(canonical.id,alias.id),
  ])
  // A different participant can now receive the former address. The new
  // approval still belongs to its original recipient, even with that reuse.
  const reassigned=(await native(management+'/contacts',{body:{name:'New mailbox user',email:oldAddress}})).data
  await app.db.prepare("INSERT INTO conversation_participants(id,conversation_id,contact_id,created_at,joined_via) VALUES(?,?,?,?,'operator')")
   .bind(randomUUID(),held[1].ticket.id,reassigned.id,Date.now()).run()
  await native(management+`/contacts/${canonical.id}/erase`,{body:{}})
  const after=await app.ok(unrelatedHold.path,{headers})
  assert.equal(after.approval.state,'pending')
  assert.deepEqual(after.approval.summary.recipients,[unrelated.from])
  for(const {ticket,args,path,approvalId} of held){
   const current=await app.ok(path,{headers})
   assert.equal(current.approval.code,'subject_erased')
   assert.ok(!JSON.stringify(current).includes(oldAddress))
   assert.ok(!(await app.ok('/agents/approvals/'+approvalId,{headers})).includes(oldAddress))
   assert.equal((await native(`/api/conversations/${ticket.id}/messages`)).messages.length,1)
   assert.equal((await call(reply,args)).code,'subject_erased')
  }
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

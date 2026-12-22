import assert from 'node:assert/strict'
import {followInstallation} from './follow-installation.mjs'

/** An agent follows Zendesk hour after hour with one yes: nothing new costs one read, whatever stops a pull is said and
 * the next goes on, one refused ticket holds nobody back, and whatever allowed it ends it at once. */
export async function followInterruptionsJourney(){
 const f=await followInstallation(),{desk,app,call}=f
 try{
  const count=async table=>(await app.first(`SELECT count(*) n FROM ${table}`)).n,came=async()=>Object.keys(await f.waiting())
  const went=async(state,called='started')=>{const pull=await f.pull();assert.deepEqual([pull.pull?.state,pull.this_call],[state,called],JSON.stringify(pull));return pull}
  const ann=desk.customer('Ann Synthetic'),bob=desk.customer('Bob Synthetic');desk.opens(ann,'Open for years','Is anybody there?',{at:'2021-05-01T09:00:00Z',status:'open'})

  // Connecting is the owner's, and the agent hears how. Then one yes, asked with what it means.
  const refused=(await f.pull()).refused;assert.equal(refused.code,'zendesk_not_connected');assert.match(refused.reason,/OAuth clients[\s\S]*Connect/)
  await f.connect();const held=(await f.pull()).refused;assert.equal(held.code,'approval_required')
  assert.equal(await count('move_in_zendesk_pulls'),0,'nothing is read before the yes')
  const {asked,state}=await f.yes(held.approval.id);assert.equal(state,'executed');assert.match(asked.standing.words,/each time it looks/)
  assert.deepEqual([(await call('import.zendesk.status')).following,await came()],[true,[]])

  // Hours with nothing new: one read each, and no row, batch or approval is left behind.
  await went('done');const quiet=async()=>[await count('move_in_zendesk_pulls'),await count('move_in_runs'),await count('agent_door_approvals'),await count('audit_events')],before=await quiet()
  for(let hour=0;hour<3;hour++){desk.requests.length=0;await went('done');assert.equal(desk.requests.length,1)}
  assert.deepEqual(await quiet(),before)

  // Two calls at once are one pull. A cut connection and a used-up rate limit lose nobody and bring nobody twice.
  const one=desk.opens(ann,'One','First'),two=desk.opens(bob,'Two','Second')
  await call('import.zendesk.pull');assert.equal((await call('import.zendesk.pull')).this_call,'already_running');desk.breaks();await f.settle()
  const broken=await call('import.zendesk.status');assert.deepEqual([broken.pull.state,broken.pull.stopped.code],['stopped','zendesk_request_failed:500']);assert.match(broken.next,/goes on where/)
  desk.throttles(2);await went('done','continued');assert.deepEqual((await came()).sort(),[one,two].map(String))
  desk.throttles(1);await call('import.zendesk.pull');await app.runJobs(await app.takeJobs());assert.equal((await call('import.zendesk.status')).pull.state,'zendesk_asked_to_wait');await f.settle()

  // The sign-in ends. Only the owner can give it again, and the pull goes on from there.
  const three=desk.opens(ann,'Three','Third');desk.signsOut();assert.match((await went('stopped')).pull.stopped.reason,/sign-in/)
  assert.equal((await f.pull()).refused.code,'zendesk_reconnect_required');await f.connect();await went('done','continued');assert.ok((await came()).includes(String(three)))

  // One ticket whose group nobody may see here is named, and the others come.
  const hidden=desk.opens(bob,'Private group','Not for all'),four=desk.opens(bob,'Four','Fourth');desk.tickets.get(hidden).record.group_id=9
  assert.deepEqual((await went('done')).pull.refused,[{kind:'ticket',source_id:String(hidden),reason:'ticket_group_access_unavailable'}]);assert.ok((await came()).includes(String(four)))

  // What the owner takes out stays out for the agent. The owner's own pull brings it back.
  const batch=await app.first("SELECT id FROM move_in_runs WHERE state='completed' ORDER BY updated_at DESC LIMIT 1");await f.asOwner(`/imports/${batch.id}/undo`,{body:{}});await f.settle()
  await went('done');await went('done');assert.ok(!(await came()).includes(String(four)));await f.ownerPull();assert.ok(await f.ticket(four))

  // Stop, a revoked grant, Disconnect and the yes taken back each end a pull that is under way.
  const five=desk.opens(ann,'Five','Fifth');let last=await count('conversations')
  const ends=async(end,back)=>{await call('import.zendesk.pull');await app.runJobs(await app.takeJobs());await end();await f.settle();assert.equal(await count('conversations'),last);assert.notEqual((await app.first("SELECT state FROM move_in_zendesk_pulls ORDER BY created_at DESC LIMIT 1")).state,'applied');await back?.()}
  await ends(()=>f.stop(),()=>f.resume())
  assert.equal((await call('import.zendesk.status')).pull.state,'stopped')
  await ends(async()=>app.ok(`/api/move-in/projects/${f.owner.projectId}/zendesk/connection`,{method:'DELETE',token:f.owner.token}),()=>f.connect())
  await ends(()=>f.takeBack());const again=(await f.pull()).refused;assert.equal(again.code,'approval_required','the next pull asks again')
  await f.yes(again.approval.id);assert.ok((await came()).includes(String(five)))
  desk.opens(bob,'Six','Sixth');last=await count('conversations');await ends(()=>f.revoke());assert.ok((await f.pull()).refused)
  assert.equal(f.left().length,0)
 }finally{await app.close()}
}

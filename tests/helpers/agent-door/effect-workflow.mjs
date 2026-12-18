import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {draftTool, effectWorkflowFixture, noticeBody} from './effect-workflow-fixture.mjs'

import {resultOf, workflowAssertions} from './effect-workflow-assertions.mjs'

export async function effectWorkflowJourney() {
  const f = await effectWorkflowFixture(undefined, {legacy:true})
  const {app, nativePage, deliveries} = f
  const {callUpdate, decision, hold, answer, approve} = workflowAssertions(f)
  const recorded = () => deliveries.filter(send => send.text === noticeBody)
  const counters = []
  try {
    const tickets = {internal:await f.staffTicket()}
    for (const label of ['cancel', 'approved', 'changed-before-yes', 'recipient', 'delivery-claim', 'rule', 'policy', 'stop']) {
      tickets[label] = await f.emailTicket(label)
    }
    await f.settleEvents()

    const internal = resultOf(await callUpdate(tickets.internal.args))
    assert.deepEqual(decision(internal).classes.map(item => item.class), ['own-tool-work'])
    assert.equal((await f.readTicket(tickets.internal.id)).priority, 'high')
    const visible = await callUpdate({...tickets.approved.args, idempotency_key:randomUUID()})
    assert.ok(visible.data.result?.isError, 'an unclassified customer-visible priority change remains held')
    assert.equal((await f.readTicket(tickets.approved.id)).priority, 'normal')
    const original = await f.readTicket(tickets.approved.id)
    const text = 'Synthetic private draft awaiting native review.'
    const draft = resultOf(await f.mcp(draftTool, {id:original.id, draft_id:null, content:text,
      revision:original.revision, last_message_id:original.last_message_id, idempotency_key:randomUUID()}))
    assert.deepEqual(decision(draft).classes.map(item => item.class), ['own-tool-work'])
    assert.equal((await f.draft(original.id)).content, text)
    assert.equal((await f.native('/api/conversations/' + original.id + '/messages')).messages.length, 1)
    assert.deepEqual(await f.runs(tickets.internal.id), [])
    assert.equal(deliveries.length, 0, 'ordinary update and unsent draft have zero recorder attempts')

    const second = 'second-recipient@requester.example.test'
    const approvedTicket = tickets.approved
    const participant = (await f.native('/api/dashboard/projects/' + f.owner.projectId +
      '/conversations/' + approvedTicket.id + '/participants', {body:{email:second}})).data
    assert.equal(participant.pivot.joined_via, 'operator')
    approvedTicket.recipients = [approvedTicket.from, second]
    approvedTicket.args.version = (await f.readTicket(approvedTicket.id)).ticket_version
    const reviewedDeliveries = () => {
      const sends = recorded()
      assert.equal(sends.length, 2)
      assert.ok(sends.every(send => send.to.length === 1 && !send.cc?.length && !send.bcc?.length))
      assert.deepEqual(sends.map(send => send.to[0]).sort(), [...approvedTicket.recipients].sort())
      assert.equal(new Set(sends.map(send => send.reply_to)).size, 2, 'each recipient has its own bound reply address')
    }
    const rulePath = await f.publish()
    const no = await hold(tickets.cancel)
    assert.equal((await answer(no, f.reviewerCookie)).status, 403)
    assert.equal((await nativePage(no.path + '/approve', {...no.body, summary_sha256:'different'})).status, 409)
    assert.equal((await answer(no, f.ownerCookie, 'reject')).data.approval.state, 'rejected')
    assert.ok((await callUpdate(tickets.cancel.args)).data.result?.isError)
    assert.equal((await f.readTicket(tickets.cancel.id)).priority, 'normal')

    const stale = await hold(tickets['changed-before-yes'])
    await f.changeRecipient(tickets['changed-before-yes'].id)
    const staleAnswer = await answer(stale)
    assert.ok(staleAnswer.data.approval?.code || staleAnswer.status === 409, 'recipient drift invalidates the reviewed action')
    assert.equal((await f.readTicket(tickets['changed-before-yes'].id)).priority, 'normal')
    const approved = await approve(tickets.approved)
    assert.equal(deliveries.length, 0, 'native owner approval enqueues without sending')
    await app.configure({})
    await app.scheduled()
    assert.equal((await f.runs(tickets.approved.id))[0].state, 'complete')
    reviewedDeliveries()
    assert.equal((await answer(approved)).data.approval.state, 'executed')
    await callUpdate(tickets.approved.args)
    await app.scheduled()
    reviewedDeliveries()
    assert.equal(deliveries.length, 2, 'approval and dispatcher replay do not repeat either notice')

    for (const label of ['recipient', 'delivery-claim', 'rule', 'stop', 'policy']) {
      const ticket = tickets[label], review = await approve(ticket)
      const before = deliveries.length
      let schedulerHeaders, newPolicy
      if (label === 'delivery-claim') {
        // A native recipient edit commits after the worker prepared and claimed
        // this email, directly before its final authority check at the recorder.
        const contact = (await f.native('/api/conversations/' + ticket.id)).contact_id
        const quoted = String(contact).replaceAll("'", "''")
        schedulerHeaders = {'x-test-statement':"UPDATE email_deliveries SET state='uncertain',error='Delivery outcome unknown'",
          'x-test-before-statement':`UPDATE contacts SET metadata_json=json_set(metadata_json,'$.provided_email','race@requester.example.test','$.provided_email_source','operator') WHERE id='${quoted}'`}
      }
      if (label === 'recipient') await f.changeRecipient(ticket.id)
      if (label === 'rule') {
        await f.native(rulePath, {method:'PATCH', body:{actions:[{type:'notify', kind:'customer_update', message:'Changed customer message.'}]}})
        await f.native(rulePath + '/publish', {body:{}})
      }
      if (label === 'policy') newPolicy = await f.advanceRevision()
      let retryDelay = 0
      if (label === 'stop') {
        // Lose the worker after it took the real run lease. Stop arrives
        // while that run is waiting for the scheduler to recover it.
        await app.call('/_test/scheduled', {body:{}, headers:{'x-test-fault':'db-interrupt',
          'x-test-statement':'UPDATE workflow_runs SET lease_token=.+lease_until=.+attempts=attempts'}})
        const lease = await app.first('SELECT lease_until,attempts FROM workflow_runs WHERE conversation_id=?', ticket.id)
        assert.equal(lease.attempts, 1)
        assert.ok(lease.lease_until > Date.now())
        assert.equal(deliveries.length, before)
        retryDelay = lease.lease_until - Date.now() + 1000
        await f.continuity.stopAndCheck()
        schedulerHeaders = {'x-test-clock':'advance'}
      }
      await app.configure({})
      await app.scheduled(schedulerHeaders, {after:retryDelay})
      if (label === 'delivery-claim') {
        const claimed = await app.first('SELECT state FROM email_deliveries WHERE recipient=?', ticket.from)
        assert.equal(claimed?.state, 'failed', 'an already claimed email was refused at its final send boundary')
        assert.ok(await app.first("SELECT 1 FROM contacts WHERE json_extract(metadata_json,'$.provided_email')='race@requester.example.test'"))
      }
      const runs = await f.runs(ticket.id)
      assert.equal(runs.length, 1)
      assert.ok(!['complete','running','pending'].includes(runs[0].state), label + ' must close the stale dispatch')
      await answer(review)
      await callUpdate(ticket.args)
      await app.scheduled()
      assert.equal(deliveries.length, before, label + ' must stay fenced through replay')
      if (label === 'stop') {
        assert.equal((await app.first('SELECT attempts FROM workflow_runs WHERE conversation_id=?', ticket.id)).attempts, 2)
        const resumed = await f.setEffectPaused(false)
        await f.refreshBearer(resumed)
        await answer(review)
        await callUpdate(ticket.args)
        await app.scheduled()
        assert.equal(deliveries.length, before, 'resuming the same policy cannot resurrect a stopped dispatch')
        await f.refreshBearer(await f.continuity.revokeAndCheck())
      }
      if (newPolicy) await f.refreshBearer(newPolicy)
      counters.push({drift:label, run:runs[0].state, deliveryAttempts:deliveries.length - before})
      if (label === 'rule') {
        await f.native(rulePath, {method:'PATCH', body:{actions:[{type:'notify', kind:'customer_update', message:noticeBody}]}})
        await f.native(rulePath + '/publish', {body:{}})
      }
    }
    reviewedDeliveries()
    assert.equal(deliveries.length, 2)
    const delegatedAttempts = deliveries.length
    await f.continuity.finish(rulePath)
    f.checkNetwork()
    const receipt = {adoption:f.adoption, ordinaryUpdate:decision(internal).classes, privateDraft:decision(draft).classes,
      heldClass:'customer-send', wrongOwner:'refused', staleApproval:'refused', rejected:'unsent',
      approvedRecipients:approvedTicket.recipients.length, approvedNotices:recorded().length, recorderAttempts:deliveries.length,
      delegatedAttempts, dispatcherReplay:counters, legacy:f.legacyReceipt, nativeHumanAttempts:deliveries.length - delegatedAttempts}
    console.log('HTH_EFFECT_RECEIPT ' + JSON.stringify(receipt))
  } finally {
    await app.close()
  }
}

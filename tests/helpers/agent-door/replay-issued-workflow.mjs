import assert from 'node:assert/strict'
import test from 'node:test'
import {randomUUID} from 'node:crypto'
import {draftTool, effectWorkflowFixture, noticeBody} from './effect-workflow-fixture.mjs'
import {readIssuerPacket} from './issuer-effect-packet.mjs'
import {resultOf, workflowAssertions} from './effect-workflow-assertions.mjs'

test('PR signed receiver challenges execute internal work and hold customer delivery for the native owner', async () => {
  const packet = await readIssuerPacket(process.env.Q7_HTH_ISSUER_PACKET, process.env.Q7_HTH_ISSUER_SUPPLEMENTS)
  const f = await effectWorkflowFixture(packet)
  try {
    const {app, deliveries} = f
    const {callUpdate, decision, approve, answer} = workflowAssertions(f)
    assert.deepEqual(f.adoption.adopted, packet.adoption)
    const clocks = await app.first('SELECT unixepoch() AS sqlite,created_at AS worker FROM users WHERE id=?', f.owner.userId)
    for (const ms of [Date.now(), clocks.sqlite * 1000, clocks.worker]) {
      assert.ok(ms >= packet.clock - 1000 && ms < packet.clock + 300000, 'Node, workerd and SQLite must agree with the signed packet clock')
    }
    const staff = await f.staffTicket(), customer = await f.emailTicket('issued-challenge')
    const stopped = await f.emailTicket('issued-stop')
    await f.settleEvents()
    const internal = resultOf(await callUpdate(staff.args))
    assert.deepEqual(decision(internal).classes.map(c => c.class), ['own-tool-work'])
    assert.equal((await f.readTicket(staff.id)).priority, 'high')
    const deliveryCounts = () => app.first(`SELECT (SELECT count(*) FROM conversation_outbox) AS outbox,
      (SELECT count(*) FROM email_deliveries) AS mail,(SELECT count(*) FROM workflow_runs) AS workflows,
      (SELECT count(*) FROM messages) AS messages`)
    const beforeDraft = await deliveryCounts()
    const ticket = await f.readTicket(customer.id)
    const draftArgs = {id:ticket.id, draft_id:null, content:'Synthetic unsent reply from the retained issuer fixture.',
      revision:ticket.revision, last_message_id:ticket.last_message_id, idempotency_key:randomUUID()}
    const updateCannotDraft = await f.mcp(draftTool, draftArgs)
    assert.equal(updateCannotDraft.status, 403)
    const updateCannotRead = await f.mcp('happytohelp.conversations.read', {id:ticket.id})
    assert.equal(updateCannotRead.status, 403)
    assert.equal(await f.draft(ticket.id), null)
    const draft = resultOf(await f.mcp(draftTool, draftArgs, packet.draftBearer))
    assert.deepEqual(decision(draft).classes.map(c => c.class), ['own-tool-work'])
    const slot = await f.draft(ticket.id)
    assert.equal(slot.content, draftArgs.content)
    assert.equal(slot.usage_id, draft.structuredContent.draft.id)
    assert.deepEqual(await app.first('SELECT agent_id,sponsor_id FROM h2h_agent_operations WHERE id=? AND target_id=? AND tool=?',
      draft.structuredContent.operation, ticket.id, draftTool), {agent_id:packet.principal, sponsor_id:f.owner.userId})
    assert.deepEqual(await deliveryCounts(), beforeDraft)
    assert.deepEqual(await app.takeJobs(), [])
    assert.equal(deliveries.length, 0)
    await f.publish()
    const approval = await approve(customer)
    assert.equal(deliveries.length, 0)
    await app.configure({})
    await app.scheduled()
    assert.equal((await f.runs(customer.id))[0].state, 'complete')
    assert.equal(deliveries.length, 1)
    assert.ok(deliveries[0].to.length === 1 && deliveries[0].to[0] === customer.from)
    assert.equal(deliveries[0].text, noticeBody)
    assert.equal((await answer(approval)).data.approval.state, 'executed')
    await app.scheduled()
    assert.equal(deliveries.length, 1)
    const ops = await app.sql("SELECT agent_id,sponsor_id FROM h2h_agent_operations WHERE target_id IN (?,?) AND tool='happytohelp.conversations.update'", staff.id, customer.id)
    assert.equal(ops.length, 2)
    assert.ok(ops.every(op => op.agent_id === packet.principal && op.sponsor_id === f.owner.userId))
    await approve(stopped)
    const stoppedReceipt = await app.ok('/api/rer/agent-policy', {body:{policy:packet.stop}})
    assert.ok(stoppedReceipt.adopted.seq > f.adoption.adopted.seq)
    assert.deepEqual(stoppedReceipt.door.effects.surfaces, [])
    await app.configure({})
    await app.scheduled()
    assert.equal((await f.runs(stopped.id))[0].state, 'cancelled')
    await callUpdate(stopped.args)
    await app.scheduled()
    assert.equal(deliveries.length, 1, 'an approved but queued notice cannot spend old authority after the issuer Stop')
    f.checkNetwork()
    console.log('HTH_ISSUER_RECEIPT ' + JSON.stringify({hashes:packet.hashes, adoption:f.adoption, clock:new Date(clocks.worker).toISOString(),
      stop:stoppedReceipt, internal:decision(internal).classes, draft:decision(draft).classes, draftOutboxDelta:0,
      updateBearerReadStatus:updateCannotRead.status, updateBearerDraftStatus:updateCannotDraft.status,
      held:'customer-send', approval:'executed', recorderAttempts:deliveries.length,
      installation:f.context.signer.installationId, reusedIssuerBearer:true, providerCalls:0}))
  } finally {
    await f.app.close()
  }
})

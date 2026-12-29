import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {installerContinuity} from './effect-installer-continuity.mjs'
import {errorCode, resultOf} from './effect-workflow-assertions.mjs'

const read = 'happytohelp.conversations.read'
const notice = 'The priority of your support request changed.'
const privateNote = 'Record the reviewed priority change in the team history.'

export async function legacyContinuity({fixture, rpc, mcp, draft, updateTool, draftTool, readTicket,
  emailTicket, settleEvents, publish, runs, deliveries}) {
  const {app, native, owner, ticket, question, context, revision} = fixture
  await fixture.adopt()
  const consent = randomUUID()
  const token = await fixture.boundBearer([read, draftTool, updateTool], consent)
  const readLegacy = () => mcp(read, {id:ticket.id}, token)
  const original = resultOf(await readLegacy())
  const originalTranscript = original.structuredContent
  assert.equal(original._meta['com.runeditrun/decision'].revision, revision)
  assert.deepEqual(originalTranscript.messages.map(message => message.content), [question])
  const text = 'Synthetic draft created under the preceding policy.'
  const saved = resultOf(await mcp(draftTool, {id:ticket.id, draft_id:null, content:text,
    revision:originalTranscript.ticket.revision, last_message_id:originalTranscript.ticket.last_message_id,
    idempotency_key:randomUUID()}, token)).structuredContent.draft
  const priorDraft = await draft(ticket.id)
  assert.equal(priorDraft.content, text)
  assert.equal(priorDraft.usage_id, saved.id)
  const installer = await installerContinuity(fixture, rpc, mcp, draft)

  // A standing row alone cannot prove permission. Have the owner approve
  // an actual /1 change. A later recipient edit stops just that delivery.
  const lost = await emailTicket('legacy-blocked-interrupted')
  const first = await emailTicket('legacy-blocked-first')
  const [queued, blocked, human] = await Promise.all(['legacy-mixed-queued', 'legacy-blocked', 'legacy-mixed-human'].map(emailTicket))
  await settleEvents()
  await publish({subject:'Synthetic request legacy-mixed-', message:notice, note:privateNote})
  await publish({subject:'Synthetic request legacy-blocked', message:notice})
  const headers = {Origin:app.origin, Cookie:'h2h_session=' + owner.token}
  const approve = async (ticket, fault) => {
    const request = resultOf(await mcp(updateTool, ticket.args, token))
    const path = '/agents/api/approvals/' + request._meta['com.runeditrun/approval'].id
    const {revision, summary_sha256, yes} = (await app.ok(path, {headers})).approval
    return (await app.ok(path + '/approve', {body:{revision, summary_sha256, yes}, headers:{...headers, ...fault}})).approval
  }
  // Commit the ticket but lose its result before the event lease. A later
  // standing permission must never revive that refused notice.
  const lostDecision = await approve(lost, {
    'x-test-fault':'db-once', 'x-test-statement':'UPDATE workflow_events SET lease_token=\\?,lease_until=',
  })
  assert.equal(lostDecision.state, 'refused')
  assert.equal((await readTicket(lost.id)).priority, 'high')
  assert.deepEqual(await runs(lost.id), [])
  const contact = (await native('/api/conversations/' + first.id)).contact_id.replaceAll("'", "''")
  const decision = await approve(first, {
    'x-test-statement':'UPDATE workflow_runs SET lease_token=.+attempts=attempts',
    'x-test-before-statement':`UPDATE contacts SET metadata_json=json_set(metadata_json,'$.provided_email','changed@requester.example.test','$.provided_email_source','operator') WHERE id='${contact}'`,
  })
  assert.equal(decision.state, 'executed')
  await settleEvents()
  assert.deepEqual((await runs(lost.id)).map(run => run.state), ['cancelled'])
  assert.deepEqual((await runs(first.id)).map(run => run.state), ['cancelled'])
  assert.equal(deliveries.length, 0)
  await mcp(updateTool, queued.args, token, {
    'x-test-fault':'db-once', 'x-test-statement':'UPDATE workflow_events SET lease_token=\\?,lease_until=',
  })
  assert.equal((await readTicket(queued.id)).priority, 'high')
  const legacyUpdate = await app.first('SELECT id FROM h2h_agent_operations WHERE target_id=? AND tool=?', queued.id, updateTool)
  assert.ok(legacyUpdate?.id, 'the interrupted dispatch retained the attributed update receipt')
  const event = await app.first("SELECT state FROM workflow_events WHERE conversation_id=? AND kind='changed' ORDER BY id DESC LIMIT 1", queued.id)
  assert.deepEqual(event, {state:'pending'}, 'the /1 write committed a customer workflow event ahead of adoption')
  const notes = id => app.sql('SELECT content FROM conversation_notes WHERE conversation_id=? ORDER BY id', id)
  assert.deepEqual(await notes(queued.id), [])
  assert.equal(deliveries.length, 0)
  await installer.beforeAdoption()
  const snapshot = async () => ({
    transcript:resultOf(await readLegacy()).structuredContent,
    draft:await draft(ticket.id),
    operations:await app.sql('SELECT * FROM h2h_agent_operations WHERE target_id IN (?,?) ORDER BY id', ticket.id, queued.id),
  })
  const beforeAdoption = await snapshot()
  assert.equal(beforeAdoption.draft.usage_id, saved.id)
  assert.equal(beforeAdoption.operations.length, 2)

  return {
    async afterAdoption() {
      assert.deepEqual(await snapshot(), beforeAdoption)
      const listed = await rpc('tools/list', {}, token)
      assert.equal(listed.status, 200, JSON.stringify(listed.data))
      for (const name of [read, draftTool]) assert.ok(listed.data.result.tools.some(tool => tool.name === name))

      const second = await fixture.intake('Synthetic second draft request under the preceding grant.')
      const current = resultOf(await mcp(read, {id:second.id}, token)).structuredContent.ticket
      const content = 'Synthetic unsent draft from the retained bearer.'
      const created = resultOf(await mcp(draftTool, {id:second.id, draft_id:null, content, revision:current.revision,
        last_message_id:current.last_message_id, idempotency_key:randomUUID()}, token)).structuredContent
      assert.equal((await draft(second.id)).content, content)
      assert.deepEqual(await app.first('SELECT agent_id,sponsor_id FROM h2h_agent_operations WHERE id=?', created.operation),
        {agent_id:context.agentId, sponsor_id:owner.userId})
      assert.deepEqual(resultOf(await mcp(read, {id:ticket.id})).structuredContent, beforeAdoption.transcript)
      await installer.afterAdoption()

      await settleEvents()
      assert.deepEqual((await runs(queued.id)).map(run => run.state), ['cancelled'])
      assert.deepEqual(await notes(queued.id), [], 'the fenced legacy workflow never executed its first action')
      assert.equal(deliveries.length, 0, 'the previously queued /1 change made no delivery attempt after /2 adoption')
      const refused = await mcp(updateTool, blocked.args, token)
      assert.equal(errorCode(refused), 'approval_required', JSON.stringify(refused.data))
      assert.equal((await readTicket(blocked.id)).priority, 'normal')
      assert.deepEqual(await runs(blocked.id), [])
      const replay = await mcp(updateTool, queued.args, token)
      assert.equal(deliveries.length, 0)
      await settleEvents()
      assert.deepEqual((await runs(queued.id)).map(run => run.state), ['cancelled'])
      assert.deepEqual(await notes(queued.id), [])
      assert.equal(deliveries.length, 0)
      return {queuedOperation:legacyUpdate.id, queuedRun:'cancelled', queuedNotes:0,
        afterAdoptionCode:errorCode(refused), replayCode:errorCode(replay)}
    },
    async stopAndCheck() {
      resultOf(await readLegacy())
      await fixture.setEffectPaused(true)
      const stopped = await readLegacy()
      assert.ok(stopped.status >= 400 || stopped.data.result?.isError, 'signed Stop must fence the retained bearer')
      await installer.stopped()
    },
    async revokeAndCheck() {
      resultOf(await readLegacy())
      const receipt = await fixture.revokeConsent(consent)
      const revoked = await readLegacy()
      assert.ok(revoked.status >= 400 || revoked.data.result?.isError, 'current revocation must fence the retained bearer')
      return receipt
    },
    async finish(rulePath) {
      await native(rulePath + '/pause', {body:{}})
      const before = deliveries.length
      const path = `/api/dashboard/projects/${owner.projectId}/conversations/${human.id}/ticket`
      const result = await native(path, {method:'PATCH', body:{expected_ticket_version:human.args.version, priority:'high'}})
      assert.equal(result.data.priority, 'high')
      await settleEvents()
      assert.deepEqual((await runs(human.id)).map(run => run.state), ['complete'])
      const writtenNotes = await notes(human.id)
      assert.equal(writtenNotes.length, 1)
      assert.ok(writtenNotes[0].content.endsWith(privateNote))
      assert.equal(deliveries.length, before + 1)
      assert.deepEqual([deliveries.at(-1).to, deliveries.at(-1).text], [[human.from], notice])
    },
  }
}

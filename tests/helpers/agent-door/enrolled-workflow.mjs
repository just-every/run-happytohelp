import assert from 'node:assert/strict'
import {createHash, randomBytes, randomUUID} from 'node:crypto'

import {effectWorkflowFixture, updateTool, draftTool} from './effect-workflow-fixture.mjs'
import {errorCode, resultOf} from './effect-workflow-assertions.mjs'
import {publishTool, replyTool} from './customer-send-effects.mjs'

const hash = label => createHash('sha256').update(label).digest('hex')
export async function enrollmentJourney() {
  const deployment = {source_sha:randomBytes(20).toString('hex'), fingerprint:hash('isolated HTH deployment'), version_id:randomUUID()}
  const epoch = 1, claims = new Map()
  const own = ['own-tool-work'], customer = ['own-tool-work', 'customer-send']
  const effects = new Map([
    [updateTool, [[updateTool + '.internal', own], [updateTool + '.workflow-customer', own]]],
    [draftTool, [[draftTool + '.create', own]]],
    // Custody enrolls each customer send under its own scope set, so internal-only tokens never carry it.
    [replyTool, [[replyTool + '.customer', customer]]],
    [publishTool, [[publishTool + '.public', customer]]],
  ])

  const f = await effectWorkflowFixture(undefined, {enroll:async ({app, context, owner}) => {
    await app.configure({RER_DEPLOY_SOURCE:deployment.source_sha, RER_DEPLOY_FINGERPRINT:deployment.fingerprint,
      RER_VERSION:{id:deployment.version_id}})
    for (const [scope, surfaces] of effects) {
      const statement = {id:randomUUID(), ...deployment, deployment_id:randomUUID(), account_id:randomUUID(), script:'isolated-hth-receiver',
        native_owner_id:owner.userId, pair_generation:randomUUID(),
        ...Object.fromEntries(['consent','artifact','config','graph','qualification'].map(name => [name + '_sha256', hash(name)])),
        effects:surfaces.map(([surface, classes]) => ({surface, classes}))}
      await app.db.prepare(`INSERT INTO agent_door_receiver_qualifications(id,business_id,installation_id,seed,scope,statement_json)
        VALUES(?,?,?,'happytohelp',?,?)`).bind(statement.id, context.business, context.signer.installationId, scope, JSON.stringify(statement)).run()
      claims.set(scope, {...statement, binding_epoch:epoch})
    }
    return {epoch, bindings:[...claims.values()].map(claim => claim.id)}
  }})

  try {
    const {app, deliveries} = f
    const [update, draft, reply, publish] = await Promise.all([...claims].map(([scope, receiver]) => f.scopedBearer([scope], receiver)))
    const [staff, race, customer] = [await f.staffTicket(), await f.staffTicket(), await f.emailTicket('autonomous-qualification')]
    await f.settleEvents()
    const changed = resultOf(await f.mcp(updateTool, staff.args, update)).structuredContent
    assert.equal((await f.readTicket(staff.id)).priority, 'high')
    assert.ok(await app.first('SELECT 1 FROM h2h_agent_operations WHERE id=? AND target_id=?', changed.operation, staff.id))
    const boundTicket = await f.readTicket(customer.id)
    const text = 'Synthetic unsent response from the enrolled receiver.'
    const draftReply = await f.mcp(draftTool, {id:customer.id, draft_id:null, content:text,
      revision:boundTicket.revision, last_message_id:boundTicket.last_message_id, idempotency_key:randomUUID()}, draft)
    assert.equal(draftReply.status, 200, errorCode(draftReply))
    const saved = resultOf(draftReply).structuredContent
    assert.equal((await f.draft(customer.id)).content, text)
    assert.ok(await app.first('SELECT 1 FROM h2h_agent_operations WHERE id=? AND target_id=?', saved.operation, customer.id))
    await f.publish({subject:'autonomous-qualification'})
    const denied = await f.mcp(updateTool, customer.args, update)
    assert.equal(errorCode(denied), 'receiver_surface_unqualified')
    assert.equal((await f.readTicket(customer.id)).ticket_version, boundTicket.ticket_version)
    assert.deepEqual(await f.runs(customer.id), [])

    // A manager token whose receiver claim carries customer-send reaches the owner's ask; only his yes sends.
    // A token with no claim is refused with a named code.
    const replyTicket = await f.readTicket(customer.id)
    const words = 'Synthetic customer reply.'
    const replyArgs = {id:customer.id, content:words, revision:replyTicket.revision,
      last_message_id:replyTicket.last_message_id, idempotency_key:randomUUID()}
    const asked = async (name, args, bearer) => {
      const held = resultOf(await f.mcp(name, args, bearer))
      assert.equal(held.resultType, 'input_required', JSON.stringify(held))
      const id = held._meta['com.runeditrun/approval'].id
      const {data:{approval}} = await f.nativePage('/agents/api/approvals/' + id)
      assert.deepEqual(approval.approvers, [f.approver])
      assert.ok(approval.summary.items.includes(args.content ?? 'Synthetic page.'), 'the owner sees the exact words')
      return {id, body:{revision:approval.revision, summary_sha256:approval.summary_sha256}}
    }
    const yes = held => f.nativePage('/agents/api/approvals/' + held.id + '/approve', held.body, f.ownerCookie)
    const replyAsk = await asked(replyTool, replyArgs, reply)
    await app.drainJobs(); await app.scheduled()
    assert.equal(deliveries.length, 0, 'nothing reaches the customer before the yes')
    assert.equal((await yes(replyAsk)).data.approval?.state, 'executed')
    await app.drainJobs(); await app.scheduled()
    assert.equal(deliveries.filter(send => send.text?.includes(words)).length, 1)
    const unenrolled = await f.mcp(replyTool, {...replyArgs, idempotency_key:randomUUID()}, await f.scopedBearer([replyTool]))
    assert.equal(errorCode(unenrolled), 'receiver_unqualified', JSON.stringify(unenrolled.data))
    const {id:article} = await f.native(`/api/knowledge/${f.owner.projectId}/articles`, {body:{title:'Receiver page', slug:'receiver-page', content:'Synthetic page.', status:'draft'}})
    const {source_revision} = await app.first('SELECT source_revision FROM knowledge_articles WHERE id=?', article)
    const pageAsk = await asked(publishTool, {id:article, source_revision, idempotency_key:randomUUID()}, publish)
    assert.equal((await app.first('SELECT status FROM knowledge_articles WHERE id=?', article)).status, 'draft')
    assert.equal((await yes(pageAsk)).data.approval?.state, 'executed')
    assert.equal((await app.first('SELECT status FROM knowledge_articles WHERE id=?', article)).status, 'published')
    const sentBefore = deliveries.length

    const binding = claims.get(updateTool).id, withdrawn = new Date().toISOString()
    const before = await f.readTicket(race.id)
    const withdrawnAtCommit = await f.mcp(updateTool, race.args, update, {
      'x-test-statement':'UPDATE conversations SET ticket_version=ticket_version\\+1',
      'x-test-before-statement':`UPDATE agent_door_receiver_qualifications SET withdrawn_at='${withdrawn}' WHERE id='${binding}'`,
    })
    assert.equal(errorCode(withdrawnAtCommit), 'effect_evidence_unavailable')
    assert.deepEqual(await app.first('SELECT withdrawn_at FROM agent_door_receiver_qualifications WHERE id=?', binding), {withdrawn_at:withdrawn})
    assert.deepEqual(await f.readTicket(race.id), before)
    assert.equal(await app.first('SELECT 1 FROM h2h_agent_operations WHERE target_id=?', race.id), null)
    await f.settleEvents()
    assert.deepEqual(await f.runs(race.id), [])
    assert.equal(deliveries.length, sentBefore, 'nothing more after the withdrawal')
    assert.equal(errorCode(await f.mcp(updateTool, {...race.args, idempotency_key:randomUUID()}, update)), 'receiver_unqualified')
    f.checkNetwork()
    console.log('HTH_RECEIVER_ENROLLMENT_RECEIPT ' + JSON.stringify({adoption:f.adoption, deployment, updateOperation:changed.operation,
      draftOperation:saved.operation, customerDecision:errorCode(denied),
      replyCustomerClaim:'asked then sent once', replyUnenrolled:errorCode(unenrolled), publishCustomerClaim:'asked then published', withdrawnCommitDecision:errorCode(withdrawnAtCommit),
      postWithdrawalUpdateDelta:0, customerEmails:deliveries.length}))
  } finally {
    await f.app.close()
  }
}

import assert from 'node:assert/strict'
import {businessSnapshot} from './tests/move-in/business-equality.mjs'
import {root, json, upload, state, rows} from './tests/move-in/journey-kit.mjs'
import {digest} from './aggregate-fixture.mjs'

export const report = (phase, fields) => console.log(JSON.stringify({utc: new Date().toISOString(), phase, ...fields}))

// Use the seed's business-table policy and SQLite/FTS integrity check. Keep digests rather
// than several copies of multi-megabyte journal snapshots on the Cloud runner.
export async function checkpoint(h) {
  const tables = businessSnapshot(await h.snapshot())
  return Object.fromEntries(Object.entries(tables).map(([name, records]) => [name, digest(JSON.stringify(records))]))
}

export async function settle(h, run, phase, wanted, started) {
  const deliveries = [], queuedAt = performance.now()
  while (h.queued.length) {
    assert.ok(deliveries.length < 4000, 'queue failed to settle')
    const start = performance.now(), delivery = await h.step()
    deliveries.push(Math.round(performance.now() - start))
    assert.deepEqual(delivery.effects, {widget: 0})
    assert.deepEqual(delivery.retried, [])
  }
  const queueMs = Math.round(performance.now() - queuedAt)
  const settled = await state(h, run)
  report(phase, {state: settled.state, error: settled.error, totalMs: Math.round(performance.now() - started),
    queueMs, deliveries: deliveries.length, deliveryMs: deliveries, counts: settled.plan?.counts})
  assert.equal(settled.error, null, `${phase}: ${settled.error}`)
  assert.equal(settled.state, wanted, phase)
  if (wanted === 'ready') {
    const reasons = settled.plan.decisions.filter(row => row.rejection).map(row => row.rejection)
    assert.equal(settled.plan.counts.rejected, 0, `${phase}: ${reasons.join(', ')}`)
  }
  return settled
}

export async function stage(h, label, body) {
  const started = performance.now()
  const run = await upload(h, 'zendesk', body, `${label}.ndjson`)
  return settle(h, run, `${label}/review`, 'ready', started)
}

export async function transition(h, label, run, action) {
  const started = performance.now()
  await h.call(`${root}/${run.id}/${action}`, json(action === 'apply' ? {fingerprint: run.plan.fingerprint} : {}))
  return settle(h, run, `${label}/${action}`, action === 'apply' ? 'completed' : 'undone', started)
}

export async function confirmHistory(h, tickets) {
  const expectedComments = new Set()
  for (const ticket of tickets) {
    const imported = await rows(h, `SELECT i.conversation_id, i.source_state, c.resolved_at FROM move_in_conversations i
      JOIN conversations c ON c.id=i.conversation_id WHERE i.project_id='p' AND i.vendor='zendesk' AND i.source_id=?`, String(ticket.id))
    assert.equal(imported.length, 1, 'one conversation per synthetic source ticket')
    assert.equal(imported[0].source_state, 'closed')
    assert.ok(imported[0].resolved_at > 0)
    const comments = await rows(h, `SELECT s.source_id, m.content FROM messages m LEFT JOIN move_in_message_sources s
      ON s.message_id=m.id WHERE m.conversation_id=? ORDER BY m.revision`, imported[0].conversation_id)
    assert.equal(comments.length, ticket.comments.length, 'one native public message per comment')
    for (const [index, comment] of comments.entries()) {
      const expected = ticket.comments[index]
      assert.equal(comment.source_id, String(expected.id))
      assert.equal(digest(comment.content), digest(expected.plain_body), 'complete comment body in source order')
      assert.ok(!expectedComments.has(comment.source_id), 'comment IDs are unique across tickets')
      expectedComments.add(comment.source_id)
    }
  }
  return expectedComments.size
}

export async function recorders(h) {
  const counts = {outboundRequests: h.outbound}
  for (const table of ['email_deliveries', 'conversation_outbox', 'workflow_notifications', 'notification_triggers', 'ai_generations']) {
    counts[table] = (await h.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first()).n
  }
  for (const [channel, count] of Object.entries(counts)) assert.equal(count, 0, channel)
  return counts
}

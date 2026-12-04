import assert from 'node:assert/strict'
import {mkdtemp, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {nativeHarness} from './tests/move-in/harness.mjs'
import {root, json, rows} from './tests/move-in/journey-kit.mjs'
import {bytes, digest, pack, ticket, tickets, boundaryPack, recordLimit} from './aggregate-fixture.mjs'
import {report, checkpoint, stage, transition, confirmHistory, recorders} from './aggregate-worker.mjs'

const directory = await mkdtemp(join(tmpdir(), 'synthetic-hth-aggregate-'))
let h
try {
  const head = execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).trim()
  report('start', {head, syntheticOnly: true})
  const body = await pack(directory, 'corrected', tickets)
  const packedTickets = body.trimEnd().split('\n').map(JSON.parse).filter(row => row.ticket)
  const rawBytes = tickets.map(source => bytes({ticket: source}))
  const packedBytes = packedTickets.map(bytes)
  assert.equal(packedTickets.length, 7)
  assert.equal(new Set(tickets.flatMap(row => row.comments.map(c => c.id))).size, 102)
  assert.ok(packedBytes.every(n => n > 128 * 1024 && n < recordLimit))
  assert.ok(Buffer.byteLength(body) <= 2 * 1024 * 1024)
  const boundary = await boundaryPack(directory)
  report('pack', {rawBytes, packedBytes, packBytes: Buffer.byteLength(body), comments: 102,
    exactLimitBytes: recordLimit, packerRejectedBytes: recordLimit + 1})

  h = await nativeHarness()
  const native = (await h.call('/api/management/projects/p/contacts', json({name: 'Synthetic unrelated', email: 'unrelated@example.test'}))).data
  const earlierTicket = ticket(6101, 1)
  const earlier = await stage(h, 'earlier', await pack(directory, 'earlier', [earlierTicket]))
  await transition(h, 'earlier', earlier, 'apply')
  assert.equal(await confirmHistory(h, [earlierTicket]), 1)
  const baseline = await checkpoint(h)

  const over = await h.raw(`${root}?vendor=zendesk`, {method: 'POST', headers: {'X-Import-Filename': 'over.ndjson'}, body: boundary.over})
  assert.equal(over.response.status, 422)
  assert.equal(over.data.diagnostic.code, 'record_size_limit')
  assert.equal(over.data.diagnostic.location.row, 2)
  assert.equal(h.queued.length, 0)
  assert.equal((await h.call(root)).data.length, 1)

  // A separate older review for each affected ticket and one alternate of the largest ticket.
  // The eighth demonstrates exact-bound admission through both packer and Worker review.
  const stale = []
  for (const [index, source] of tickets.entries()) {
    const name = `superseded-${index + 1}`
    stale.push(await stage(h, name, await pack(directory, name, [source])))
  }
  const exact = await stage(h, 'superseded-8', boundary.exact)
  assert.equal(exact.plan.decisions.find(d => d.kind === 'ticket').targets.find(t => t.kind === 'conversation').transcript.comments, tickets.at(-1).comment_count)
  stale.push(exact)
  assert.equal(new Set(stale.map(r => r.id)).size, 8)
  const readyList = (await h.call(root)).data.filter(r => r.state === 'ready')
  assert.deepEqual(readyList.map(r => r.id).sort(), stale.map(r => r.id).sort())
  assert.deepEqual(await checkpoint(h), baseline, 'eight Ready reviews have no business effects')
  const files = await h.files
  for (const run of stale) {
    const prefix = `move-in/p/${run.id}/`
    assert.ok((await files.list({prefix})).objects.length > 0)
    assert.deepEqual((await h.call(`${root}/${run.id}/discard`, json({}))).data, {id: run.id, discarded: true})
    assert.equal((await h.raw(`${root}/${run.id}`)).response.status, 404)
    assert.equal((await files.list({prefix})).objects.length, 0)
    for (const table of ['move_in_records', 'move_in_identity_links']) {
      assert.equal((await h.db.prepare(`SELECT COUNT(*) n FROM ${table} WHERE run_id=?`).bind(run.id).first()).n, 0)
    }
  }
  assert.equal((await h.call(root)).data.length, 1)
  assert.deepEqual(await checkpoint(h), baseline, 'discard preserves earlier and unrelated business rows')
  report('discard', {ready: 8, discarded: 8, remainingReady: 0, exactWorkerAcceptedBytes: recordLimit,
    overLimitWorkerStatus: over.response.status, overLimitCode: over.data.diagnostic.code, recorders: await recorders(h)})

  const corrected = await stage(h, 'corrected', body)
  const planned = corrected.plan.decisions.filter(d => d.kind === 'ticket').flatMap(d => d.targets.filter(t => t.kind === 'conversation'))
  assert.equal(planned.length, 7)
  assert.equal(planned.reduce((count, t) => count + t.transcript.comments, 0), 102)
  await transition(h, 'corrected', corrected, 'apply')
  assert.equal(await confirmHistory(h, tickets), 102)
  assert.equal((await rows(h, 'SELECT COUNT(*) n FROM conversations'))[0].n, 8)
  assert.equal((await rows(h, 'SELECT COUNT(*) n FROM messages'))[0].n, 103)
  const importedRequesters = await rows(h, `SELECT COUNT(DISTINCT c.contact_id) n FROM conversations c
     JOIN move_in_conversations i ON i.conversation_id=c.id WHERE i.source_id IN ('7800','7801','7802','7803','7804','7805','7806')`)
  assert.equal(importedRequesters[0].n, 7)
  assert.equal((await rows(h, 'SELECT COUNT(*) n FROM move_in_attachment_bytes'))[0].n, 0)
  const landed = await checkpoint(h)
  assert.notDeepEqual(landed, baseline)
  report('published', {conversationsAdded: 7, publicCommentsAdded: 102, recorders: await recorders(h)})

  const identical = await h.call(`${root}?vendor=zendesk`, {method: 'POST', headers: {'X-Import-Filename': 'identical.ndjson'}, body})
  assert.equal(identical.data.id, corrected.id)
  assert.equal(identical.alreadyImported, true)
  assert.equal(identical.writes, 0)
  assert.equal(h.lastWrites, 0)
  assert.deepEqual(await checkpoint(h), landed, 'identical repeat preserves all business rows')

  const repacked = await pack(directory, 'repack', [...tickets].reverse())
  assert.notEqual(digest(repacked), digest(body))
  const priorSources = new Map(packedTickets.map(({ticket}) => [ticket.id, ticket._offline.provenance[0]]))
  for (const {ticket} of repacked.trimEnd().split('\n').map(JSON.parse).filter(row => row.ticket)) {
    const original = priorSources.get(ticket.id), next = ticket._offline.provenance[0]
    assert.notEqual(original.file, next.file)
    assert.notEqual(original.sha256, next.sha256)
  }
  const repeated = await stage(h, 'repack', repacked)
  assert.notEqual(repeated.id, corrected.id)
  await transition(h, 'repack', repeated, 'apply')
  assert.equal(await confirmHistory(h, tickets), 102)
  assert.deepEqual(await checkpoint(h), landed, 'changed file provenance and row order preserve all business rows')
  const repeatUndo = await transition(h, 'repack', repeated, 'undo')
  assert.deepEqual(await checkpoint(h), landed, 'undo of the repeat preserves the first import')
  const correctedUndo = await transition(h, 'corrected', corrected, 'undo')
  const end = await checkpoint(h)
  assert.deepEqual(end, baseline, 'exact business equality after undo of corrected import')
  assert.equal(await confirmHistory(h, [earlierTicket]), 1)
  assert.equal((await h.call(`/api/management/projects/p/contacts/${native.id}`)).data.email, 'unrelated@example.test')
  const maxRun = await stage(h, 'maximum-record', boundary.exact)
  await transition(h, 'maximum-record', maxRun, 'apply')
  const maxTicket = boundary.exact.trimEnd().split('\n').map(JSON.parse).find(r => r.ticket).ticket
  assert.equal(await confirmHistory(h, [maxTicket]), maxTicket.comments.length)
  await transition(h, 'maximum-record', maxRun, 'undo')
  assert.deepEqual(await checkpoint(h), baseline, 'exact-limit undo preserves earlier rows')
  report('pass', {head, distinctRequesters: 7, metadataOnlyAttachments: 1, exactLimitAppliedAndUndone: recordLimit, rawBytes, packedBytes, packBytes: Buffer.byteLength(body), tickets: 7, comments: 102,
    supersededDiscarded: 8, identicalRepeatWrites: identical.writes, repackedBusinessEqual: true,
    repeatUndo: repeatUndo.report, correctedUndo: correctedUndo.report, businessTables: Object.keys(end).length,
    earlierAndUnrelatedBefore: digest(JSON.stringify(baseline)), afterUndo: digest(JSON.stringify(end)), recorders: await recorders(h)})
} finally {
  try { await h?.close() } finally { await rm(directory, {recursive: true, force: true}) }
}

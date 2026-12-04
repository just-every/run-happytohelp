import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {packZendesk} from './scripts/pack-zendesk-offline.mjs'

const stamp = '2024-01-01T00:00:00Z'
export const recordLimit = 960 * 1024
export const rawKiB = [147, 180, 213, 215, 290, 317, 578]
// Per-ticket counts are synthetic. Only the seven sizes and aggregate count were supplied.
const counts = [10, 12, 13, 14, 15, 17, 21]
export const digest = value => createHash('sha256').update(value).digest('hex')
export const bytes = value => Buffer.byteLength(JSON.stringify(value))
export const person = id => ({id, role: 'end-user', name: `Synthetic ${id}`,
  email: `synthetic-${id}@example.test`, created_at: stamp, updated_at: stamp})
const requesterFor = id => person(501 + id)

export function ticket(id, count, size = 0) {
  const requester = requesterFor(id)
  const comments = Array.from({length: count}, (_, index) => {
    const body = `Synthetic message ${id}/${index + 1}. `
    return {id: id * 100 + index, author_id: requester.id, public: true, body,
      plain_body: body, created_at: new Date(Date.parse(stamp) + index * 1000).toISOString()}
  })
  const result = {id, requester_id: requester.id, subject: `Synthetic ticket ${id}`, status: 'closed',
    priority: 'normal', created_at: stamp, updated_at: comments.at(-1).created_at,
    via: {channel: 'email'}, comment_count: comments.length, comments}
  if (id === 7806) {
    comments[0].attachments = [{id: 6201, file_name: 'packing-slip.txt', content_type: 'text/plain', size: 1200}]
  }
  if (size) {
    const extra = size - bytes({ticket: result})
    assert.ok(extra >= 0)
    const each = Math.floor(extra / (2 * count)), remainder = extra % (2 * count)
    for (const [index, comment] of comments.entries()) {
      const pad = 'Synthetic history '.repeat(Math.ceil((each + 1) / 18))
      comment.body += pad.slice(0, each + Number(index * 2 < remainder))
      comment.plain_body += pad.slice(0, each + Number(index * 2 + 1 < remainder))
    }
    assert.equal(bytes({ticket: result}), size)
  }
  return result
}

export const tickets = rawKiB.map((size, index) => ticket(7800 + index, counts[index], size * 1024))

export async function pack(directory, prefix, tickets, users = tickets.map(t => person(t.requester_id))) {
  const files = [{kind: 'user', path: `${prefix}-users.json`}, {kind: 'ticket', path: `${prefix}-tickets.json`}]
  const manifest = join(directory, `${prefix}.manifest.json`)
  await Promise.all([
    writeFile(join(directory, files[0].path), JSON.stringify({users})),
    writeFile(join(directory, files[1].path), JSON.stringify({tickets})),
    writeFile(manifest, JSON.stringify({format: 'happytohelp-zendesk-offline-v1', files})),
  ])
  return packZendesk(manifest)
}

// Fix the size after packer provenance is present. Its path stays fixed and SHA-256 is fixed-width.
export async function boundaryPack(directory) {
  const seed = ticket(7806, counts.at(-1))
  const baseline = await pack(directory, 'boundary', [seed])
  const envelope = baseline.trimEnd().split('\n').map(JSON.parse).find(row => row.ticket)
  const metadataBytes = bytes(envelope) - bytes({ticket: seed})
  const exactTicket = ticket(seed.id, seed.comment_count, recordLimit - metadataBytes)
  const exact = await pack(directory, 'boundary', [exactTicket])
  const lines = exact.trimEnd().split('\n'), source = JSON.parse(lines[1])
  assert.equal(Buffer.byteLength(lines[1]), recordLimit)
  exactTicket.comments[0].body += 'x'
  await assert.rejects(pack(directory, 'boundary', [exactTicket]), /exceeds 960 KiB/)
  source.ticket.comments[0].body += 'x'
  lines[1] = JSON.stringify(source)
  assert.equal(Buffer.byteLength(lines[1]), recordLimit + 1)
  return {exact, over: lines.join('\n') + '\n'}
}

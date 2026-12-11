import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {afterStep as checkImport} from './import-journey.mjs'

export {default} from './import-journey.mjs'

const tickets = new Map()
const isDraftStep = ({step, phase}) => step.tool === 'happytohelp.drafts.prepare' && ['autonomous', 'held'].includes(phase)

export async function beforeStep(input) {
  if (!isDraftStep(input)) return
  const {request, origin, cookie, phase} = input
  const session = await request(origin + '/api/identity/session', {headers:{Origin:origin, Cookie:cookie}})
  assert.ok(session.ok)
  const {projectId} = await session.json()
  const db = await input.database('DB')
  const contact = randomUUID(), ticket = randomUUID(), message = randomUUID()
  const at = Date.now() - 600_000
  // Retained history supplies the last real requester message without firing an inbound delivery.
  await db.prepare('INSERT INTO contacts(id,project_id,name,created_at) VALUES(?,?,?,?)')
      .bind(contact, projectId, 'Synthetic earlier requester', at).run()
  await db.prepare(`INSERT INTO conversations(id,project_id,contact_id,requester_id,status_id,status_category,subject,priority,revision,last_message_id,created_at,updated_at)
      VALUES(?,?,?,?,'open','open','Synthetic invoice request','urgent',1,?,?,?)`)
      .bind(ticket, projectId, contact, contact, message, at, at).run()
  await db.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
      VALUES(?,?,?,?,?,'contact','How do I get a copy of my invoice?',1,?)`)
      .bind(message, projectId, ticket, randomUUID(), contact, at).run()
  tickets.set(phase, ticket)
}

export async function afterStep(input) {
  await checkImport(input)
  if (input.step.id === 'reconcile-customer-reply') {
    const {outputs, result, args, request, origin, cookie} = input
    const {message} = outputs['send-customer-reply']
    assert.equal(result.state, message.email_status.state)
    const response = await request(`${origin}/api/conversations/${args.id}/messages`, {headers:{Origin:origin, Cookie:cookie}})
    assert.ok(response.ok)
    const {messages} = await response.json()
    assert.deepEqual(messages.map(({id, revision}) => ({id, revision})), [{id:message.id, revision:message.revision}])
  }
  if (!isDraftStep(input)) return
  assert.deepEqual(input.result, {persisted_draft_delta:1, delivery_delta:0})
  const db = await input.database('DB')
  const rows = await db.prepare(`SELECT o.agent_id, o.sponsor_id, d.actor_id
    FROM h2h_agent_operations o JOIN macro_drafts d
      ON d.project_id=o.project_id AND d.conversation_id=o.target_id AND d.actor_id=o.sponsor_id
    WHERE o.tool=? AND o.target_id=?`).bind(input.step.tool, tickets.get(input.phase)).all()
  assert.equal(rows.results.length, 1)
  const [draft] = rows.results
  assert.ok(draft.agent_id.startsWith('edition:'))
  assert.equal(draft.actor_id, draft.sponsor_id)
  tickets.delete(input.phase)
}

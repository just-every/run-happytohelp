import {changeNoticeJourney} from '../helpers/agent-door/change-notice.mjs'
import {fileTransferJourney} from '../helpers/agent-door/file-transfer.mjs'
import {fileReplayJourney} from '../helpers/agent-door/file-replay.mjs'
import {replyMoneyJourney} from '../helpers/agent-door/reply-money.mjs'
import {askOwnerJourney,keptAnswerJourney,oneKindJourney} from '../helpers/agent-door/ask-owner.mjs'
import {nativePressJourney} from '../helpers/agent-door/native-press.mjs'
import {approvedMailJourney} from '../helpers/agent-door/approved-mail.mjs'
import {filesAndAddressesJourney} from '../helpers/agent-door/files-and-addresses.mjs'
import {scheduledReplyJourney} from '../helpers/agent-door/scheduled-reply.mjs'
import {waitingQueueJourney} from '../helpers/agent-door/waiting-queue.mjs'
import {stoppedMailJourney} from '../helpers/agent-door/stopped-mail.mjs'
import {stoppedPagesJourney} from '../helpers/agent-door/stopped-pages.mjs'
import {switchOnJourney} from '../helpers/agent-door/switch-on.mjs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {connectDraftClient} from '../helpers/agent-door/draft-client.mjs'
import {confirmNoDelivery} from '../helpers/agent-door/native-draft-fixtures.mjs'
import {enrollmentJourney} from '../helpers/agent-door/enrolled-workflow.mjs'
import {effectWorkflowJourney} from '../helpers/agent-door/effect-workflow.mjs'
import {customerSendJourney} from '../helpers/agent-door/customer-send-effects.mjs'
import {firstDaysJourney} from '../helpers/agent-door/first-days.mjs'
import {ownKeyJourney} from '../helpers/agent-door/owner-door.mjs'
import {businessAsksJourney} from '../helpers/agent-door/business-asks.mjs'
import {formReplyJourney} from '../helpers/agent-door/form-reply.mjs'
import {sponsorBindingFixture} from '../helpers/agent-door/sponsor-binding-fixture.mjs'

const readTool = 'happytohelp.conversations.read'
const draftTool = 'happytohelp.conversations.draft'
const noteTool = 'happytohelp.conversations.note'
const prepareTool = 'happytohelp.drafts.prepare'
const importTool = 'happytohelp.import.plan'
const importScope = 'happytohelp.import'

function callTool(app, token, name, args) {
  const method = 'tools/call', version = '2026-07-28'
  return app.call('/mcp', {token,
    body:{jsonrpc:'2.0', id:randomUUID(), method, params:{name, arguments:args,
      _meta:{'io.modelcontextprotocol/protocolVersion':version}}},
    headers:{'Mcp-Method':method, 'Mcp-Name':name, Accept:'application/json, text/event-stream', 'MCP-Protocol-Version':version},
  })
}

function completed(response, revision, classes) {
  assert.equal(response.status, 200, JSON.stringify(response.data))
  const result = response.data.result
  assert.ok(result && !result.isError && result.resultType !== 'input_required', JSON.stringify(response.data))
  const decision = result._meta['com.runeditrun/decision']
  assert.equal(decision.revision, revision)
  assert.deepEqual(decision.classes.map(item => item.class).sort(), classes)
  return result.structuredContent
}

function scopeRefused(response) {
  assert.equal(response.status, 403, JSON.stringify(response.data))
  assert.equal(response.data.error.data.code, 'insufficient_scope')
}

function bindingRefused(response, label) {
  assert.ok(response.status >= 400 && response.status < 500, `${label}: ${response.status} ${JSON.stringify(response.data)}`)
}

test('an import-off installation binds its attested owner for signed support read and draft', async () => {
  await waitingQueueJourney()
  await stoppedMailJourney()
  await stoppedPagesJourney()
  await switchOnJourney()
  const fixture = await sponsorBindingFixture()
  const {app, owner, native, email, password, ticket, question, context, revision} = fixture
  const cookie = `h2h_session=${owner.token}`
  const person = (path, options = {}) => app.ok(path, {headers:{Origin:app.origin, Cookie:cookie}, ...options})
  const snapshot = tables => Promise.all(tables.map(table => app.sql(`SELECT * FROM ${table} ORDER BY rowid`)))
  const settings = () => snapshot(['bs_settings', 'bs_team', 'bs_logo', 'bs_overrides', 'bs_audit'])
  const ownerCustody = () => snapshot(['users', 'memberships', 'h2h_business_project', 'oa_owner_mailboxes'])
  const importCustody = () => snapshot(['h2h_import_door_claim', 'ik_door_settings', 'ik_door_grants', 'ik_door_uploads', 'ik_door_plans'])
  const composer = async () => (await native(`/api/dashboard/projects/${owner.projectId}/conversations/${ticket.id}/macro-draft`)).data
  try {
    await confirmNoDelivery(app, async () => {
      const [beforeSettings, beforeOwner, beforeImport] = await Promise.all([settings(), ownerCustody(), importCustody()])
      assert.equal(await composer(), null)
      assert.equal(await fixture.adopt(), 'v1')
      const grant = await fixture.statusGrant()
      const credential = await fixture.bearer([readTool, draftTool])
      const read = (token = credential) => callTool(app, token, readTool, {id:ticket.id})
      const prebind = await read()
      assert.equal(prebind.status, 401)
      assert.match(prebind.headers.get('www-authenticate') ?? '', /resource_metadata=/)

      const local = await connectDraftClient({
        request:(url, init = {}) => {
          const address = new URL(url)
          return app.request(address.pathname + address.search, {...init, raw:true})
        }, origin:app.origin, cookie, project:owner.projectId,
      })
      scopeRefused(await read(local.token))
      assert.equal((await read()).status, 401, 'native specialist consent does not bind a Business sponsor')

      const binding = await fixture.makeBinding(grant)
      const wrongGrant = await fixture.statusGrant()
      bindingRefused(await fixture.bind(wrongGrant, binding), 'different signed status challenge')
      for (const wrongOwner of [{owner_id:randomUUID()}, {native_owner_id:randomUUID()}, {email:'other@support.example.test'}]) {
        bindingRefused(await fixture.bind(grant, await fixture.makeBinding(grant, wrongOwner)), 'owner mismatch')
      }
      bindingRefused(await fixture.bind(grant, await fixture.makeBinding(grant, {revision:revision + 1})), 'policy revision mismatch')
      assert.equal((await read()).status, 401)
      await fixture.bind(grant, binding, 200)
      bindingRefused(await fixture.bind(grant, binding), 'binding replay')

      const transcript = completed(await read(), revision, ['sensitive', 'standard'])
      assert.equal(transcript.ticket.id, ticket.id)
      assert.deepEqual(transcript.messages.map(message => message.content), [question])
      const broad = await fixture.bearer([readTool, draftTool, noteTool, prepareTool, importScope])
      scopeRefused(await callTool(app, broad, noteTool, {id:ticket.id, content:'Refused synthetic note', idempotency_key:randomUUID()}))
      scopeRefused(await callTool(app, broad, prepareTool, {idempotency_key:randomUUID()}))
      scopeRefused(await callTool(app, broad, importTool, {vendor:'zendesk', uploadId:'synthetic', idempotency_key:randomUUID()}))
      await app.call('/api/rer/import/plan', {token:credential, body:{uploadId:'synthetic'}, status:404})
      assert.deepEqual(completed(await read(broad), revision, ['sensitive', 'standard']), transcript)

      assert.equal(await fixture.renew(), null)
      assert.deepEqual(completed(await read(), revision, ['sensitive', 'standard']), transcript)
      const paused = await person('/agents/api/pause', {body:{paused:true}})
      assert.equal(paused.paused.local, true)
      assert.equal((await read()).status, 401)
      const pausedGrant = await fixture.statusGrant()
      bindingRefused(await fixture.bind(pausedGrant, await fixture.makeBinding(pausedGrant)), 'paused installation')
      assert.equal((await person('/agents/api/pause', {body:{paused:false}})).paused.local, false)
      assert.equal((await read()).status, 401)
      bindingRefused(await fixture.bind(grant, binding), 'consumed binding after resume')
      const fresh = await fixture.statusGrant()
      await fixture.bind(fresh, await fixture.makeBinding(fresh), 200)
      const current = completed(await read(), revision, ['sensitive', 'standard'])
      assert.deepEqual(current, transcript)

      const content = 'Synthetic internal answer prepared for native review.'
      const saved = completed(await callTool(app, credential, draftTool, {id:ticket.id, content, draft_id:null,
        revision:current.ticket.revision, last_message_id:current.ticket.last_message_id, idempotency_key:randomUUID()}), revision, ['standard'])
      const slot = await composer()
      assert.equal(slot.content, content)
      assert.equal(slot.usage_id, saved.draft.id)
      assert.deepEqual(await app.sql('SELECT id, agent_id, sponsor_id, target_id, tool FROM h2h_agent_operations'), [{
        id:saved.operation, agent_id:context.agentId, sponsor_id:owner.userId, target_id:ticket.id, tool:draftTool,
      }])
      assert.deepEqual(await app.sql('SELECT actor_id FROM macro_drafts'), [{actor_id:owner.userId}])
      assert.deepEqual(await app.sql('SELECT * FROM conversation_notes'), [])
      assert.deepEqual(await settings(), beforeSettings, 'read and draft ran without applying Business settings')

      assert.equal(await fixture.setPaused(true), null)
      assert.equal((await read()).status, 401)
      const businessPaused = await fixture.statusGrant()
      bindingRefused(await fixture.bind(businessPaused, await fixture.makeBinding(businessPaused)), 'paused Business')
      assert.equal(await fixture.setPaused(false), 'v1')
      assert.equal((await read()).status, 401)
      const resumed = await fixture.statusGrant()
      await fixture.bind(resumed, await fixture.makeBinding(resumed), 200)
      completed(await read(), revision, ['sensitive', 'standard'])

      // Exercise the existing public stop with a detach-only command after proving settings-free access.
      await fixture.detach()
      assert.equal(await fixture.setPaused(false), null)
      assert.deepEqual(await app.first('SELECT stopped, document FROM bs_settings WHERE singleton=1'), {stopped:1, document:null})
      assert.equal((await read()).status, 401)
      const stoppedGrant = await fixture.statusGrant()
      bindingRefused(await fixture.bind(stoppedGrant, await fixture.makeBinding(stoppedGrant)), 'stopped Business')
      const localResult = completed(await callTool(app, local.token, prepareTool, {idempotency_key:randomUUID()}), revision, ['sensitive', 'standard'])
      assert.deepEqual(localResult, {persisted_draft_delta:0, delivery_delta:0})
      assert.deepEqual(await composer(), slot)
      assert.deepEqual(await ownerCustody(), beforeOwner)
      assert.deepEqual(await importCustody(), beforeImport)
      assert.equal((await app.ok('/api/identity/login', {body:{email, password}})).actor.id, owner.userId)
    })
  } finally {
    await app.close()
  }
})

test('signed Business effects on native workflow dispatch', async t => {
  await effectWorkflowJourney()
  await changeNoticeJourney(t)
})

test('the signed owner reviews the whole request on Today and answers it once, and the mail they approve is the mail that leaves', async t => {
  await nativePressJourney(t)
  await approvedMailJourney(t)
  await filesAndAddressesJourney(t)
  await fileReplayJourney(t)
  await fileTransferJourney(t)
})

test('a signed Business reply or publication waits for the owner\'s first yes to its kind, then sends until he takes it back', async t => {
  await customerSendJourney()
  await formReplyJourney()
  await askOwnerJourney(t)
  await replyMoneyJourney(t)
  await oneKindJourney(t)
  await keptAnswerJourney(t)
  await scheduledReplyJourney(t)
  await firstDaysJourney(t)
})

test('an owner lets their own agent in with a key, holds it to their policy and stops it, and lets the Business ask and not enter', async () => {
  await ownKeyJourney()
  await businessAsksJourney()
})

test('an enrolled receiver runs internal work and holds customer delivery through withdrawal', enrollmentJourney)

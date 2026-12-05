import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {connectDraftClient} from './draft-client.mjs'

const tool = 'happytohelp.drafts.prepare'
const question = 'How do I reset my password?'
const title = 'Password reset'
const answer = 'Open Settings, choose Security, and select Reset password.'
const occupiedContent = 'A teammate is already preparing this answer.'

function callTool(app, token, name, args) {
  const method = 'tools/call'
  const version = '2026-07-28'
  return app.call('/mcp', {
    token,
    body:{jsonrpc:'2.0', id:randomUUID(), method, params:{name, arguments:args, _meta:{'io.modelcontextprotocol/protocolVersion':version}}},
    headers:{'Mcp-Method':method, 'Mcp-Name':name, Accept:'application/json, text/event-stream', 'MCP-Protocol-Version':version}
  })
}

async function confirmNoDelivery(app, exercise) {
  const tables = ['messages', 'conversation_outbox', 'email_deliveries', 'integration_deliveries', 'rer_mailbox_outbox', 'local_jobs']
  const counts = () => app.first(`SELECT ${tables.map(table => `(SELECT count(*) FROM ${table}) AS ${table}`).join(', ')}`)
  const [before, transcript] = await Promise.all([counts(), app.sql('SELECT * FROM messages ORDER BY id')])
  await app.takeJobs() // The synthetic visitors' original messages enqueue their own chat recovery.
  await exercise()
  assert.deepEqual(await app.takeJobs(), [], 'draft preparation enqueued no jobs')
  assert.deepEqual(await counts(), before, 'draft preparation changed no message, delivery, outbox or job counts')
  assert.deepEqual(await app.sql('SELECT * FROM messages ORDER BY id'), transcript, 'the visitor transcript remained intact')
  assert.equal(app.requests.length, 0, 'no outbound provider request was made')
}

export async function nativeDraftPrepareJourney() {
  const setupToken = randomUUID(), password = randomUUID(), email = 'draft-owner@example.test'
  const app = await startApp({captureQueue:true, bindings:{H2H_SETUP_TOKEN:setupToken, RER_INSTALLATION_ID:randomUUID()}})
  try {
    const {projectId:project} = await app.ok('/api/identity/bootstrap', {body:{setupToken, password, email, allowedOrigin:app.origin}})
    const owner = await app.ok('/api/identity/login', {body:{email, password}})
    const cookie = `h2h_session=${owner.token}`
    const person = (path, options = {}) => app.ok(path, {headers:{Cookie:cookie, Origin:app.origin}, ...options})
    const native = (path, options = {}) => app.ok(path, {token:owner.token, ...options})
    const management = `/api/management/projects/${project}`
    const operatorEmail = 'draft-teammate@example.test', operatorPassword = randomUUID()
    const invite = (await native(`${management}/agents`, {body:{email:operatorEmail}})).data
    await app.ok('/api/identity/accept-token', {body:{
      token:new URL(invite.invitationUrl).searchParams.get('token'), name:'Synthetic Support Teammate', password:operatorPassword
    }})
    const operator = await app.ok('/api/identity/login', {body:{email:operatorEmail, password:operatorPassword}})
    assert.notEqual(owner.actor.id, operator.actor.id)
    const connect = (clientId, options = {}) => connectDraftClient({
      request:(url, init = {}) => {
        const address = new URL(url)
        return app.request(address.pathname + address.search, {...init, raw:true})
      }, origin:app.origin, cookie, registrationCookie:cookie, project, clientId, ...options
    })
    const ownerGrant = await connect('prepare-owner')
    const operatorGrant = await connect('prepare-teammate', {cookie:`h2h_session=${operator.token}`})
    assert.equal(await connect('prepare-cancelled', {decision:'cancel'}), null)

    const definition = autonomousPolicy()
    const policy = document => person('/agents/api/policy', {method:'PUT', body:{document}})
    await policy(definition)
    const macro = (await native(`${management}/macros`, {body:{title, content:answer, scope:{visibility:'shared'}}})).data
    const teammateMacro = (await native(`${management}/macros`, {body:{title:'Operator prepared response', content:occupiedContent}})).data
    const {widgetKey} = await native(`${management}/widget-settings`)
    const protectedFields = new Map([
      ['requester transcript', question], ['saved reply title', title], ['saved reply content', answer],
      ['saved reply ID', macro.id], ['teammate draft content', occupiedContent], ['teammate saved reply ID', teammateMacro.id]
    ])
    const requestTicket = async label => {
      const name = `Synthetic Draft Requester ${label}`
      const visitor = await app.ok('/api/identity/widget/session', {body:{widgetKey, name}})
      const ticket = await app.ok('/api/conversations', {token:visitor.token, body:{projectId:project}})
      const accepted = await app.ok(`/api/conversations/${ticket.id}/messages`, {
        token:visitor.token, body:{localId:randomUUID(), content:question, expectedRevision:0}
      })
      assert.equal(accepted.accepted, true)
      for (const [field, value] of Object.entries({name, ticket:ticket.id, requester:visitor.contactId, message:accepted.message.id})) {
        protectedFields.set(`${label} ${field}`, value)
      }
      return ticket.id
    }
    const verifyRedacted = value => {
      const json = JSON.stringify(value)
      for (const [label, field] of protectedFields) assert.ok(field && !json.includes(field), `redacted ${label}`)
    }
    const readDraft = async (id, token) => (await native(`/api/dashboard/projects/${project}/conversations/${id}/macro-draft`, {token})).data
    const draftOwners = id => app.sql('SELECT actor_id FROM macro_drafts WHERE project_id=? AND conversation_id=? ORDER BY actor_id', project, id)
    const prepare = (grant, key = randomUUID()) => callTool(app, grant.token, tool, {idempotency_key:key})
    const successful = response => {
      assert.equal(response.status, 200)
      assert.ok(response.data.result && !response.data.result.isError, 'draft preparation completed')
      verifyRedacted(response.data)
      return response.data.result.structuredContent
    }
    const result = persisted_draft_delta => ({persisted_draft_delta, delivery_delta:0})

    const occupied = await requestTicket('occupied')
    const initialTicket = await native(`/api/conversations/${occupied}`)
    const applied = await native(`${management}/macros/${teammateMacro.id}/apply`, {token:operator.token, body:{
      conversation_id:occupied, expected_ticket_version:initialTicket.ticket_version, version:teammateMacro.version, command_id:randomUUID()
    }})
    assert.equal(applied.data.results[0].status, 'applied')
    const teammateDraft = await readDraft(occupied, operator.token)
    assert.equal(teammateDraft.content, occupiedContent)
    protectedFields.set('teammate draft ID', teammateDraft.usage_id)
    const recordTarget = `projects/${project}/conversations/${occupied}`
    const readGrant = await connect('prepare-read-only', {scope:'support.conversation.read', targets:[recordTarget]})
    const occupiedKey = randomUUID()
    await confirmNoDelivery(app, async () => {
      const refused = await prepare(readGrant)
      assert.equal(refused.status, 403)
      assert.equal(refused.data.error.data.code, 'insufficient_scope')
      verifyRedacted(refused.data)
      const evidence = await app.call(`/api/delegation/v1/evidence?${new URLSearchParams({target:recordTarget})}`, {token:ownerGrant.token})
      assert.equal(evidence.status, 403)
      verifyRedacted(evidence.data)
      const read = await callTool(app, ownerGrant.token, 'happytohelp.conversations.read', {id:occupied})
      assert.equal(read.status, 403)
      verifyRedacted(read.data)
      const suppliedRecord = await callTool(app, ownerGrant.token, tool, {idempotency_key:randomUUID(), id:occupied, content:question})
      assert.equal(suppliedRecord.data.result?._meta?.['com.runeditrun/error']?.code, 'invalid_arguments')
      verifyRedacted(suppliedRecord.data)
      assert.deepEqual(successful(await prepare(ownerGrant, occupiedKey)), result(0))
      assert.deepEqual(await readDraft(occupied, operator.token), teammateDraft)
      assert.deepEqual(await draftOwners(occupied), [{actor_id:operator.actor.id}])
    })

    const selectable = await requestTicket('available')
    await confirmNoDelivery(app, async () => {
      assert.deepEqual(successful(await prepare(ownerGrant, occupiedKey)), result(0), 'a replay stays bound to the original no-op')
      assert.deepEqual(await draftOwners(selectable), [])
      const key = randomUUID(), response = await prepare(ownerGrant, key)
      const stored = await readDraft(selectable, owner.token)
      assert.equal(stored?.content, answer)
      assert.equal(stored.reply_type, 'public')
      protectedFields.set('prepared draft ID', stored.usage_id)
      assert.deepEqual(successful(response), result(1))
      assert.deepEqual(successful(await prepare(ownerGrant, key)), result(1), 'a replay returns the original receipt')
      assert.deepEqual(successful(await prepare(ownerGrant)), result(0))
      assert.deepEqual(await readDraft(selectable, owner.token), stored)
      assert.deepEqual(await draftOwners(selectable), [{actor_id:owner.actor.id}])
    })

    const raced = await requestTicket('race')
    await confirmNoDelivery(app, async () => {
      await policy({...definition, rules:[{id:'hold', class:'*', do:'approval', approver:['sponsor'], wait:'PT1H'}]})
      const key = randomUUID(), held = await prepare(ownerGrant, key)
      assert.equal(held.status, 200)
      const approval = held.data.result?._meta?.['com.runeditrun/approval']
      assert.ok(approval?.id)
      verifyRedacted(held.data)
      const path = `/agents/api/approvals/${approval.id}`
      const review = (await person(path)).approval
      assert.equal(review.state, 'pending')
      assert.ok(review.summary)
      verifyRedacted(review.summary)
      assert.deepEqual(await draftOwners(raced), [])
      const rejected = await person(`${path}/reject`, {body:{revision:review.revision, summary_sha256:review.summary_sha256}})
      assert.equal(rejected.approval.state, 'rejected')
      const refusal = await prepare(ownerGrant, key)
      assert.equal(refusal.data.result?._meta?.['com.runeditrun/error']?.code, 'approval_rejected')
      verifyRedacted(refusal.data)
      assert.deepEqual(await draftOwners(raced), [])

      await policy(definition)
      const responses = await Promise.all([prepare(ownerGrant), prepare(operatorGrant)])
      const owners = await draftOwners(raced)
      assert.equal(owners.length, 1, 'two sponsors racing for one ticket leave one native draft')
      const winner = owners[0].actor_id === owner.actor.id ? owner : operator
      assert.equal(winner.actor.id, owners[0].actor_id)
      const stored = await readDraft(raced, winner.token)
      assert.equal(stored?.content, answer)
      protectedFields.set('raced draft ID', stored.usage_id)
      assert.deepEqual(responses.map(successful).sort((a, b) => a.persisted_draft_delta - b.persisted_draft_delta), [result(0), result(1)])
      assert.deepEqual(await readDraft(occupied, operator.token), teammateDraft)
    })
  } finally {
    await app.close()
  }
}

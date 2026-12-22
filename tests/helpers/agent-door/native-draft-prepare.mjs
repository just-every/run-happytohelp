import assert from 'node:assert/strict'
import {randomBytes, randomUUID} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {connectDraftClient} from './draft-client.mjs'
import {confirmNoDelivery, pairedDraftPolicy, seedMigratedRequest} from './native-draft-fixtures.mjs'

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

export async function nativeDraftPrepareJourney() {
  const setupToken = randomUUID(), password = randomUUID(), email = 'draft-owner@example.test'
  const paired = await pairedDraftPolicy(email)
  const app = await startApp({captureQueue:true, bindings:{
    ...paired.bindings, H2H_SETUP_TOKEN:setupToken, H2H_SETUP_OWNER_EMAIL:email, RER_IMPORT_DOOR:'off',
    INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64')
  }})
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

    await paired.bind(app)
    const definition = {...autonomousPolicy(),rules:[
      {id:'draft',class:'standard',do:'autonomous'},{id:'inspect',class:'sensitive',do:'autonomous'},{id:'rest',class:'*',do:'blocked'}
    ]}
    const policy = document => paired.adopt(app,document)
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
    const poll = async () => {
      const uri = 'happytohelp://draft-jobs/next', method = 'resources/read', version = '2026-07-28'
      const response = await app.call('/mcp', {token:ownerGrant.token, headers:{
        'Mcp-Method':method, 'Mcp-Name':uri, 'MCP-Protocol-Version':version, Accept:'application/json, text/event-stream'
      }, body:{jsonrpc:'2.0', id:randomUUID(), method, params:{uri, _meta:{'io.modelcontextprotocol/protocolVersion':version}}}})
      verifyRedacted(response.data)
      assert.ok(response.data.result?.contents, response.data.error?.message ?? 'expected a work resource')
      return JSON.parse(response.data.result.contents[0].text).pending
    }
    const successful = response => {
      assert.equal(response.status, 200)
      assert.ok(response.data.result && !response.data.result.isError, 'draft preparation completed')
      verifyRedacted(response.data)
      return response.data.result.structuredContent
    }
    const result = persisted_draft_delta => ({persisted_draft_delta, delivery_delta:0})
    const saveTeammateDraft = async id => {
      const ticket = await native(`/api/conversations/${id}`)
      const applied = await native(`${management}/macros/${teammateMacro.id}/apply`, {token:operator.token, body:{
        conversation_id:id, expected_ticket_version:ticket.ticket_version, version:teammateMacro.version, command_id:randomUUID()
      }})
      assert.equal(applied.data.results[0].status, 'applied')
      const stored = await readDraft(id, operator.token)
      assert.equal(stored?.content, occupiedContent)
      protectedFields.set(`teammate draft ID ${protectedFields.size}`, stored.usage_id)
      return stored
    }
    const scopeRefused = response => {
      assert.equal(response.status, 403)
      assert.equal(response.data.error.data.code, 'insufficient_scope')
      verifyRedacted(response.data)
    }
    const occupied = await requestTicket('occupied')
    const teammateDraft = await saveTeammateDraft(occupied)
    const recordTarget = `projects/${project}/conversations/${occupied}`
    const readGrant = await connect('prepare-read-only', {scope:'support.conversation.read', targets:[recordTarget]})
    const occupiedKey = randomUUID()
    await confirmNoDelivery(app, async () => {
      scopeRefused(await prepare(readGrant))
      for (const target of [recordTarget, `projects/${project}/draft-jobs/next`]) {
        const evidence = await app.call(`/api/delegation/v1/evidence?${new URLSearchParams({target})}`, {token:ownerGrant.token})
        assert.equal(evidence.status, 403)
        verifyRedacted(evidence.data)
      }
      for (const [name, args] of [
        ['happytohelp.conversations.list', {}], ['happytohelp.conversations.read', {id:occupied}], ['happytohelp.events.list', {}],
        ['happytohelp.import.apply', {idempotency_key:randomUUID()}],
        ['happytohelp.conversations.reply', {id:occupied, content:question, idempotency_key:randomUUID()}]
      ]) scopeRefused(await callTool(app, ownerGrant.token, name, args))
      const suppliedRecord = await callTool(app, ownerGrant.token, tool, {idempotency_key:randomUUID(), id:occupied, content:question})
      assert.deepEqual(successful(suppliedRecord), result(0))
      const invalid = await callTool(app, ownerGrant.token, tool, {})
      assert.equal(invalid.data.result?._meta?.['com.runeditrun/error']?.code, 'idempotency_key_required')
      verifyRedacted(invalid.data)
      assert.deepEqual(successful(await prepare(ownerGrant, occupiedKey)), result(0))
      assert.deepEqual(await readDraft(occupied, operator.token), teammateDraft)
      assert.deepEqual(await draftOwners(occupied), [{actor_id:operator.actor.id}])
    })

    const migrated = await seedMigratedRequest(app, project, question), selectable = migrated.ticket
    for (const [label, value] of Object.entries(migrated.protectedFields)) protectedFields.set(`migrated ${label}`, value)
    await confirmNoDelivery(app, async () => {
      assert.equal(await app.first('SELECT 1 FROM h2h_import_door_claim'), null, 'the import door was never enabled')
      assert.deepEqual(successful(await prepare(ownerGrant, occupiedKey)), result(0), 'a replay stays bound to the original no-op')
      assert.deepEqual(await draftOwners(selectable), [])
      const reader = await paired.reader('happytohelp.conversations.list')
      const listed = await callTool(app, reader, 'happytohelp.conversations.list', {})
      assert.ok(listed.data.result?.structuredContent?.conversations.some(row => row.id === selectable && row.status === 'open'))
      scopeRefused(await callTool(app, reader, tool, {idempotency_key:randomUUID()}))
      // An open human editor can contain unsynced typing before any native draft exists.
      const editor = `/api/dashboard/projects/${project}/conversations/${selectable}/macro-draft/editors/${randomUUID()}`
      const former = await poll()
      assert.deepEqual(await poll(), former)
      assert.deepEqual(await native(editor, {method:'PUT',token:operator.token}), {reserved:true})
      assert.deepEqual(successful(await prepare(ownerGrant)), result(0))
      assert.deepEqual(await native(editor, {method:'DELETE'}), {released:false})
      assert.deepEqual(await draftOwners(selectable), [])
      assert.deepEqual(await native(editor, {method:'DELETE',token:operator.token}), {released:true})
      const next = await poll()
      assert.notEqual(next.wake_key, former.wake_key)
      assert.equal(next.source_utc, former.source_utc)
      assert.deepEqual(successful(await prepare(ownerGrant, former.wake_key)), result(0))
      const key = next.wake_key, response = await prepare(ownerGrant, key)
      assert.deepEqual(successful(response), result(1))
      assert.equal(await poll(), null)
      const stored = await readDraft(selectable, owner.token)
      assert.equal(stored?.content, answer)
      assert.equal(stored.reply_type, 'public')
      protectedFields.set('prepared draft ID', stored.usage_id)
      assert.deepEqual(successful(await prepare(ownerGrant, key)), result(1), 'a replay returns the original receipt')
      assert.deepEqual(successful(await prepare(ownerGrant)), result(0))
      assert.deepEqual(await readDraft(selectable, owner.token), stored)
      assert.deepEqual(await draftOwners(selectable), [{actor_id:owner.actor.id}])
      const attribution=await app.first('SELECT agent_id,sponsor_id,tool FROM h2h_agent_operations WHERE project_id=? AND target_id=?',project,selectable)
      assert.deepEqual(attribution,{agent_id:ownerGrant.agent.id,sponsor_id:owner.actor.id,tool})
      const observer = await paired.reader('events:read happytohelp.operations.read')
      const history = await callTool(app, observer, 'happytohelp.events.list', {})
      const events = history.data.result?.structuredContent?.events.filter(event => event.type === 'draft.prepared')
      assert.equal(events?.length, 1, 'only the saved draft generated a change event')
      assert.equal(events[0].actor.agent.id, ownerGrant.agent.id)
      assert.equal(events[0].actor.for.id, owner.actor.id)
      verifyRedacted(events)
      scopeRefused(await callTool(app, ownerGrant.token, 'happytohelp.events.list', {}))
    })

    const heldTicket = await requestTicket('approval-race')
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
      assert.deepEqual(await draftOwners(heldTicket), [])
      const rejected = await person(`${path}/reject`, {body:{revision:review.revision, summary_sha256:review.summary_sha256}})
      assert.equal(rejected.approval.state, 'rejected')
      const refusal = await prepare(ownerGrant, key)
      assert.equal(refusal.data.result?._meta?.['com.runeditrun/error']?.code, 'approval_rejected')
      verifyRedacted(refusal.data)
      assert.deepEqual(await draftOwners(heldTicket), [])

      const crossedKey = randomUUID(), waiting = await prepare(ownerGrant, crossedKey)
      const secondId = waiting.data.result?._meta?.['com.runeditrun/approval']?.id
      assert.ok(secondId)
      verifyRedacted(waiting.data)
      const secondPath = `/agents/api/approvals/${secondId}`
      const ready = (await person(secondPath)).approval
      assert.equal(ready.state, 'pending')
      verifyRedacted(ready.summary)
      // A newer policy that only lengthens the wait leaves the waiting request, and the yes to it, as they were.
      await policy({...definition, rules:[{id:'hold-longer', class:'*', do:'approval', approver:['sponsor'], wait:'P2D'}]})
      const edited = await saveTeammateDraft(heldTicket)
      const approved = await person(`${secondPath}/approve`, {body:{revision:ready.revision, summary_sha256:ready.summary_sha256, yes:ready.yes}})
      assert.equal(approved.approval.state, 'executed')
      verifyRedacted(approved.approval.summary)
      assert.deepEqual(successful(await prepare(ownerGrant, crossedKey)), result(0), 'a teammate draft wins before the held request executes')
      assert.deepEqual(await readDraft(heldTicket, operator.token), edited)
      assert.deepEqual(await draftOwners(heldTicket), [{actor_id:operator.actor.id}])
    })

    const raced = await requestTicket('two-sponsor-race')
    await confirmNoDelivery(app, async () => {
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

import assert from 'node:assert/strict'
import {randomBytes, randomUUID, webcrypto} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {autonomousPolicy, signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {confirmNoDelivery, pairedDraftPolicy} from './native-draft-fixtures.mjs'

const context = 'happytohelp.drafts.context', write = 'happytohelp.drafts.write', next = 'happytohelp://specialist-drafts/next'
const question = 'I need a copy of my invoice. Where can I get it?'
// Made-up company knowledge. The policy changes mid-journey; the specialist must see the new text.
const policy = {
  before:'Invoices live in Account, then Billing history. Choose the month and select Download PDF.',
  after:'From December, invoices are under Settings, then Documents. Choose the month and select Save as PDF.',
}
const earlier = {name:'Quill Marrow', email:'quill.marrow@synthetic-customer.test',
  question:'Where can I find the invoice copy for March? Reach me at quill.marrow@synthetic-customer.test or +1 415 555 0199.',
  answer:'Hi Quill, every invoice copy is in Account, then Billing history. Pick March and select Download PDF.'}
const words = 'Hello! You can download a copy of your invoice under Settings, then Documents: choose the month and select Save as PDF.\n\n— Written by the support specialist; please review before sending.'

const mcp = (app, token, method, params = {}) => {
  const version = '2026-07-28'
  return app.call('/mcp', {token, body:{jsonrpc:'2.0', id:randomUUID(), method, params:{...params, _meta:{'io.modelcontextprotocol/protocolVersion':version}}},
    headers:{'Mcp-Method':method, ...(params.name || params.uri ? {'Mcp-Name':params.name ?? params.uri} : {}), Accept:'application/json, text/event-stream', 'MCP-Protocol-Version':version}})
}
const code = response => response.data.result?._meta?.['com.runeditrun/error']?.code ?? response.data.error?.data?.code ?? response.data.code

/** The manager's specialist reads one waiting conversation and the company's knowledge,
 * writes its own reply, and HappyToHelp keeps those words unsent for a person. */
export async function specialistDraftJourney() {
  const setupToken = randomUUID(), password = randomUUID(), email = 'specialist-owner@example.test'
  const paired = await pairedDraftPolicy(email)
  const ring = await webcrypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign', 'verify'])
  const kid = 'installer-1', appOrigin = new URL(paired.bindings.APP_ORIGIN).origin
  const app = await startApp({captureQueue:true, bindings:{
    ...paired.bindings, H2H_SETUP_TOKEN:setupToken, H2H_SETUP_OWNER_EMAIL:email, RER_IMPORT_DOOR:'off', MAIL_MODE:'off',
    INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64'),
    RER_AGENT_INSTALLER_KEYS:JSON.stringify({[kid]:await webcrypto.subtle.exportKey('jwk', ring.publicKey)})
  }})
  try {
    const {projectId:project} = await app.ok('/api/identity/bootstrap', {body:{setupToken, password, email, allowedOrigin:app.origin}})
    const owner = await app.ok('/api/identity/login', {body:{email, password}})
    const cookie = `h2h_session=${owner.token}`
    const native = (path, options = {}) => app.ok(path, {token:owner.token, ...options})
    const person = (path, options = {}) => app.call(path, {headers:{Cookie:cookie, Origin:appOrigin}, ...options})
    const management = `/api/management/projects/${project}`, dashboard = `/api/dashboard/projects/${project}`
    await paired.bind(app)
    await paired.adopt(app, {...autonomousPolicy(), rules:[
      {id:'draft', class:'standard', do:'autonomous'}, {id:'inspect', class:'sensitive', do:'autonomous'}, {id:'rest', class:'*', do:'blocked'}
    ]})
    const article = await native(`/api/knowledge/${project}/articles`, {body:{title:'Get a copy of an invoice', summary:'Where invoice copies are kept.', content:policy.before, status:'published'}})
    await native(`${management}/macros`, {body:{title:'Invoice copy', content:'You can download any invoice copy yourself; the steps are in our help center.', scope:{visibility:'shared'}}})
    await native(`${management}/macros`, {body:{title:'Internal billing check', content:'Check the invoice ledger before replying.', scope:{visibility:'shared'}, actions:{reply_type:'note'}}})
    const {widgetKey} = await native(`${management}/widget-settings`)
    const intake = async (content, name = 'Synthetic Specialist Requester') => {
      const visitor = await app.ok('/api/identity/widget/session', {body:{widgetKey, name}})
      const ticket = await app.ok('/api/conversations', {token:visitor.token, body:{projectId:project}})
      const path = `/api/conversations/${ticket.id}/messages`
      assert.equal((await app.ok(path, {token:visitor.token, body:{localId:randomUUID(), content, expectedRevision:0}})).accepted, true)
      const transcript = await app.ok(path, {token:visitor.token})
      return {ticket, path, transcript, visitor}
    }
    // An earlier ticket the team already answered, then closed.
    const prior = await intake(earlier.question, earlier.name)
    assert.equal((await native(prior.path, {body:{localId:randomUUID(), content:earlier.answer,
      expectedRevision:prior.transcript.revision, expectedLastMessageId:prior.transcript.lastMessageId}})).accepted, true)
    const {ticket} = await intake(question)
    await app.takeJobs()

    const claims = (overrides = {}) => {
      const iat = Math.floor(Date.now() / 1000)
      return {v:1, aud:`${appOrigin}/api/rer/agent-grants`, job:'support-specialist', scope:`${context} ${write}`, agent:{id:'company-manager', name:'Company manager'},
        expires_in:86400, iat, exp:iat + 60, jti:randomUUID(), ...overrides}
    }
    const mint = async payload => app.call('/api/rer/agent-grants', {body:{request:await signJws(ring.privateKey, kid, 'rer-agent-installer-grant+jwt', payload)}})
    const wider = await mint(claims({scope:`${context} ${write} happytohelp.drafts.prepare`}))
    assert.deepEqual([wider.status, wider.data.code], [403, 'scope_not_declared'])
    const minted = await mint(claims())
    assert.equal(minted.status, 201, JSON.stringify(minted.data))
    const grant = minted.data.grant
    assert.deepEqual([grant.job, grant.scopes, grant.sponsor.id], ['support-specialist', [context, write], owner.actor.id])
    const identity = await app.ok('/api/delegation/v1/identity', {token:grant.token})
    assert.deepEqual([identity.clientId, identity.scopes, identity.targets],
      [`installer-grant:${grant.id}`, ['support.drafts.write'], [`projects/${project}/specialist-drafts/next`]])
    // The existing job's grant, held by the same agent, keeps only its own door.
    const drafts = (await mint(claims({job:'support-drafts', scope:'happytohelp.drafts.prepare'}))).data.grant

    const discover = async (token, uri = next) => {
      const read = await mcp(app, token, 'resources/read', {uri})
      assert.ok(read.status === 200 && read.data.result, JSON.stringify(read.data))
      assert.deepEqual([read.data.result.resultType, read.data.result.cacheScope, read.data.result.ttlMs], ['complete', 'private', 0])
      const found = JSON.parse(read.data.result.contents[0].text)
      // Revision 2 lists up to ten waiting conversations, the first being the one revision 1 offered.
      if (uri === next) assert.deepEqual(found.waiting[0] ?? null, found.pending)
      return found
    }
    const poll = async (token, uri) => (await discover(token, uri)).pending
    const contextFor = key => mcp(app, grant.token, 'tools/call', {name:context, arguments:{wake_key:key}})
    const writeFor = (key, content = words, sources) => mcp(app, grant.token, 'tools/call', {name:write, arguments:{idempotency_key:key, content, ...(sources ? {sources} : {})}})

    await confirmNoDelivery(app, async () => {
      for (const [name, args] of [['happytohelp.drafts.prepare', {idempotency_key:randomUUID()}], ['happytohelp.conversations.read', {id:ticket.id}],
        ['happytohelp.conversations.draft', {id:ticket.id, content:words, revision:0, last_message_id:null, draft_id:null, idempotency_key:randomUUID()}]])
        assert.equal((await mcp(app, grant.token, 'tools/call', {name, arguments:args})).status, 403, name)
      for (const name of [context, write])
        assert.equal((await mcp(app, drafts.token, 'tools/call', {name, arguments:name === context ? {wake_key:randomUUID()} : {content:words, idempotency_key:randomUUID()}})).status, 403, name)

      const pending = await poll(grant.token)
      assert.ok(pending?.wake_key, 'the waiting invoice question is offered without a saved-reply match')
      const first = await contextFor(pending.wake_key)
      assert.equal(first.status, 200, JSON.stringify(first.data))
      const found = first.data.result.structuredContent
      assert.equal(found.conversation.question, question)
      assert.deepEqual(found.conversation.messages.map(item => item.from), ['customer'])
      const [turn] = found.conversation.messages
      assert.equal(turn.revision, 1)
      assert.equal(turn.waiting, true)
      assert.equal(turn.author.kind, 'contact')
      assert.match(turn.author.ref, /^[a-f0-9]{32}$/)
      assert.deepEqual(turn.author, found.conversation.original_requester)
      assert.equal(found.knowledge.articles[0].content, policy.before)
      assert.deepEqual(found.knowledge.saved_replies.map(item => item.title), ['Invoice copy'], 'internal-note replies are not offered')
      const answer = found.knowledge.earlier_answers.find(item => item.answer.includes('Billing history'))
      assert.ok(answer, JSON.stringify(found.knowledge.earlier_answers))
      const leaked = JSON.stringify(found.knowledge)
      for (const secret of ['Quill', 'Marrow', 'quill', 'synthetic-customer.test', '555 0199', prior.ticket.id]) assert.ok(!leaked.includes(secret), secret)
      assert.ok(answer.answer.startsWith('Hi [customer], every invoice copy'))

      // The company changes its policy; the next read carries the new words, not the old.
      await native(`/api/knowledge/${project}/articles`, {body:{id:article.id, title:'Get a copy of an invoice', summary:'Where invoice copies are kept.', content:policy.after, status:'published'}})
      const changed = (await contextFor(pending.wake_key)).data.result.structuredContent
      assert.equal(changed.knowledge.articles[0].content, policy.after)
      assert.ok(!JSON.stringify(changed).includes('Billing history, then') && !changed.knowledge.articles.some(item => item.content === policy.before))

      const refused = await writeFor(randomUUID())
      assert.equal(code(refused), 'invalid_arguments', 'a key that is not this grant\'s wake is refused')
      const drafted = await writeFor(pending.wake_key, words, [changed.knowledge.articles[0].ref])
      assert.equal(drafted.status, 200, JSON.stringify(drafted.data))
      assert.deepEqual(drafted.data.result.structuredContent, {persisted_draft_delta:1, delivery_delta:0})
      const receipt = JSON.parse(drafted.headers.get('Rer-Execution-Receipt'))
      assert.deepEqual(receipt, {client_id:`installer-grant:${grant.id}`, decision_id:drafted.data.result._meta['com.runeditrun/decision'].id,
        persisted_draft_delta:1, delivery_delta:0})
      const replayed = await writeFor(pending.wake_key, words, [changed.knowledge.articles[0].ref])
      assert.deepEqual(JSON.parse(replayed.headers.get('Rer-Execution-Receipt')), receipt, 'a replay returns the original receipt')
      const rewritten = await writeFor(pending.wake_key, 'Different words under the same key.')
      assert.equal(code(rewritten), 'idempotency_conflict', 'one key writes one reply')
      assert.equal(await poll(grant.token), null, 'an occupied reply box is no longer offered')
      assert.equal(await poll(drafts.token, 'happytohelp://draft-jobs/next'), null, 'nor to the fixed composer')
    })
    // Reopening the conversation shows the specialist's exact words, unsent and attributed.
    const reopened = await app.call(`${dashboard}/conversations/${ticket.id}/macro-draft`, {token:owner.token})
    assert.equal(reopened.status, 200)
    assert.deepEqual([reopened.data.data.content, reopened.data.data.reply_type, reopened.data.data.prepared_by_job], [words, 'public', true])
    const attribution = await app.first('SELECT agent_id,agent_name,sponsor_id,tool,result_json FROM h2h_agent_operations WHERE project_id=? AND target_id=?', project, ticket.id)
    assert.deepEqual([attribution.agent_id, attribution.agent_name, attribution.sponsor_id, attribution.tool], ['installer:company-manager', 'Company manager', owner.actor.id, write])
    assert.deepEqual(JSON.parse(attribution.result_json).sources, [`article:${article.id}`])

    // A person's work always wins: a reply box opened between context and write, or a
    // customer turn arriving in between, turns the write into a zero.
    const editing = await intake('Where can I get my invoice for last month?')
    const racing = await intake('How do I get a receipt copy?')
    await app.takeJobs()
    const listed = (await discover(grant.token)).waiting.map(item => item.wake_key)
    assert.equal(listed.length, 2, 'both waiting conversations are listed, so holding one never blocks the other')
    const waiting = new Set()
    for (let i = 0; i < 2; i++) {
      const pending = await poll(grant.token)
      assert.ok(pending?.wake_key)
      assert.equal((await contextFor(pending.wake_key)).status, 200)
      waiting.add(pending.wake_key)
      if (i === 0) {
        const reserved = await app.call(`${dashboard}/conversations/${editing.ticket.id}/macro-draft/editors/${randomUUID()}`, {method:'PUT', token:owner.token, body:{}})
        assert.equal(reserved.status, 200, JSON.stringify(reserved.data))
      }
    }
    assert.equal(waiting.size, 2, 'the reply box a person opened is not offered again')
    assert.deepEqual([...waiting], listed)
    assert.equal((await app.ok(racing.path, {token:racing.visitor.token, body:{localId:randomUUID(), content:'Also the one from October, please.',
      expectedRevision:racing.transcript.revision, expectedLastMessageId:racing.transcript.lastMessageId}})).accepted, true)
    await app.takeJobs()
    await confirmNoDelivery(app, async () => {
      const [opened, raced] = [...waiting]
      assert.deepEqual((await writeFor(opened)).data.result.structuredContent, {persisted_draft_delta:0, delivery_delta:0})
      // The wake can also be named as an argument beside a fresh idempotency key; it must be this grant's own.
      const named = await mcp(app, grant.token, 'tools/call', {name:write, arguments:{wake_key:raced, content:words, idempotency_key:randomUUID()}})
      assert.deepEqual(named.data.result.structuredContent, {persisted_draft_delta:0, delivery_delta:0})
      assert.equal(code(await mcp(app, grant.token, 'tools/call', {name:write, arguments:{wake_key:randomUUID(), content:words, idempotency_key:randomUUID()}})), 'invalid_arguments')
      for (const item of [editing, racing]) assert.equal(await app.first('SELECT 1 AS hit FROM macro_drafts WHERE conversation_id=?', item.ticket.id), null)
    })

    // Pause holds the specialist; the owner's revocation ends it.
    assert.equal((await person('/agents/api/pause', {body:{paused:true}})).data.paused.local, true)
    const held = await mcp(app, grant.token, 'resources/read', {uri:next})
    assert.notEqual(held.status, 200, 'a paused installation offers no work')
    assert.equal((await person('/agents/api/pause', {body:{paused:false}})).data.paused.local, false)
    assert.equal((await person('/agents/api/agents/installer%3Acompany-manager/revoke', {body:{}})).status, 200)
    assert.equal((await mcp(app, grant.token, 'tools/call', {name:context, arguments:{wake_key:randomUUID()}})).status, 401)
    return {project, grant:{id:grant.id, job:grant.job, scopes:grant.scopes}}
  } finally {
    await app.close()
  }
}

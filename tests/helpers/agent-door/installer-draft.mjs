import assert from 'node:assert/strict'
import {randomBytes, randomUUID, webcrypto} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {autonomousPolicy, signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {confirmNoDelivery, pairedDraftPolicy} from './native-draft-fixtures.mjs'

const tool = 'happytohelp.drafts.prepare'
const question = 'How do I reset my password?'
const answer = 'Open Settings, choose Security, and select Reset password.'

const mcp = (app, token, method, params = {}) => {
  const version = '2026-07-28'
  return app.call('/mcp', {token, body:{jsonrpc:'2.0', id:randomUUID(), method, params:{...params, _meta:{'io.modelcontextprotocol/protocolVersion':version}}},
    headers:{'Mcp-Method':method, ...(params.name || params.uri ? {'Mcp-Name':params.name ?? params.uri} : {}), Accept:'application/json, text/event-stream', 'MCP-Protocol-Version':version}})
}

/** Self-host install, then the installing agent mints its own draft grant from the deployer-held key and drafts one reply. */
export async function installerDraftJourney() {
  const setupToken = randomUUID(), password = randomUUID(), email = 'installer-owner@example.test'
  const paired = await pairedDraftPolicy(email)
  // A self-hosted rer deploy sets the owner claim but never RER_INSTALLATION_ID; managed hosting reserves it.
  const {RER_INSTALLATION_ID:claimed, ...selfHosted} = paired.bindings
  const ring = await webcrypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign', 'verify'])
  const kid = 'installer-1', appOrigin = new URL(paired.bindings.APP_ORIGIN).origin
  const app = await startApp({captureQueue:true, bindings:{
    ...selfHosted, H2H_SETUP_TOKEN:setupToken, H2H_SETUP_OWNER_EMAIL:email, RER_IMPORT_DOOR:'off', MAIL_MODE:'off',
    INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64'),
    RER_AGENT_INSTALLER_KEYS:JSON.stringify({[kid]:await webcrypto.subtle.exportKey('jwk', ring.publicKey)})
  }})
  try {
    const {projectId:project} = await app.ok('/api/identity/bootstrap', {body:{setupToken, password, email, allowedOrigin:app.origin}})
    const owner = await app.ok('/api/identity/login', {body:{email, password}})
    const cookie = `h2h_session=${owner.token}`
    const native = (path, options = {}) => app.ok(path, {token:owner.token, ...options})
    const person = (path, options = {}) => app.call(path, {headers:{Cookie:cookie, Origin:appOrigin}, ...options})
    const management = `/api/management/projects/${project}`
    await paired.bind(app)
    await paired.adopt(app, {...autonomousPolicy(), rules:[
      {id:'draft', class:'standard', do:'autonomous'}, {id:'inspect', class:'sensitive', do:'autonomous'}, {id:'rest', class:'*', do:'blocked'}
    ]})
    await native(`${management}/availability`, {method:'PUT',body:{
      is_availability_schedule_enabled:false, is_presence_away_enabled:true,
      presence_away_message:'We are away. We can help you find an invoice for your billing period when we return.'
    }})
    // This Business lets no message go to a customer by itself, so its owner turns the away message on.
    await native(`${management}/automatic-messages`, {method:'PUT',body:{id:'away_reply', on:true}})
    await native(`${management}/macros`, {body:{title:'Password reset', content:answer, scope:{visibility:'shared'}}})
    const {widgetKey} = await native(`${management}/widget-settings`)
    const intake = async content => {
      const visitor = await app.ok('/api/identity/widget/session', {body:{widgetKey, name:'Synthetic Installer Requester'}})
      const ticket = await app.ok('/api/conversations', {token:visitor.token, body:{projectId:project}})
      const path = `/api/conversations/${ticket.id}/messages`
      assert.equal((await app.ok(path, {token:visitor.token, body:{localId:randomUUID(), content, expectedRevision:0}})).accepted, true)
      // Run this chat's outbox job. Bootstrap also queues a website read.
      const jobs = (await app.takeJobs()).filter(job => job.type === 'outbox.recover' && job.conversationId === ticket.id)
      assert.equal(jobs.length, 1)
      assert.deepEqual(await app.runJobs(jobs), {acked:[0],retried:[]})
      const transcript = await app.ok(path, {token:visitor.token})
      assert.equal(transcript.messages.at(-1)?.actor_role, 'system', 'the away notice is visible in the widget transcript')
      return {ticket,path,transcript}
    }
    const {ticket} = await intake(question)

    const claims = (overrides = {}) => {
      const iat = Math.floor(Date.now() / 1000)
      return {v:1, aud:`${appOrigin}/api/rer/agent-grants`, job:'support-drafts', scope:tool, agent:{id:'chargedesk-manager', name:'Company manager'},
        expires_in:86400, iat, exp:iat + 60, jti:randomUUID(), ...overrides}
    }
    const mint = async (payload, key = ring.privateKey, headers = {}) => app.call('/api/rer/agent-grants', {body:{request:await signJws(key, kid, 'rer-agent-installer-grant+jwt', payload)}, headers})
    const grants = () => app.first('SELECT count(*) AS n FROM agent_door_installer_grants')

    // Refusals: a wrong install key, a scope wider than the job declares, a person session in place of install authority.
    const foreign = await webcrypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign', 'verify'])
    assert.deepEqual([(await mint(claims(), foreign.privateKey)).status], [401])
    const wider = await mint(claims({scope:`${tool} happytohelp.conversations.read`}))
    assert.deepEqual([wider.status, wider.data.code], [403, 'scope_not_declared'])
    const undeclared = await mint(claims({job:'support-replies'}))
    assert.deepEqual([undeclared.status, undeclared.data.code], [400, 'job_not_declared'])
    assert.equal((await mint(claims(), ring.privateKey, {Cookie:cookie})).data.code, 'grant_request_invalid')
    // An installation id other than the verified claim never sponsors.
    await app.configure({RER_INSTALLATION_ID:randomUUID()})
    assert.equal((await mint(claims())).status, 503)
    await app.configure({RER_INSTALLATION_ID:undefined})
    assert.deepEqual(await grants(), {n:0})

    // Mint: no person's click, no hand write. Only the token's digest is kept.
    const payload = claims(), minted = await mint(payload)
    assert.equal(minted.status, 201, JSON.stringify(minted.data))
    const grant = minted.data.grant
    assert.deepEqual([grant.agent.id, grant.job, grant.scopes, grant.sponsor.id], ['installer:chargedesk-manager', 'support-drafts', [tool], owner.actor.id])
    const replay = await app.call('/api/rer/agent-grants', {body:{request:await signJws(ring.privateKey, kid, 'rer-agent-installer-grant+jwt', payload)}})
    assert.deepEqual([replay.status, replay.data.code], [409, 'grant_request_replayed'])
    assert.equal(await app.first('SELECT 1 AS hit FROM agent_door_installer_grants WHERE token_hash=?', grant.token), null)

    // agent-contracts.json revision 1: what the installing caller reads before it drafts.
    const health = await app.ok('/health')
    assert.equal(health.status, 'ok')
    assert.ok(health.release.version && 'sourceCommit' in health.release)
    assert.deepEqual(Object.keys(health.deployment).sort(), ['fingerprint', 'sourceSha', 'versionId'])
    const resource = await app.ok('/.well-known/oauth-protected-resource/mcp')
    assert.equal(resource.resource, `${appOrigin}/mcp`)
    assert.deepEqual(resource.authorization_servers, [JSON.parse(paired.bindings.RER_BUSINESS_TRUST).issuer])
    assert.ok(resource.scopes_supported.includes(tool))
    const identity = await app.ok('/api/delegation/v1/identity', {token:grant.token})
    assert.deepEqual([identity.protocol, identity.provider, identity.accountId, identity.principalId, identity.grantId, identity.clientId, identity.agentId],
      ['rer-delegation/1', 'happytohelp', project, owner.actor.id, grant.id, `installer-grant:${grant.id}`, grant.agent.id])
    assert.equal(identity.installationId, claimed)
    assert.ok(identity.expiresAt)
    assert.deepEqual([identity.scopes, identity.targets], [['support.drafts.prepare'], [`projects/${project}/draft-jobs/next`]])

    await confirmNoDelivery(app, async () => {
      // The grant sees only its job; everything else, import included, stays refused.
      const listed = await mcp(app, grant.token, 'tools/list')
      assert.equal(listed.status, 200)
      assert.deepEqual(listed.data.result.tools.map(item => item.name).filter(name => name !== 'happytohelp.events.list').length > 0, true)
      const templates = await mcp(app, grant.token, 'resources/templates/list')
      assert.equal(templates.status, 200)
      assert.deepEqual(templates.data.result.resourceTemplates.map(resource => resource.uriTemplate), ['happytohelp://draft-jobs/next'])
      for (const [name, args] of [['happytohelp.conversations.list', {}], ['happytohelp.import.apply', {idempotency_key:randomUUID()}],
        ['happytohelp.conversations.reply', {id:ticket.id, content:question, idempotency_key:randomUUID()}]]) {
        const refused = await mcp(app, grant.token, 'tools/call', {name, arguments:args})
        assert.equal(refused.status, 403, name)
      }
      assert.equal(await app.first('SELECT 1 AS hit FROM h2h_import_door_claim'), null, 'the import door was never enabled')
      // Draft one item; the owner reads it back (200) as an unsent reply.
      const arbitrary = await mcp(app, grant.token, 'tools/call', {name:tool, arguments:{idempotency_key:randomUUID()}})
      assert.equal(arbitrary.data.result?._meta?.['com.runeditrun/error']?.code ?? arbitrary.data.error?.data?.code, 'invalid_arguments')
      const signal = await mcp(app, grant.token, 'resources/read', {uri:'happytohelp://draft-jobs/next'})
      assert.equal(signal.status, 200)
      assert.deepEqual([signal.data.result.resultType, signal.data.result.cacheScope, signal.data.result.ttlMs], ['complete', 'private', 0])
      assert.ok(signal.data.result._meta['com.runeditrun/decision'].id)
      const key = JSON.parse(signal.data.result.contents[0].text).pending.wake_key, drafted = await mcp(app, grant.token, 'tools/call', {name:tool, arguments:{idempotency_key:key}})
      assert.equal(drafted.status, 200)
      assert.deepEqual(drafted.data.result.structuredContent, {persisted_draft_delta:1, delivery_delta:0})
      const receipt = JSON.parse(drafted.headers.get('Rer-Execution-Receipt'))
      assert.deepEqual(receipt, {client_id:`installer-grant:${grant.id}`, decision_id:drafted.data.result._meta['com.runeditrun/decision'].id,
        persisted_draft_delta:1, delivery_delta:0})
      const read = await app.call(`/api/dashboard/projects/${project}/conversations/${ticket.id}/macro-draft`, {token:owner.token})
      assert.equal(read.status, 200)
      assert.equal(read.data.data.content, answer)
      const replayed = await mcp(app, grant.token, 'tools/call', {name:tool, arguments:{idempotency_key:key}})
      assert.deepEqual(replayed.data.result.structuredContent, {persisted_draft_delta:1, delivery_delta:0}, 'a replay returns the original result')
      assert.deepEqual(JSON.parse(replayed.headers.get('Rer-Execution-Receipt')), receipt, 'a replay returns the original receipt')
      const attribution = await app.first('SELECT agent_id,sponsor_id,tool FROM h2h_agent_operations WHERE project_id=? AND target_id=?', project, ticket.id)
      assert.deepEqual(attribution, {agent_id:'installer:chargedesk-manager', sponsor_id:owner.actor.id, tool})
    })

    const followup = await intake('I need a copy of my invoice. Where can I get it?')
    const poll = () => mcp(app, grant.token, 'resources/read', {uri:'happytohelp://draft-jobs/next'})
    const waiting = JSON.parse((await poll()).data.result.contents[0].text).pending
    assert.ok(waiting?.wake_key, 'the away notice did not supply the requested billing period')
    assert.equal((await native(followup.path, {body:{
      localId:randomUUID(), content:'I can help with your invoice.',
      expectedRevision:followup.transcript.revision, expectedLastMessageId:followup.transcript.lastMessageId
    }})).accepted, true)
    await confirmNoDelivery(app, async () => {
      assert.equal(JSON.parse((await poll()).data.result.contents[0].text).pending, null)
      const stale = await mcp(app, grant.token, 'tools/call', {name:tool, arguments:{idempotency_key:waiting.wake_key}})
      assert.deepEqual(stale.data.result.structuredContent, {persisted_draft_delta:0, delivery_delta:0})
      assert.equal(await app.first('SELECT 1 FROM macro_drafts WHERE conversation_id=?',followup.ticket.id), null)
    })

    // The owner sees the grant in the normal Agents screen and revokes it; install authority cannot undo that.
    const inventory = await person('/agents/api/agents')
    assert.equal(inventory.status, 200)
    assert.deepEqual(inventory.data.grants.map(item => [item.agent.id, item.state]), [['installer:chargedesk-manager', 'active']])
    assert.ok(!JSON.stringify(inventory.data).includes(grant.token))
    const page = await person('/agents')
    assert.match(page.data, /Agent grants/)
    assert.equal((await person('/agents/api/agents/installer%3Achargedesk-manager/revoke', {body:{}})).status, 200)
    assert.equal((await mcp(app, grant.token, 'tools/call', {name:tool, arguments:{idempotency_key:randomUUID()}})).status, 401)
    const again = await mint(claims())
    assert.deepEqual([again.status, again.data.code], [403, 'agent_revoked'])

    // Managed hosting sets RER_INSTALLATION_ID and its origin to the same claim; issuance and identity are unchanged.
    await app.configure({RER_INSTALLATION_ID:claimed, RER_MANAGEMENT_ORIGIN:JSON.parse(paired.bindings.RER_BUSINESS_TRUST).issuer})
    const managed = await mint(claims({agent:{id:'managed-manager', name:'Company manager'}}))
    assert.equal(managed.status, 201, JSON.stringify(managed.data))
    assert.equal((await app.ok('/api/delegation/v1/identity', {token:managed.data.grant.token})).installationId, claimed)
    return {project, grant:{id:grant.id, agent:grant.agent.id, job:grant.job, scopes:grant.scopes}}
  } finally {
    await app.close()
  }
}

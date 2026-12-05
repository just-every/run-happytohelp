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

/** Install, then the installing agent mints its own draft grant from the deployer-held key and drafts one reply. */
export async function installerDraftJourney() {
  const setupToken = randomUUID(), password = randomUUID(), email = 'installer-owner@example.test'
  const paired = await pairedDraftPolicy(email)
  const ring = await webcrypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign', 'verify'])
  const kid = 'installer-1', appOrigin = new URL(paired.bindings.APP_ORIGIN).origin
  const app = await startApp({captureQueue:true, bindings:{
    ...paired.bindings, H2H_SETUP_TOKEN:setupToken, H2H_SETUP_OWNER_EMAIL:email, RER_IMPORT_DOOR:'off',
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
    await native(`${management}/macros`, {body:{title:'Password reset', content:answer, scope:{visibility:'shared'}}})
    const {widgetKey} = await native(`${management}/widget-settings`)
    const visitor = await app.ok('/api/identity/widget/session', {body:{widgetKey, name:'Synthetic Installer Requester'}})
    const ticket = await app.ok('/api/conversations', {token:visitor.token, body:{projectId:project}})
    assert.equal((await app.ok(`/api/conversations/${ticket.id}/messages`, {token:visitor.token, body:{localId:randomUUID(), content:question, expectedRevision:0}})).accepted, true)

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
    assert.equal((await mint(claims(), ring.privateKey, {Cookie:cookie})).data.code, 'grant_request_invalid')
    assert.deepEqual(await grants(), {n:0})

    // Mint: no person's click, no hand write. Only the token's digest is kept.
    const payload = claims(), minted = await mint(payload)
    assert.equal(minted.status, 201, JSON.stringify(minted.data))
    const grant = minted.data.grant
    assert.deepEqual([grant.agent.id, grant.job, grant.scopes, grant.sponsor.id], ['installer:chargedesk-manager', 'support-drafts', [tool], owner.actor.id])
    const replay = await app.call('/api/rer/agent-grants', {body:{request:await signJws(ring.privateKey, kid, 'rer-agent-installer-grant+jwt', payload)}})
    assert.deepEqual([replay.status, replay.data.code], [409, 'grant_request_replayed'])
    assert.equal(await app.first('SELECT 1 AS hit FROM agent_door_installer_grants WHERE token_hash=?', grant.token), null)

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
      const key = JSON.parse(signal.data.result.contents[0].text).pending.wake_key, drafted = await mcp(app, grant.token, 'tools/call', {name:tool, arguments:{idempotency_key:key}})
      assert.equal(drafted.status, 200)
      assert.deepEqual(drafted.data.result.structuredContent, {persisted_draft_delta:1, delivery_delta:0})
      const read = await app.call(`/api/dashboard/projects/${project}/conversations/${ticket.id}/macro-draft`, {token:owner.token})
      assert.equal(read.status, 200)
      assert.equal(read.data.data.content, answer)
      assert.deepEqual((await mcp(app, grant.token, 'tools/call', {name:tool, arguments:{idempotency_key:key}})).data.result.structuredContent,
        {persisted_draft_delta:1, delivery_delta:0}, 'a replay returns the original receipt')
      const attribution = await app.first('SELECT agent_id,sponsor_id,tool FROM h2h_agent_operations WHERE project_id=? AND target_id=?', project, ticket.id)
      assert.deepEqual(attribution, {agent_id:'installer:chargedesk-manager', sponsor_id:owner.actor.id, tool})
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
    return {project, grant:{id:grant.id, agent:grant.agent.id, job:grant.job, scopes:grant.scopes}}
  } finally {
    await app.close()
  }
}

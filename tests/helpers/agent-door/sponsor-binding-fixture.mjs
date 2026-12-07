import assert from 'node:assert/strict'
import {createHash, randomBytes, randomUUID, webcrypto} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {accessToken, canonical, CATALOGUE, seconds, signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const document = {schema:'rer-agent-policy/1', catalogue:CATALOGUE, rules:[
  {id:'standard', class:'standard', do:'autonomous'},
  {id:'sensitive', class:'sensitive', do:'autonomous'},
  {id:'other', class:'*', do:'blocked'},
], spend:{none:true}}

export async function sponsorBindingFixture() {
  const issuer = 'https://business.example.test', origin = 'https://support.example.test'
  const email = 'owner@support.example.test', setupToken = randomUUID(), password = randomUUID()
  const installationId = randomUUID(), business = randomUUID(), sub = randomUUID(), kid = randomUUID()
  const key = await webcrypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign','verify'])
  const publicKeys = {[kid]:await webcrypto.subtle.exportKey('jwk', key.publicKey)}
  const sign = (typ, claims) => signJws(key.privateKey, kid, typ, claims)
  const context = {origin, business, signer:{issuer, installationId, kid, privateKey:key.privateKey},
    person:{email, sub}, agentId:randomUUID(), consent:randomUUID(), surface:{tools:[], specialist:'support agent'}}
  const app = await startApp({origin, cf:{country:'AU'}, captureQueue:true, bindings:{
    APP_ORIGIN:origin, H2H_SETUP_TOKEN:setupToken, H2H_SETUP_OWNER_EMAIL:email,
    RER_INSTALLATION_ID:installationId, RER_OWNER_CLAIM_ISSUER:issuer, RER_OWNER_CLAIM_APP_ORIGIN:origin,
    RER_OWNER_CLAIM_INSTALLATION_ID:installationId, RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(publicKeys),
    RER_BUSINESS_TRUST:JSON.stringify({v:1, issuer, audience:origin, subject:installationId, email, keys:publicKeys}),
    RER_IMPORT_DOOR:'off', INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64'),
  }})
  try {
    const owner = await app.ok('/api/identity/bootstrap', {body:{setupToken, email, password, allowedOrigin:origin}})
    const native = (path, options = {}) => app.ok(path, {token:owner.token, ...options})
    const {widget_key} = await native(`/api/identity/projects/${owner.projectId}`)
    const visitor = await app.ok('/api/identity/widget/session', {headers:{Origin:origin}, body:{widgetKey:widget_key}})
    const ticket = await app.ok('/api/conversations', {token:visitor.token, body:{projectId:owner.projectId}})
    const question = 'Synthetic test marker 321-54-6789. Please clarify the status of my request.'
    const message = await app.ok(`/api/conversations/${ticket.id}/messages`, {token:visitor.token,
      body:{localId:randomUUID(), content:question, expectedRevision:0}})
    assert.equal(message.accepted, true)

    let seq = 1
    const revision = 1, iat = seconds() - 2
    const digest = createHash('sha256').update(canonical(document)).digest('hex')
    const pair = {v:1, iss:issuer, aud:origin, sub:installationId, business}
    const revisionSignature = await sign('rer-agent-policy-revision+jwt', {v:1, iss:issuer, catalogue:CATALOGUE,
      business, revision, document_sha256:digest, confirmed_by:sub, confirmed_at:new Date(iat * 1000).toISOString(), iat})
    const adopt = async (issued = iat, paused = false) => {
      const policy = await sign('rer-agent-policy+jwt', {...pair, seq, revision, paused, catalogue:CATALOGUE,
        document, revision_signature:revisionSignature, iat:issued, exp:issued + 300})
      const response = await app.call('/api/rer/agent-policy', {body:{policy}, status:200})
      assert.deepEqual(response.data.adopted, {seq, revision})
      return response.headers.get('Rer-Agent-Sponsor-Binding')
    }
    const statusGrant = async () => {
      const iat = seconds(), challenge = randomUUID()
      const token = await sign('rer-import-grant+jwt', {v:1, iss:issuer, aud:origin, installationId, email,
        action:'owner-claim-status', jti:challenge, iat, exp:iat + 120})
      const response = await app.call('/api/rer/owner-claim-status', {token, body:{}, status:200, headers:{'x-test-meter-d1':'1'}})
      assert.equal(response.headers.get('x-test-d1-writes'), '0')
      const status = response.data
      assert.equal(status.installationId, installationId)
      assert.equal(status.appOrigin, origin)
      assert.equal(status.email, email)
      assert.equal(status.challenge, challenge)
      assert.deepEqual(status.owner, {id:owner.userId, role:'owner', status:'active'})
      assert.deepEqual(status.importDoor, {enabled:false})
      return {token, status}
    }
    const makeBinding = async ({status}, overrides = {}) => {
      const iat = seconds()
      return sign('rer-agent-sponsor-binding+jwt', {...pair, seq, revision, owner_id:sub,
        native_owner_id:status.owner.id, email, jti:status.challenge, iat, exp:iat + 120, ...overrides})
    }
    const bind = (grant, binding, status) => app.call('/api/rer/agent-sponsor-binding', {token:grant.token, body:{binding}, status})
    const detach = async () => {
      const iat = seconds()
      const settings = await sign('rer-business-settings+jwt', {...pair, email, owner_id:sub, jti:randomUUID(),
        iat, exp:iat + 120, rev:1, values:{}, logo:null, team:null, detached:true})
      await app.call('/api/rer/business-settings', {body:{settings}, status:200})
    }
    return {app, owner, native, email, password, ticket, question, context, revision,
      adopt, renew:() => adopt(seconds()), statusGrant, makeBinding, bind, detach,
      setPaused:paused => { seq++; return adopt(seconds(), paused) },
      bearer:scopes => accessToken(context, {scope:scopes.join(' ')})}
  } catch (error) {
    await app.close()
    throw error
  }
}

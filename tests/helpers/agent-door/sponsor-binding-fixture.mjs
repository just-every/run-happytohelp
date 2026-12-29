import assert from 'node:assert/strict'
import {createHash, randomBytes, randomUUID, webcrypto} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {accessToken, canonical, CATALOGUE, seconds, signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const standardPolicy = {schema:'rer-agent-policy/1', catalogue:CATALOGUE, rules:[
  {id:'standard', class:'standard', do:'autonomous'},
  {id:'sensitive', class:'sensitive', do:'autonomous'},
  {id:'other', class:'*', do:'blocked'},
], spend:{none:true}}

/** The workspace as an earlier version started it: every message that goes out by itself is on. `start` is the mark v0.4.123 gave a new one. */
export const atWork = async (app, start) => {
  await app.db.prepare("UPDATE project_settings SET settings_json=json_remove(settings_json,'$.automatic_messages','$.away_reply_enabled','$.csat_widget_enabled','$.ai_reply_mode')").run()
  if (start) await app.db.prepare("UPDATE project_settings SET settings_json=json_set(settings_json,'$.automatic_messages',json_object('start',?))").bind(start).run()
  await app.db.prepare('DELETE FROM notification_triggers').run()
}

export async function sponsorBindingFixture({document = standardPolicy, business = randomUUID(), sub = randomUUID(),
  outbound, issuer = 'https://business.example.test', origin = 'https://support.example.test',
  email = 'owner@support.example.test', installationId = randomUUID(), policyKeys, migrate = true, withTicket = true, fresh = false, start = startApp} = {}) {
  const setupToken = randomUUID(), password = randomUUID(), kid = randomUUID()
  const key = await webcrypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign','verify'])
  const publicKeys = {[kid]:await webcrypto.subtle.exportKey('jwk', key.publicKey)}
  const sign = (typ, claims) => signJws(key.privateKey, kid, typ, claims)
  const context = {origin, business, signer:{issuer, installationId, kid, privateKey:key.privateKey},
    person:{email, sub}, agentId:randomUUID(), consent:randomUUID(), surface:{tools:[], specialist:'support agent'}}
  const app = await start({origin, outbound, migrate, cf:{country:'AU'}, captureQueue:true, bindings:{
    APP_ORIGIN:origin, H2H_SETUP_TOKEN:setupToken, H2H_SETUP_OWNER_EMAIL:email,
    RER_INSTALLATION_ID:installationId, RER_OWNER_CLAIM_ISSUER:issuer, RER_OWNER_CLAIM_APP_ORIGIN:origin,
    RER_OWNER_CLAIM_INSTALLATION_ID:installationId, RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(policyKeys ?? publicKeys),
    RER_BUSINESS_TRUST:JSON.stringify({v:1, issuer, audience:origin, subject:installationId, email, keys:policyKeys ?? publicKeys}),
    RER_IMPORT_DOOR:'off', SESSION_SECRET:randomBytes(32).toString('hex'), INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64'),
  }})
  try {
    const owner = await app.ok('/api/identity/bootstrap', {body:{setupToken, email, password, allowedOrigin:origin}})
    // The workspace was at work before its Business, unless a test follows a new one: a new one starts quiet.
    if (!fresh) await atWork(app)
    const native = (path, options = {}) => app.ok(path, {token:owner.token, ...options})
    const {widget_key} = await native(`/api/identity/projects/${owner.projectId}`)
    const intake = async content => {
      const visitor = await app.ok('/api/identity/widget/session', {headers:{Origin:origin}, body:{widgetKey:widget_key}})
      const ticket = await app.ok('/api/conversations', {token:visitor.token, body:{projectId:owner.projectId}})
      const message = await app.ok(`/api/conversations/${ticket.id}/messages`, {token:visitor.token,
        body:{localId:randomUUID(), content, expectedRevision:0}})
      assert.equal(message.accepted, true)
      return ticket
    }
    const question = 'Synthetic test marker 321-54-6789. Please clarify the status of my request.'
    const ticket = withTicket ? await intake(question) : undefined

    let revision = 1, seq = 1, currentDocument = document
    const revokedConsents = []
    const iat = seconds() - 2
    const pair = {v:1, iss:issuer, aud:origin, sub:installationId, business}
    const signRevision = () => sign('rer-agent-policy-revision+jwt', {v:1, iss:issuer, catalogue:currentDocument.catalogue,
      business, revision, document_sha256:createHash('sha256').update(canonical(currentDocument)).digest('hex'),
      confirmed_by:sub, confirmed_at:new Date(iat * 1000).toISOString(), iat})
    let revisionSignature = await signRevision()
    const adopt = async ({issued = iat, paused = false, receiverAuthority} = {}) => {
      const policy = await sign('rer-agent-policy+jwt', {...pair, seq, revision, paused, catalogue:currentDocument.catalogue,
        document:currentDocument, revision_signature:revisionSignature, iat:issued, exp:issued + 300,
        ...(receiverAuthority ? {receiver_authority:receiverAuthority} : {}),
        ...(revokedConsents.length ? {revoked:{agents:[], consents:revokedConsents}} : {})})
      const response = await app.call('/api/rer/agent-policy', {body:{policy}, status:200})
      assert.deepEqual(response.data.adopted, {seq, revision})
      return response
    }
    const bindingHeader = async options => (await adopt(options)).headers.get('Rer-Agent-Sponsor-Binding')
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
    let settingsRevision = 0
    const settings = async (detached = false, team = null) => {
      const iat = seconds()
      const settings = await sign('rer-business-settings+jwt', {...pair, email, owner_id:sub, jti:randomUUID(),
        iat, exp:iat + 120, rev:++settingsRevision, values:{}, logo:null, team, ...(detached ? {detached:true} : {})})
      await app.call('/api/rer/business-settings', {body:{settings}, status:200})
    }
    const bearer = (scopes, claims = {}) => accessToken(context, {scope:scopes.join(' '), ...claims})
    return {app, owner, native, email, password, ticket, question, intake, context, get revision() { return revision },
      adopt:bindingHeader, renew:() => bindingHeader({issued:seconds()}), statusGrant, makeBinding, bind,
      connect:() => settings(), detach:() => settings(true), setTeam:team => settings(false, team),
      advanceRevision:async (nextDocument = currentDocument, receiverAuthority) => {
        seq++
        revision++
        currentDocument = nextDocument
        revisionSignature = await signRevision()
        return (await adopt({issued:seconds(), receiverAuthority})).data
      },
      setPaused:paused => { seq++; return bindingHeader({issued:seconds(), paused}) },
      // Pause without the rules in force, as a Business sends it to a tool that has not proved itself.
      pauseAlone:async () => { seq++; const issued = seconds(); return app.call('/api/rer/agent-policy', {body:{policy:await sign('rer-agent-policy+jwt', {...pair, seq, revision,
        paused:true, catalogue:CATALOGUE, document:null, revision_signature:null, iat:issued, exp:issued + 300})}}) },
      setEffectPaused:async paused => { seq++; return (await adopt({issued:seconds(), paused})).data },
      revokeConsent:async consent => { seq++; revokedConsents.push(consent); return (await adopt({issued:seconds()})).data },
      bearer, boundBearer:(scopes, consent) => bearer(scopes, {consent, seed:'happytohelp', policy:{catalogue:currentDocument.catalogue,
        installation_id:installationId, seq, revision, document_sha256:createHash('sha256').update(canonical(currentDocument)).digest('hex')}})}
  } catch (error) {
    await app.close()
    throw error
  }
}

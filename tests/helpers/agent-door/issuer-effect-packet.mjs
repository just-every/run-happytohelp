import assert from 'node:assert/strict'
import {createHash, createPublicKey, verify} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'

const updateTool = 'happytohelp.conversations.update'
const draftTool = 'happytohelp.conversations.draft'
const seed = 'happytohelp'
const digest = data => createHash('sha256').update(data).digest('hex')

function signedClaims(jwt, typ, jwk) {
  assert.ok(!jwk.d, 'receiver packets must contain public verification keys')
  const pieces = jwt.split('.')
  assert.equal(pieces.length, 3)
  const [header, payload, signature] = pieces
  const meta = JSON.parse(Buffer.from(header, 'base64url'))
  assert.deepEqual([meta.alg, meta.typ, meta.kid], ['ES256', typ, jwk.kid])
  const key = createPublicKey({format:'jwk', key:jwk})
  assert.ok(verify('sha256', Buffer.from(header + '.' + payload), {key, dsaEncoding:'ieee-p1363'},
    Buffer.from(signature, 'base64url')), 'issuer packet signature mismatch')
  return JSON.parse(Buffer.from(payload, 'base64url'))
}

export async function readIssuerPacket(directory, supplements) {
  assert.ok(directory, 'Q7_HTH_ISSUER_PACKET must point to a private PR receiver packet')
  const json = async (name, base = directory) => JSON.parse(await readFile(join(base, name), 'utf8'))
  const [bundle, challenges, jwk, readback, extra, roster, bytes] = await Promise.all([
    json('access-handoff.json'), json('challenges.json'), json('public-jwk.json'), json('readback.json'),
    json(supplements ? 'retained.json' : 'extra.json', supplements), json('settings.json', supplements),
    readFile(new URL('../../fixtures/business-effect-policy.json', import.meta.url)),
  ])
  const target = bundle.targets.find(t => t.seed === seed)
  const stopped = bundle.stopped.find(t => t.seed === seed)
  const item = challenges.cases.find(c => c.seed === seed && c.scope === updateTool)
  const draft = extra.cases.find(c => c.seed === seed && c.scope === draftTool)
  const settings = roster.targets.find(t => t.seed === seed)
  assert.equal(challenges.kind, 'isolated-native-test-vectors')
  assert.equal(bundle.fixture, 'synthetic-network-edge')
  assert.equal(target.origin, 'https://happytohelp.seed.invalid')
  const envelope = signedClaims(target.policy, 'rer-agent-policy+jwt', jwk)
  const stop = signedClaims(stopped.policy, 'rer-agent-policy+jwt', jwk)
  assert.equal(stop.paused, true)
  assert.ok(stop.seq > envelope.seq && stop.revision_signature === envelope.revision_signature)
  const verified = signedClaims(envelope.revision_signature, 'rer-agent-policy-revision+jwt', jwk)
  const signedSettings = signedClaims(settings.jws, 'rer-business-settings+jwt', roster.publicJwk)
  assert.equal(verified.document_sha256, digest(bytes))
  assert.deepEqual(envelope.document, JSON.parse(bytes))
  const revisionDigest = digest(envelope.revision_signature)
  assert.equal(revisionDigest, digest(readback.read_policy_v2.revision.signature))
  assert.equal(revisionDigest, extra.revision_signature_sha256)
  assert.equal(revisionDigest, roster.revision_signature_sha256)
  const now = Math.floor(Date.now() / 1000)
  const current = record => {
    assert.equal(record.iss, readback.issuer)
    assert.equal(record.business, readback.business_id)
    assert.ok(record.iat <= now && now < record.exp, 'run at the retained fixture clock or generate a fresh PR packet')
  }
  for (const record of [envelope, stop, signedSettings]) current(record)
  assert.deepEqual([envelope.aud, envelope.sub, verified.confirmed_by], [target.origin, target.installation_id, readback.owner_id])
  assert.deepEqual([stop.aud, stop.sub, signedSettings.aud, signedSettings.sub, signedSettings.owner_id, signedSettings.rev],
    [target.origin, target.installation_id, target.origin, target.installation_id, readback.owner_id, settings.ack.rev])
  const grantFor = (vector, key, scope) => {
    const grant = signedClaims(vector.test_vector, 'at+jwt', key)
    const challenge = signedClaims(vector.challenge, 'rer-receiver-qualification+jwt', key)
    current(grant)
    current(challenge)
    for (const [name, value] of Object.entries(grant)) assert.deepEqual(challenge[name], value)
    assert.equal(challenge.qualification, 'synthetic-test-only')
    assert.equal(challenge.test_vector_sha256, digest(vector.test_vector))
    assert.equal(challenge.envelope_sha256, digest(target.policy))
    assert.equal(challenge.revision_signature_sha256, revisionDigest)
    assert.deepEqual([grant.scope, grant.seed, grant.sub, grant.aud, grant.email, grant.act.sub],
      [scope, target.seed, readback.owner_id, target.origin + '/mcp', signedSettings.email, readback.executor_id])
    assert.deepEqual(grant.policy, {catalogue:envelope.catalogue, installation_id:target.installation_id,
      seq:envelope.seq, revision:envelope.revision, document_sha256:verified.document_sha256})
    return grant
  }
  const grant = grantFor(item, jwk, updateTool)
  const supplemental = grantFor(draft, extra.publicJwk, draftTool)
  assert.equal(supplemental.consent, grant.consent)
  const policyKeys = Object.fromEntries([jwk, extra.publicJwk, roster.publicJwk].map(key => [key.kid, key]))
  return {envelope:target.policy, stop:stopped.policy, bearer:item.test_vector, draftBearer:draft.test_vector, settings,
    clock:Date.parse(readback.clock), installation:{issuer:readback.issuer, origin:target.origin, email:grant.email,
      business:readback.business_id, sub:readback.owner_id, installationId:target.installation_id, policyKeys},
    hashes:{test_vector_sha256:digest(item.test_vector), envelope_sha256:digest(target.policy),
      revision_signature_sha256:revisionDigest, challenge_sha256:digest(item.challenge), stop_sha256:digest(stopped.policy),
      draft_vector_sha256:digest(draft.test_vector), draft_challenge_sha256:digest(draft.challenge), settings_sha256:digest(settings.jws)},
    adoption:{seq:envelope.seq, revision:envelope.revision}, principal:grant.act.sub}
}

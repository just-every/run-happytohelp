import assert from 'node:assert/strict'
import {randomUUID, webcrypto} from 'node:crypto'
import {seconds, signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const prepare = 'happytohelp.drafts.prepare'
const context = 'happytohelp.drafts.context', write = 'happytohelp.drafts.write'

export async function installerContinuity(fixture, rpc, mcp, draft) {
  const {app, owner, native} = fixture
  const kid = randomUUID()
  const ring = await webcrypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign','verify'])
  await app.configure({RER_AGENT_INSTALLER_KEYS:JSON.stringify({[kid]:await webcrypto.subtle.exportKey('jwk', ring.publicKey)})})
  const mint = async (job, scopes, id = 'legacy-draft-agent') => {
    const iat = seconds()
    const request = await signJws(ring.privateKey, kid, 'rer-agent-installer-grant+jwt', {
      v:1, aud:app.origin + '/api/rer/agent-grants', job, scope:scopes.join(' '),
      agent:{id, name:'Synthetic installing specialist'}, expires_in:3600, iat, exp:iat + 60, jti:randomUUID(),
    })
    return app.call('/api/rer/agent-grants', {body:{request}})
  }
  const issue = async (job, scopes, id) => {
    const response = await mint(job, scopes, id)
    assert.equal(response.status, 201, response.data?.code)
    const grant = response.data.grant
    assert.deepEqual([grant.job, grant.scopes, grant.sponsor.id], [job, scopes, owner.userId])
    return grant
  }
  const old = await issue('support-drafts', [prepare])
  const specialist = await issue('support-specialist', [context, write], 'legacy-specialist')
  const discover = async (grant, uri) => {
    const response = await rpc('resources/read', {uri}, grant.token)
    assert.equal(response.status, 200, JSON.stringify(response.data))
    assert.equal(response.data.result?.resultType, 'complete', JSON.stringify(response.data))
    return JSON.parse(response.data.result.contents[0].text)
  }
  const fixedSignal = 'happytohelp://draft-jobs/next', specialistSignal = 'happytohelp://specialist-drafts/next'
  const question = 'Where can I get a copy of my invoice?'
  const ticket = await fixture.intake(question)
  const fixedPending = async () => {
    const found = await discover(old, fixedSignal)
    assert.ok(Object.hasOwn(found, 'pending'))
    assert.equal(Object.hasOwn(found, 'waiting'), false)
    return found.pending
  }
  const specialistWaiting = async () => {
    const found = await discover(specialist, specialistSignal)
    assert.deepEqual(found.waiting[0] ?? null, found.pending)
    return found.waiting
  }
  const contextFor = async key => {
    const found = await mcp(context, {wake_key:key}, specialist.token)
    assert.equal(found.status, 200, JSON.stringify(found.data))
    assert.ok(found.data.result?.structuredContent, JSON.stringify(found.data))
    return found.data.result.structuredContent.conversation
  }
  let targetKey
  return {
    async beforeAdoption() {
      await fixedPending()
      for (const {wake_key} of await specialistWaiting()) {
        if ((await contextFor(wake_key)).question === question) {
          targetKey = wake_key
          break
        }
      }
      assert.ok(targetKey, 'the specialist sees the intended conversation under the preceding policy')
    },
    async afterAdoption() {
      await fixedPending()
      const listed = await rpc('tools/list', {}, specialist.token)
      assert.equal(listed.status, 200, JSON.stringify(listed.data))
      assert.ok(listed.data.result.tools.some(tool => tool.name === write))
      assert.ok((await specialistWaiting()).some(item => item.wake_key === targetKey),
        'the same conversation wake remains visible after adoption')
      assert.equal((await contextFor(targetKey)).question, question)
      const content = 'Synthetic unsent answer from the installer specialist.'
      const args = {idempotency_key:targetKey, content}
      const saved = await mcp(write, args, specialist.token)
      assert.deepEqual(saved.data.result?.structuredContent, {persisted_draft_delta:1, delivery_delta:0})
      const receipt = JSON.parse(saved.headers.get('Rer-Execution-Receipt'))
      assert.deepEqual(receipt, {client_id:`installer-grant:${specialist.id}`,
        decision_id:saved.data.result._meta['com.runeditrun/decision'].id, persisted_draft_delta:1, delivery_delta:0})
      assert.deepEqual(JSON.parse((await mcp(write, args, specialist.token)).headers.get('Rer-Execution-Receipt')), receipt)
      assert.equal((await draft(ticket.id)).content, content)

      const fixedContent = 'Open Settings, choose Security, and select Reset password.'
      await native(`/api/management/projects/${owner.projectId}/macros`, {
        body:{title:'Password reset', content:fixedContent, scope:{visibility:'shared'}},
      })
      const fixed = await fixture.intake('How do I reset my password?')
      const wake = (await fixedPending())?.wake_key
      assert.ok(wake)
      const prepared = await mcp(prepare, {idempotency_key:wake}, old.token)
      assert.deepEqual(prepared.data.result?.structuredContent, {persisted_draft_delta:1, delivery_delta:0}, JSON.stringify(prepared.data))
      assert.equal((await draft(fixed.id)).content, fixedContent)
    },
    async stopped() {
      const read = await rpc('resources/read', {uri:specialistSignal}, specialist.token)
      assert.ok(read.status >= 400 || read.data.result?.isError, 'Stop must fence the installer even for discovery')
    },
  }
}

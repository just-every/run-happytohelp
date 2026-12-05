import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

/** Keep the unsent reply while discarding the old browser session's reservation. */
export async function seedPortableReplyEditor({origin, project, ticket, token, json}) {
  const content = 'I will check the billing date before sending the invoice.'
  const macros = `/api/management/projects/${project}/macros`
  const draftPath = `/api/dashboard/projects/${project}/conversations/${ticket}/macro-draft`
  const macro = (await json(macros, {title:'Invoice reply', content}, token)).data
  const current = await json('/api/conversations/' + ticket, undefined, token)
  const applied = await json(macros + '/' + macro.id + '/apply', {
    conversation_id:ticket, expected_ticket_version:current.ticket_version, version:macro.version, command_id:randomUUID(),
  }, token)
  assert.equal(applied.data.results[0].status, 'applied')
  const draft = (await json(draftPath, undefined, token)).data
  assert.equal(draft.content, content)

  const editorId = randomUUID()
  async function editor(method, credential) {
    const response = await fetch(origin + draftPath + '/editors/' + editorId, {
      method, headers:{Origin:origin, Authorization:'Bearer ' + credential},
    })
    assert.ok(response.ok)
    return response.json()
  }
  assert.deepEqual(await editor('PUT', token), {reserved:true})
  return {
    editorId,
    async verify(restoredToken) {
      const restored = (await json(draftPath, undefined, restoredToken)).data
      assert.equal(restored.content, draft.content)
      assert.equal(restored.usage_id, draft.usage_id)
      assert.deepEqual(await editor('DELETE', restoredToken), {released:false})
      assert.deepEqual(await editor('PUT', restoredToken), {reserved:true})
      assert.deepEqual(await editor('DELETE', restoredToken), {released:true})
    },
  }
}

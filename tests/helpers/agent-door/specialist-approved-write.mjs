import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {confirmNoDelivery} from './native-draft-fixtures.mjs'

const write = 'happytohelp.drafts.write'
const content = 'You can save a PDF copy of your invoice from Settings, then Documents. Choose the month you need.'

export async function approvedSpecialistWrite({app, project, ticket, native, person, mcp, grant, readOnlyGrant, key, sources, invalidSource}) {
  const args = {idempotency_key:key, content, sources}
  const call = (token, args) => mcp(app, token, 'tools/call', {name:write, arguments:args})
  const inbox = async () => (await native(`/api/dashboard/projects/${project}/conversations/${ticket}/macro-draft`)).data
  const approvals = async () => (await person('/agents/api/approvals')).data.approvals.map(item => item.id)
  await confirmNoDelivery(app, async () => {
    const before = await approvals()
    const denied = await call(readOnlyGrant, args)
    assert.equal(denied.status, 403)
    assert.equal(denied.data.error.data.code, 'insufficient_scope')

    const invalid = await call(grant.token, {...args, wake_key:key, idempotency_key:randomUUID(), sources:[...sources, invalidSource]})
    assert.equal(invalid.data.result?._meta?.['com.runeditrun/error']?.code, 'invalid_arguments', 'prose cannot be held as a source reference')
    assert.deepEqual(await approvals(), before)
    const held = await call(grant.token, args)
    assert.equal(held.data.result?.resultType, 'input_required', JSON.stringify(held.data))
    const id = held.data.result._meta['com.runeditrun/approval'].id
    const path = `/agents/api/approvals/${id}`
    const pending = (await person(path)).data.approval
    assert.deepEqual([pending.state, pending.tool, pending.prepared_by.agent.id, pending.prepared_by.for.id],
      ['pending', write, grant.agent.id, grant.sponsor.id])
    assert.ok(pending.summary.items.includes(content), 'the sponsor sees the exact words awaiting approval')
    const body = {revision:pending.revision, summary_sha256:pending.summary_sha256, yes:pending.yes}
    const selfApproval = await app.call(`${path}/approve`, {token:grant.token, headers:{Origin:app.origin}, body})
    assert.equal(selfApproval.status, 403, 'the agent cannot approve its own draft')
    assert.equal((await person(path)).data.approval.state, 'pending')
    assert.equal(await inbox(), null, 'a held write leaves the Inbox reply box empty')

    const approve = async () => (await person(`${path}/approve`, {body})).data.approval
    const executed = await approve()
    assert.equal(executed.state, 'executed', executed.code)
    const draft = await inbox()
    assert.deepEqual([draft?.content, draft?.reply_type, draft?.prepared_by_job], [content, 'public', true])
    assert.ok(draft.usage_id)
    const collect = async () => {
      const {data, headers} = await call(grant.token, args)
      assert.deepEqual(data.result?.structuredContent, {persisted_draft_delta:1, delivery_delta:0})
      const receipt = data.result._meta['com.runeditrun/receipt']
      assert.deepEqual([receipt.approval_id, receipt.approved_by], [id, [grant.sponsor.id]])
      assert.ok(receipt.id)
      const installer = JSON.parse(headers.get('Rer-Execution-Receipt'))
      assert.deepEqual([installer.client_id, installer.persisted_draft_delta, installer.delivery_delta],
        [`installer-grant:${grant.id}`, 1, 0])
      assert.ok(installer.decision_id)
      return {id:receipt.id, installer}
    }
    const receipt = await collect()
    assert.equal((await approve()).state, 'executed')
    assert.deepEqual(await collect(), receipt, 'retry returns the original approval and installer receipts')
    assert.deepEqual(await inbox(), draft)
    assert.deepEqual(await app.sql('SELECT actor_id,draft_id FROM macro_drafts WHERE project_id=? AND conversation_id=?', project, ticket),
      [{actor_id:grant.sponsor.id, draft_id:draft.usage_id}])
    const operations = await app.sql(`SELECT agent_id,sponsor_id,json_extract(result_json,'$.draft_id') AS draft_id,
      json_extract(result_json,'$.sources') AS sources FROM h2h_agent_operations WHERE project_id=? AND target_id=? AND tool=?`, project, ticket, write)
    assert.deepEqual(operations, [{agent_id:grant.agent.id, sponsor_id:grant.sponsor.id, draft_id:draft.usage_id, sources:JSON.stringify(sources)}])
  })
}

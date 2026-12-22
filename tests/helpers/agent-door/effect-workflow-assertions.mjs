import assert from 'node:assert/strict'
import {noticeBody, updateTool} from './effect-workflow-fixture.mjs'

export function resultOf(response) {
  assert.equal(response.status, 200)
  const result = response.data.result
  assert.ok(result, response.data.error?.message)
  assert.ok(!result.isError, result._meta?.['com.runeditrun/error']?.code)
  return result
}

export function errorCode(response) {
  return response.data.result?._meta?.['com.runeditrun/error']?.code ?? response.data.error?.data?.code ?? response.data.code
}

export function workflowAssertions(f) {
  const {nativePage, approver} = f
  const callUpdate = args => f.mcp(updateTool, args)
  const decision = result => result._meta['com.runeditrun/decision']
  const hold = async ticket => {
    const held = resultOf(await callUpdate(ticket.args))
    assert.equal(held.resultType, 'input_required')
    assert.deepEqual(decision(held).classes.map(item => item.class).sort(), ['customer-send', 'own-tool-work'])
    const id = held._meta['com.runeditrun/approval'].id
    const repeated = resultOf(await callUpdate(ticket.args))
    assert.equal(repeated._meta['com.runeditrun/approval']?.id, id, 'replay reuses the existing native decision')
    const path = '/agents/api/approvals/' + id
    const {data:{approval:view}, status} = await nativePage(path)
    assert.equal(status, 200)
    assert.deepEqual(view.approvers, [approver])
    const intended = ticket.recipients ?? [ticket.from]
    assert.deepEqual([...view.summary.recipients].sort(), [...intended].sort())
    assert.equal(decision(held).classes.find(item => item.class === 'customer-send').facts.measure, intended.length)
    assert.ok(JSON.stringify(view.summary).includes(noticeBody), 'the owner sees the proposed notice')
    assert.equal((await f.readTicket(ticket.id)).priority, 'normal')
    assert.deepEqual(await f.runs(ticket.id), [])
    return {path, body:{revision:view.revision, summary_sha256:view.summary_sha256, yes:view.yes}}
  }
  const answer = (review, cookie, verb = 'approve') => nativePage(review.path + '/' + verb, review.body, cookie)
  const approve = async ticket => {
    const review = await hold(ticket)
    const yes = await answer(review)
    assert.equal(yes.data.approval?.state, 'executed', yes.data.approval?.code ?? yes.data.code)
    assert.deepEqual(yes.data.approval.approvals.map(mark => mark.person), [f.owner.userId])
    const updated = await f.readTicket(ticket.id)
    assert.equal(updated.priority, 'high')
    assert.ok(updated.history.some(event => event.source === 'api' && event.changes.priority?.to === 'high'))
    assert.equal((await f.runs(ticket.id)).length, 1, 'approved update queued exactly one native run')
    return review
  }
  return {callUpdate, decision, hold, answer, approve}
}

import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {effectWorkflowFixture} from './effect-workflow-fixture.mjs'
import {errorCode, resultOf} from './effect-workflow-assertions.mjs'

export const replyTool = 'happytohelp.conversations.reply'
export const publishTool = 'happytohelp.articles.publish'
const scopes = [replyTool, publishTool, 'happytohelp.conversations.read', 'happytohelp.articles.read']

// Under ChargeDesk's reviewed /2 policy a reply or a publication is one
// customer-send plan. It waits for the owner's answer, and only his yes sends it.
export async function customerSendJourney() {
  const f = await effectWorkflowFixture()
  const {app, nativePage, deliveries, owner, context} = f
  const project = owner.projectId
  let bearer = await f.scopedBearer(scopes)
  const call = (name, args) => f.mcp(name, args, bearer)
  const decision = result => result._meta['com.runeditrun/decision']
  const pending = async () => (await app.first("SELECT count(*) n FROM agent_door_approvals WHERE state='pending'")).n
  const sent = text => deliveries.filter(send => send.text?.includes(text))
  const messages = async id => (await f.native('/api/conversations/' + id + '/messages')).messages.length
  const publicPage = slug => app.call(`/api/knowledge/public/${project}/articles/${slug}`)
  const settle = async () => { await app.drainJobs(); await app.scheduled() }
  const replyArgs = async (ticket, content) => {
    const row = await f.readTicket(ticket.id)
    return {id:ticket.id, content, revision:row.revision, last_message_id:row.last_message_id, idempotency_key:randomUUID()}
  }
  const article = async slug => {
    const content = 'Open Orders to see the expected ship date for ' + slug + '.'
    const {id} = await f.native(`/api/knowledge/${project}/articles`, {body:{title:'Shipping ' + slug, slug, content, status:'draft'}})
    const {source_revision} = await app.first('SELECT source_revision FROM knowledge_articles WHERE id=?', id)
    return {slug, content, args:{id, source_revision, idempotency_key:randomUUID()}}
  }
  // One whole ask: the full words and every recipient, before anything is sent.
  const ask = async (name, args, words, recipients) => {
    const before = await pending()
    const held = resultOf(await call(name, args))
    assert.equal(held.resultType, 'input_required')
    assert.deepEqual(decision(held).classes.map(item => item.class).sort(), ['customer-send', 'own-tool-work'])
    assert.equal(decision(held).classes.find(item => item.class === 'customer-send').do, 'approval')
    assert.equal(await pending(), before + 1, 'exactly one pending ask')
    const id = held._meta['com.runeditrun/approval'].id
    assert.equal(resultOf(await call(name, args))._meta['com.runeditrun/approval']?.id, id, 'a replay reuses the same ask')
    assert.equal(await pending(), before + 1)
    const path = '/agents/api/approvals/' + id
    const {data:{approval:view}} = await nativePage(path)
    assert.deepEqual(view.approvers, [f.approver])
    assert.ok(view.summary.items.includes(words), 'the owner sees the exact words')
    if (recipients) assert.deepEqual(view.summary.recipients, recipients)
    return {id, path, measure:decision(held).classes.find(item => item.class === 'customer-send').facts.measure,
      body:{revision:view.revision, summary_sha256:view.summary_sha256}}
  }
  const answer = (held, verb = 'approve') => nativePage(held.path + '/' + verb, held.body, f.ownerCookie)
  const receipt = {}
  try {
    const adopted = f.adoption.door.effects.surfaces
    for (const surface of [replyTool + '.customer', publishTool + '.public']) assert.ok(adopted.includes(surface), surface)
    const [first, second, stopped] = [await f.emailTicket('first-reply'), await f.emailTicket('second-reply'), await f.emailTicket('stopped-reply')]
    await f.settleEvents()
    assert.equal(deliveries.length, 0)

    // First reply: held for the owner, nothing sent or written.
    const words = 'Your order ships on Monday.'
    const firstArgs = await replyArgs(first, words)
    const beforeMessages = await messages(first.id)
    const firstAsk = await ask(replyTool, firstArgs, words, [first.from])
    await settle()
    assert.equal(sent(words).length, 0, 'nothing reaches the customer before the yes')
    assert.equal(await messages(first.id), beforeMessages)
    const yes = await answer(firstAsk)
    assert.equal(yes.data.approval?.state, 'executed', yes.data.approval?.code ?? yes.data.code)
    await settle()
    assert.equal(sent(words).length, 1)
    assert.deepEqual(sent(words)[0].to, [first.from])
    assert.equal(await messages(first.id), beforeMessages + 1)
    const replayed = resultOf(await call(replyTool, firstArgs))
    assert.ok(replayed.structuredContent.message.id)
    await settle()
    assert.equal(sent(words).length, 1, 'the approved reply sends once')

    // Second reply of the same kind: Base decides each call against the policy, so it asks again.
    const againWords = 'Your refund is on its way.'
    const againAsk = await ask(replyTool, await replyArgs(second, againWords), againWords, [second.from])
    assert.notEqual(againAsk.id, firstAsk.id)
    assert.equal((await answer(againAsk, 'reject')).data.approval.state, 'rejected')
    await settle()
    assert.equal(sent(againWords).length, 0, 'a rejected reply is never sent')

    // Publication: held, then public once.
    const page = await article('shipping-dates')
    const pageAsk = await ask(publishTool, page.args, page.content)
    assert.equal((await publicPage(page.slug)).status, 404)
    assert.equal((await answer(pageAsk)).data.approval?.state, 'executed')
    assert.equal((await publicPage(page.slug)).status, 200)

    // Stop after the ask and before the yes: the yes cannot send, and a paused policy holds every effect.
    const stoppedWords = 'We have paused your account.'
    const stoppedAsk = await ask(replyTool, await replyArgs(stopped, stoppedWords), stoppedWords, [stopped.from])
    const paused = await f.setEffectPaused(true)
    const late = await answer(stoppedAsk)
    assert.notEqual(late.data.approval?.state, 'executed')
    bearer = await f.scopedBearer(scopes, undefined, paused)
    const whilePaused = await call(replyTool, await replyArgs(stopped, stoppedWords))
    await settle()
    assert.equal(sent(stoppedWords).length, 0)
    await f.setEffectPaused(false)

    // A policy that is not the reviewed document serves no surface, so Base holds every effect.
    const reviewed = JSON.parse(JSON.stringify(f.adoption.door.effects))
    const document = (await import('../../fixtures/business-effect-policy.json', {with:{type:'json'}})).default
    const blocked = {...document, rules:document.rules.map(rule => rule.class === 'customer-send'
      ? {id:'block-customer-send', class:'customer-send', do:'blocked'} : rule)}
    const unreviewed = await f.advanceRevision(blocked)
    assert.deepEqual(unreviewed.door.effects.surfaces, [])
    bearer = await f.scopedBearer(scopes, undefined, unreviewed)
    const blockedReply = await call(replyTool, await replyArgs(stopped, stoppedWords))

    // Back on the reviewed document, a revoked consent ends the bearer.
    const restored = await f.advanceRevision(document)
    assert.ok(restored.door.effects.surfaces.includes(replyTool + '.customer'))
    const revoked = await f.revokeConsent(context.consent)
    bearer = await f.scopedBearer(scopes, undefined, revoked)
    const revokedReply = await call(replyTool, await replyArgs(stopped, stoppedWords))
    await settle()
    assert.equal(sent(stoppedWords).length, 0)
    assert.equal(deliveries.length, 1, 'one approved reply is the only customer email')
    f.checkNetwork()

    Object.assign(receipt, {reviewedDigest:reviewed.document_sha256, firstAsk:{measure:firstAsk.measure, recipients:[first.from]},
      firstSent:1, secondReplyAskedAgain:againAsk.id !== firstAsk.id, rejectedSent:0, publication:{heldStatus:404, approvedStatus:200},
      stopBeforeYes:late.data.approval?.state ?? late.status, whilePaused:errorCode(whilePaused),
      unreviewedPolicy:errorCode(blockedReply), revokedConsent:[revokedReply.status, errorCode(revokedReply)], customerEmails:deliveries.length})
    console.log('HTH_CUSTOMER_SEND_RECEIPT ' + JSON.stringify(receipt))
    assert.equal(errorCode(whilePaused), 'effect_principal_unavailable')
    assert.equal(errorCode(blockedReply), 'effect_principal_unavailable')
    assert.equal(revokedReply.status, 401)
  } finally {
    await app.close()
  }
}

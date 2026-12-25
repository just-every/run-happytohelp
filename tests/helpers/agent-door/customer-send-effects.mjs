import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {effectWorkflowFixture} from './effect-workflow-fixture.mjs'
import {errorCode, resultOf} from './effect-workflow-assertions.mjs'

export const replyTool = 'happytohelp.conversations.reply'
export const publishTool = 'happytohelp.articles.publish'
const startTool = 'happytohelp.conversations.start'
const integrations = 'happytohelp.integrations.read'
const scopes = [replyTool, startTool, publishTool, integrations, 'happytohelp.conversations.read', 'happytohelp.articles.read']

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
    return {id:ticket.id, content, revision:row.revision, last_message_id:row.last_message_id, money:'none', idempotency_key:randomUUID()}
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
    assert.ok(view.summary.items.some(item => item.includes(words)), 'the owner sees the exact words')
    if (recipients) assert.deepEqual(view.summary.recipients, recipients)
    return {id, path, covers:held._meta['com.happytohelp/approval'].covers, measure:decision(held).classes.find(item => item.class === 'customer-send').facts.measure,
      body:{revision:view.revision, summary_sha256:view.summary_sha256, yes:view.yes}}
  }
  const answer = (held, verb = 'approve') => nativePage(held.path + '/' + verb, held.body, f.ownerCookie)
  const receipt = {}
  try {
    const adopted = f.adoption.door.effects.surfaces
    for (const surface of [replyTool + '.customer', startTool + '.customer',publishTool + '.public']) assert.ok(adopted.includes(surface), surface)
    const [first, second, stopped] = [await f.emailTicket('first-reply'), await f.emailTicket('second-reply'), await f.emailTicket('stopped-reply')]
    await f.settleEvents()
    assert.equal(deliveries.length, 0)

    // First reply: held for the owner, nothing sent or written. The ask says his yes covers replies from now on.
    const words = 'Your order ships on Monday.'
    const firstArgs = await replyArgs(first, words)
    const beforeMessages = await messages(first.id)
    const permission = async () => resultOf(await call(integrations, {})).structuredContent.replies.state
    assert.equal(await permission(), 'first_reply_asks')
    const firstAsk = await ask(replyTool, firstArgs, words, [first.from])
    assert.match(firstAsk.covers, /later replies/, 'the agent hears what the yes covers too')
    const askPage = await (await app.request(firstAsk.path.replace('/api', ''), {headers:{Cookie:f.ownerCookie}, raw:true})).text()
    assert.ok(askPage.includes('data-approval-standing'), 'the first ask says what his yes means')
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
    const standing = async surface => (await app.first(`SELECT id FROM agent_door_standing_approvals WHERE surface=? AND revoked_at IS NULL`, surface))?.id
    const replies = await standing(replyTool + '.customer')
    assert.ok(replies, 'his yes stands for replies to customers')
    assert.equal(await permission(), 'allowed')

    // Second reply of the same kind: it sends once under his standing yes, with no new ask.
    const againWords = 'Your parcel is on its way.'
    const againArgs = await replyArgs(second, againWords)
    const before = await pending()
    const again = resultOf(await call(replyTool, againArgs))
    assert.equal(again.isError, false, JSON.stringify(again))
    assert.equal(again._meta['com.runeditrun/receipt'].standing_approval, replies)
    assert.equal(await pending(), before, 'no new ask')
    resultOf(await call(replyTool, againArgs))
    await settle()
    assert.equal(sent(againWords).length, 1, 'the second reply sends once')
    assert.deepEqual(sent(againWords)[0].to, [second.from])

    // A reply the agent marks waits for a yes of its own, beside the standing one, which stays as it was.
    const markedWords = 'We refund 34 pounds today.'
    const markedArgs = {...await replyArgs(second, markedWords), ask_owner:'Refunds 34 pounds after the return window.'}
    const markedAsk = await ask(replyTool, markedArgs, markedWords, [second.from])
    assert.equal(markedAsk.body.yes, 'once')
    await settle()
    assert.equal(sent(markedWords).length, 0)
    // The customer writes again before he answers: the request stays the same, and his yes counts for the ticket he is shown.
    await app.ok('/api/integrations/email/inbound', {token:'synthetic-inbound', body:{from:second.from, to:'intake@desk.example.test',
      messageId:'<' + randomUUID() + '@requester.example.test>', subject:'Re: Synthetic request', text:'Any news?', conversationId:second.id}})
    assert.equal(resultOf(await call(replyTool, markedArgs))._meta['com.runeditrun/approval']?.id, markedAsk.id)
    const moved = await answer(markedAsk)
    assert.deepEqual([moved.status, moved.data.approval.ticket_since.messages.map(message => message.text)], [409, ['Any news?']])
    markedAsk.body.seen = moved.data.approval.ticket_since.seen
    markedAsk.body.again_from = moved.data.approval.returned.again_from
    assert.equal((await answer(markedAsk)).data.approval?.state, 'executed')
    assert.equal(resultOf(await call(replyTool, markedArgs))._meta['com.runeditrun/receipt'].approval_id, markedAsk.id)
    await settle()
    assert.equal(sent(markedWords).length, 1)
    assert.equal(await standing(replyTool + '.customer'), replies)

    // Publication is its own kind: it still asks, then his yes covers articles.
    const page = await article('shipping-dates')
    const pageAsk = await ask(publishTool, page.args, page.content)
    assert.equal((await publicPage(page.slug)).status, 404)
    assert.equal((await answer(pageAsk)).data.approval?.state, 'executed')
    assert.equal((await publicPage(page.slug)).status, 200)
    assert.ok(await standing(publishTool + '.public'))

    // Writing first asks every time: his yes covers these words and people, and stands for nothing after them.
    const person = (await f.native('/api/conversations/' + first.id)).contact_id
    for (const [index, words] of ['Your class moved to Friday.', 'Bring a coat on Friday.'].entries()) {
      const args = {people:[person], subject:'Your class', content:words, idempotency_key:randomUUID()}
      const startAsk = await ask(startTool, args, words, [first.from])
      assert.equal(startAsk.measure, 1)
      await settle()
      assert.equal(sent(words).length, 0)
      assert.equal((await answer(startAsk, index ? 'reject' : 'approve')).data.approval?.state, index ? 'rejected' : 'executed')
      if (!index) assert.equal(resultOf(await call(startTool, args)).structuredContent.started[0].id, person)
      await settle()
      assert.deepEqual(sent(words).map(send => send.to), index ? [] : [[first.from]])
    }

    // Stop holds every send while his standing yes stays for when he resumes.
    const pausedWords = 'We will write again after the pause.'
    const pausedBearer = await f.scopedBearer(scopes, undefined, await f.setEffectPaused(true))
    const whileStopped = await f.mcp(replyTool, await replyArgs(second, pausedWords), pausedBearer)
    await settle()
    assert.equal(sent(pausedWords).length, 0)
    bearer = await f.scopedBearer(scopes, undefined, await f.setEffectPaused(false))
    assert.equal(await standing(replyTool + '.customer'), replies)

    // Take-back racing a send: the message commit asserts the standing yes, so nothing is half-sent.
    const racedWords = 'This reply loses the race with the take-back.'
    const raced = await f.mcp(replyTool, await replyArgs(second, racedWords), bearer, {
      'x-test-statement':'INSERT INTO messages',
      'x-test-before-statement':`UPDATE agent_door_standing_approvals SET revoked_at='2026-12-18T00:00:00.000Z',revoked_by='race' WHERE id='${replies}'`,
    })
    await settle()
    assert.equal(sent(racedWords).length, 0, 'a take-back during the send refuses the whole send')
    assert.equal(await standing(replyTool + '.customer'), undefined)

    // After the take-back, replies ask again; a rejected one is never sent.
    const thirdWords = 'Your replacement is on its way.'
    const thirdAsk = await ask(replyTool, await replyArgs(second, thirdWords), thirdWords, [second.from])
    assert.equal((await answer(thirdAsk, 'reject')).data.approval.state, 'rejected')
    await settle()
    assert.equal(sent(thirdWords).length, 0, 'a rejected reply is never sent')

    // Take-back is one act on the owner's own page for the article kind too.
    const articles = await standing(publishTool + '.public')
    const takeBack = await nativePage('/agents/api/standing/' + articles + '/take-back', {})
    assert.ok(takeBack.data.standing.revoked_at, JSON.stringify(takeBack.data))
    const nextPage = await article('returns')
    await ask(publishTool, nextPage.args, nextPage.content)
    assert.equal((await publicPage(nextPage.slug)).status, 404)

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

    // Pause can come without the rules. It holds the agents and the built-in assistant, and leaves the rules here as they are.
    const assistant = async () => (await f.native(`/api/management/projects/${f.owner.projectId}/ai`)).data.ai_reply_mode
    const rules = async () => (await f.app.sql("SELECT json_extract(envelope,'$.paused') AS paused,json_extract(envelope,'$.document') AS document FROM agent_door_state WHERE id=1"))[0]
    const chosen = await assistant(), {document:inForce} = await rules()
    assert.notEqual(chosen, 'off'); assert.ok(inForce)
    assert.equal((await f.pauseAlone()).status, 409)
    assert.deepEqual([await assistant(), await rules()], ['off', {paused:1, document:inForce}])
    await f.setEffectPaused(false)
    assert.equal(await assistant(), chosen)

    // A policy that is not the reviewed document serves no surface, so Base holds every effect.
    const reviewed = JSON.parse(JSON.stringify(f.adoption.door.effects))
    const document = (await import('../../fixtures/business-effect-policy.json', {with:{type:'json'}})).default
    const blocked = {...document, rules:document.rules.map(rule => rule.class === 'customer-send'
      ? {id:'block-customer-send', class:'customer-send', do:'blocked'} : rule)}
    const unreviewed = await f.advanceRevision(blocked)
    assert.deepEqual(unreviewed.door.effects.surfaces, [])
    bearer = await f.scopedBearer(scopes, undefined, unreviewed)
    const blockedReply = await call(replyTool, await replyArgs(stopped, stoppedWords))
    // A company policy that caps customer sends keeps its cap: it is not the reviewed document, so nothing is sent at all.
    const capped = await f.advanceRevision({...document, rules:document.rules.map(rule => rule.class === 'customer-send' ? {...rule, max_per_day:20} : rule)})
    assert.deepEqual(capped.door.effects.surfaces, [])
    bearer = await f.scopedBearer(scopes, undefined, capped)
    const cappedReply = await call(replyTool, await replyArgs(stopped, stoppedWords))

    // Back on the reviewed document, a revoked consent ends the bearer.
    const restored = await f.advanceRevision(document)
    assert.ok(restored.door.effects.surfaces.includes(replyTool + '.customer'))
    const revoked = await f.revokeConsent(context.consent)
    bearer = await f.scopedBearer(scopes, undefined, revoked)
    const revokedReply = await call(replyTool, await replyArgs(stopped, stoppedWords))
    await settle()
    assert.equal(sent(stoppedWords).length, 0)
    assert.equal(deliveries.length, 4, 'the approved reply, the standing reply, the approved marked reply and the approved first message are the only customer emails')
    f.checkNetwork()

    Object.assign(receipt, {reviewedDigest:reviewed.document_sha256, firstAsk:{measure:firstAsk.measure, recipients:[first.from]},
      firstSent:1, secondReplySentUnderStanding:sent(againWords).length, secondReplyNewAsk:false, standingReceipt:again._meta['com.runeditrun/receipt'].standing_approval === replies,
      whileStopped:errorCode(whileStopped), racedTakeBack:errorCode(raced), afterTakeBackAsked:!!thirdAsk.id, rejectedSent:0,
      publication:{heldStatus:404, approvedStatus:200, afterTakeBackHeld:404},
      stopBeforeYes:late.data.approval?.state ?? late.status, whilePaused:errorCode(whilePaused),
      unreviewedPolicy:errorCode(blockedReply), cappedPolicy:errorCode(cappedReply), revokedConsent:[revokedReply.status, errorCode(revokedReply)], customerEmails:deliveries.length})
    console.log('HTH_CUSTOMER_SEND_RECEIPT ' + JSON.stringify(receipt))
    assert.equal(errorCode(whilePaused), 'effect_principal_unavailable')
    assert.equal(errorCode(blockedReply), 'effect_principal_unavailable')
    assert.equal(errorCode(cappedReply), 'effect_principal_unavailable')
    assert.equal(errorCode(whileStopped), 'effect_principal_unavailable')
    assert.equal(errorCode(raced), 'standing_approval_withdrawn')
    assert.equal(revokedReply.status, 401)
  } finally {
    await app.close()
  }
}

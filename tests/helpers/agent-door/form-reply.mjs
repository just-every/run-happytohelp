import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {effectWorkflowFixture} from './effect-workflow-fixture.mjs'
import {errorCode, resultOf} from './effect-workflow-assertions.mjs'
import {replyTool} from './customer-send-effects.mjs'

const inbox = 'intake@desk.example.test'

// Another tool hands over its contact form through the workspace API. The
// agent answers it under the owner's approval, and the customer's own answer
// comes back to the same ticket. The typed address proves nothing until then.
export async function formReplyJourney() {
  const f = await effectWorkflowFixture()
  const {app, native, owner, deliveries, nativePage} = f
  const management = '/api/management/projects/' + owner.projectId
  let bearer = await f.scopedBearer([replyTool])
  const settle = async () => { await app.drainJobs(); await app.scheduled() }
  const sent = text => deliveries.filter(mail => mail.text?.includes(text))
  const args = async (id, content) => {
    const row = await f.readTicket(id)
    return {id, content, revision:row.revision, last_message_id:row.last_message_id, idempotency_key:randomUUID()}
  }
  const reply = async (id, content) => f.mcp(replyTool, await args(id, content), bearer)
  const mail = (from, to, text) => app.ok('/api/integrations/email/inbound', {token:'synthetic-inbound',
    body:{from, to, text, subject:'Order question', messageId:randomUUID()}})
  // The away notice depends on the hour, so only what people wrote counts.
  const transcript = async id => (await native('/api/conversations/' + id + '/messages')).messages.filter(message => message.actor_role !== 'system')
  try {
    const {token} = await native(management + '/connections/tokens', {body:{name:'Contact form', source_product:'website',
      scopes:['conversations:create', 'conversations:read']}})
    const submit = (ref, requester, body = 'Please help with my order.') => app.call('/api/v1/conversations', {token,
      headers:{'Idempotency-Key':ref}, body:{requester, subject:'Form request ' + ref, body, source_ref:{product:'website', ref}}})
    const form = async (...input) => {
      const {status, data} = await submit(...input)
      assert.equal(status, 201, JSON.stringify(data))
      return data.data
    }
    const from = 'form-customer@requester.example.test'
    // Somebody else typed the same address earlier. Nothing below may show it.
    const stranger = await form('stranger', {email:from}, 'Private repair note from another person.')
    const ticket = await form('order', {email:from, name:'Form customer'})
    await f.settleEvents()
    assert.equal(deliveries.length, 0)

    const words = 'Your order ships on Monday.', first = await args(ticket.id, words)
    const held = resultOf(await f.mcp(replyTool, first, bearer))
    assert.equal(held.resultType, 'input_required')
    const page = '/agents/api/approvals/' + held._meta['com.runeditrun/approval'].id
    const {data:{approval:view}} = await nativePage(page)
    assert.deepEqual(view.summary.recipients, [from])
    assert.ok(view.summary.items.includes(words))
    await settle()
    assert.equal(sent(words).length, 0, 'nothing is sent before the owner agrees')
    const yes = await nativePage(page + '/approve', {revision:view.revision, summary_sha256:view.summary_sha256})
    assert.equal(yes.data.approval?.state, 'executed', JSON.stringify(yes.data))
    await settle()
    const [opening, ...repeats] = sent(words)
    assert.ok(opening)
    assert.equal(repeats.length, 0)
    assert.deepEqual(opening.to, [from])
    assert.ok(!JSON.stringify(opening).includes('Form request'), 'an unproven address is not shown what was typed in the form')
    assert.equal((await transcript(ticket.id)).length, 2)

    // Fresh mail from the real mailbox joins neither form, even though both name it.
    const fresh = await mail(from, inbox, 'A separate question about my invoice.')
    assert.ok(![stranger.id, ticket.id].includes(fresh.conversationId), 'a typed address does not claim the mailbox owner’s mail')

    // Answering the reply address does prove it, for the ticket it was issued to.
    const back = await mail(from, opening.reply_to, 'Monday works, thank you.')
    assert.equal(back.conversationId, ticket.id)
    assert.equal((await transcript(ticket.id)).at(-1).content, 'Monday works, thank you.')
    assert.equal((await transcript(stranger.id)).length, 1)
    const again = 'We will confirm the courier.'
    assert.equal(resultOf(await reply(ticket.id, again)).isError, false, 'the owner’s standing yes covers the next reply')
    await settle()
    assert.equal(sent(again).length, 1)
    assert.ok(sent(again)[0].subject.includes('Form request order'))
    // Two proven contacts now hold this mailbox. Its next form is still accepted.
    await form('later', {email:from})

    // The sending tool finds its ticket by its own reference and can hand on a link.
    const {data:rows} = await app.ok('/api/v1/conversations', {token})
    const row = rows.find(row => row.source_ref?.ref === 'order')
    assert.equal(row.id, ticket.id)
    assert.equal(row.url, ticket.url)
    assert.equal(new URL(ticket.url).pathname, `/projects/${owner.projectId}/conversations/${ticket.id}`)
    assert.equal((await app.ok('/api/v1/conversations/' + ticket.id, {token})).data.url, ticket.url)

    // Each case that cannot reach the customer says which, and commits nothing.
    const refused = async (id, code, reason) => {
      const before = (await transcript(id)).length, mails = deliveries.length
      const response = await reply(id, 'This cannot be sent.')
      await settle()
      const error = response.data.result?._meta?.['com.runeditrun/error']
      assert.equal(error?.code, code, JSON.stringify(response.data))
      assert.equal(error.reason, reason)
      assert.ok(error.detail && error.next)
      assert.equal((await transcript(id)).length, before)
      assert.equal(deliveries.length, mails)
    }
    const silent = await form('no-address', {external_id:'visitor-1'})
    await refused(silent.id, 'recipient_unavailable', 'no_email_address')
    const optedOut = await form('opted-out', {email:'opted-out@requester.example.test'})
    await app.db.prepare(`UPDATE contacts SET metadata_json=json_set(metadata_json,'$.portal_notification_emails',0)
      WHERE id=(SELECT contact_id FROM conversations WHERE id=?)`).bind(optedOut.id).run()
    await refused(optedOut.id, 'recipient_unavailable', 'opted_out')
    const waiting = await form('waiting', {email:'waiting@requester.example.test'})
    await app.db.prepare("UPDATE conversations SET channel='sms' WHERE id=?").bind(waiting.id).run()
    await refused(waiting.id, 'reply_channel_unsupported', 'channel_replies_itself')
    await app.db.prepare("UPDATE conversations SET channel='api:website' WHERE id=?").bind(waiting.id).run()
    const settings = enabled => native(management + '/email-settings', {method:'PUT', body:{from_name:'Support',
      from_address:'support@desk.example.test', inbound_address:inbox, is_enabled:enabled}})
    await settings(false)
    await refused(waiting.id, 'reply_mail_unavailable', 'workspace_mail_off')
    await settings(true)
    await app.configure({EMAIL_API_KEY:undefined})
    await refused(waiting.id, 'reply_mail_unavailable', 'mail_not_configured')
    await app.configure({EMAIL_API_KEY:'synthetic-workflow-edge', INBOUND_EMAIL_TOKEN:undefined})
    await refused(waiting.id, 'reply_mail_unavailable', 'replies_not_received')
    await app.configure({INBOUND_EMAIL_TOKEN:'synthetic-inbound'})

    // Stop holds a form reply as it holds any other.
    const before = deliveries.length
    bearer = await f.scopedBearer([replyTool], undefined, await f.setEffectPaused(true))
    assert.equal(errorCode(await reply(waiting.id, 'Sent after Stop.')), 'effect_principal_unavailable')
    await settle()
    assert.equal(deliveries.length, before)
    f.checkNetwork()
  } finally {
    await app.close()
  }
}

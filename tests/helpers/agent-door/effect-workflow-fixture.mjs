import assert from 'node:assert/strict'
import {createHash, randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import initializeReviewer from './initialize-reviewer.mjs'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'
import {accessToken} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {legacyContinuity} from './effect-workflow-continuity.mjs'

export const updateTool = 'happytohelp.conversations.update'
export const draftTool = 'happytohelp.conversations.draft'
export const noticeBody = 'Your support request is ready for review.'
const sender = 'support@desk.example.test', inbox = 'intake@desk.example.test'

export async function effectWorkflowFixture(packet, {enroll, legacy = false} = {}) {
  const bytes = await readFile(new URL('../../fixtures/business-effect-policy.json', import.meta.url))
  const document = JSON.parse(bytes)
  const approver = document.rules.find(rule => rule.class === 'customer-send').approver[0]
  const deliveries = []
  const fixture = await sponsorBindingFixture({sub:approver.slice('person:'.length), ...packet?.installation,
    outbound:async request => {
      if (request.url.startsWith('https://cloudflare-dns.com/dns-query?')) {
        return Response.json({Status:0, Answer:[{type:15, data:'10 mx.desk.example.test.'}]})
      }
      assert.equal(request.url, 'https://api.resend.com/emails')
      deliveries.push(await request.json())
      return Response.json({id:'synthetic-delivery-' + deliveries.length})
    },
  })
  const {app, native, owner, context} = fixture
  try {
    const management = '/api/management/projects/' + owner.projectId
    const dashboard = '/api/dashboard/projects/' + owner.projectId
    const rules = dashboard + '/workflow-rules'
    const ownerCookie = 'h2h_session=' + owner.token
    const guest = await initializeReviewer({origin:app.origin, email:'reviewer@desk.example.test',
      owner:{cookie:ownerCookie}, request:(url, init) => app.request(new URL(url).pathname, {...init, raw:true})})
    const reviewerCookie = guest.headers.getSetCookie().map(value => value.split(';', 1)[0]).join('; ')
    const signBearer = (receipt, scopes = [updateTool, draftTool, 'happytohelp.conversations.read'], receiver) => accessToken(context,
      {scope:scopes.join(' '), seed:'happytohelp',
      policy:{...(receiver && {receiver}), catalogue:document.catalogue, installation_id:context.signer.installationId,
        ...receipt.adopted, document_sha256:receipt.door.effects.document_sha256}})
    let credential
    const rpc = (method, params, token = credential, headers) => {
      const version = '2026-07-28', name = params.name ?? params.uri
      return app.call('/mcp', {token, headers:{'Mcp-Method':method, ...(name && {'Mcp-Name':name}),
        'MCP-Protocol-Version':version, Accept:'application/json, text/event-stream', ...headers},
        body:{jsonrpc:'2.0', id:randomUUID(), method, params:{...params, _meta:{
          'io.modelcontextprotocol/protocolVersion':version, 'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})
    }
    const mcp = (name, args, token, headers) => rpc('tools/call', {name, arguments:args}, token, headers)
    const nativePage = (path, body, cookie = ownerCookie) => app.call(path, {body, headers:{Origin:app.origin, Cookie:cookie}})
    const draft = async id => (await native(dashboard + '/conversations/' + id + '/macro-draft')).data
    // Owner provisioning subscribes this account to minute-delayed unassigned
    // inbox digests. The Stop recovery advances beyond that ordinary mail timer.
    await native(management + '/agents/' + owner.userId, {method:'PUT', body:{is_notified_on_unassigned_activity:false}})
    const ignored = (await native(management + '/notification-triggers')).data.filter(t => t.channel === '*' && t.brand_id === '*')
    await native(management + '/notification-triggers', {method:'PUT', body:{triggers:ignored.map(t => ({...t, enabled:false}))}})
    await app.configure({EMAIL_PROVIDER:'resend', EMAIL_API_KEY:'synthetic-workflow-edge', EMAIL_FROM:sender, INBOUND_EMAIL_TOKEN:'synthetic-inbound'})
    await native(management + '/email-settings', {method:'PUT', body:{from_name:'Support', from_address:sender, inbound_address:inbox, is_enabled:true}})
    const readTicket = async id => (await native(dashboard + '/conversations/' + id + '/ticket')).data
    // Retained staff history on the native no-requester marker. No customer
    // login, delivery or mailbox is needed to seed this prior installation state.
    const staffTicket = async () => {
      const project = owner.projectId, contact = 'no-requester:' + project, id = randomUUID(), message = randomUUID()
      const at = Date.now() - 600000
      await app.db.batch([
        app.db.prepare("INSERT OR IGNORE INTO contacts(id,project_id,name,metadata_json,created_at) VALUES(?,?,'No requester',?,0)")
          .bind(contact, project, JSON.stringify({system_contact:'no_requester'})),
        app.db.prepare(`INSERT INTO conversations(id,project_id,contact_id,requester_id,brand_id,submitter_id,submitter_type,
          status_id,status_category,channel,subject,priority,revision,last_message_id,created_at,updated_at)
          VALUES(?,?,?,?,?,'system','system','open','open','email','Staff archive','normal',1,?,?,?)`)
          .bind(id, project, contact, contact, project, message, at, at),
        app.db.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
          VALUES(?,?,?,?,?,'operator','Retained staff investigation.',1,?)`).bind(message, project, id, randomUUID(), owner.userId, at),
      ])
      const ticket = await readTicket(id)
      return {id, args:{id, version:ticket.ticket_version, priority:'high', idempotency_key:randomUUID()}}
    }
    const emailTicket = async label => {
      const from = label + '@requester.example.test'
      const received = await app.ok('/api/integrations/email/inbound', {token:'synthetic-inbound', body:{
        from, to:inbox, messageId:'<' + label + '@requester.example.test>', subject:'Synthetic request ' + label, text:'Please review my order.'}})
      const ticket = await readTicket(received.conversationId)
      return {id:ticket.id, from, args:{id:ticket.id, version:ticket.ticket_version, priority:'high', idempotency_key:randomUUID()}}
    }
    const publish = async ({subject, message = noticeBody, note} = {}) => {
      const conditions = [{field:'priority', op:'eq', value:'high'}]
      if (subject) conditions.push({field:'subject', op:'contains', value:subject})
      const actions = [{type:'notify', kind:'customer_update', message}]
      if (note) actions.unshift({type:'note', content:note})
      const {rule} = await native(rules, {body:{kind:'event', name:'Notify customer on high priority', event_kind:'changed',
        conditions:{all:conditions}, actions}})
      const path = rules + '/' + rule.id
      await native(path + '/publish', {body:{}})
      return path
    }
    const runs = async id => (await native(dashboard + '/workflow-runs?conversation_id=' + id)).runs
    const settleEvents = async () => {
      await app.drainJobs()
      await app.until(async () => {
        await app.scheduled()
        return !await app.first("SELECT 1 FROM workflow_events WHERE state='pending' LIMIT 1")
      }, {message:'inbound workflow events settled'})
    }
    let continuity, receiverAuthority
    if (packet) {
      const settings = await app.ok('/api/rer/business-settings', {body:{settings:packet.settings.jws}})
      assert.deepEqual(settings, packet.settings.ack)
    } else {
      await fixture.connect()
      if (enroll) receiverAuthority = await enroll(fixture)
      else if (legacy) continuity = await legacyContinuity({fixture, rpc, mcp, draft, updateTool, draftTool, readTicket,
        emailTicket, settleEvents, publish, runs, deliveries})
    }
    const adoption = packet ? await app.ok('/api/rer/agent-policy', {body:{policy:packet.envelope}})
      : await fixture.advanceRevision(document, receiverAuthority)
    const {effects} = adoption.door
    assert.equal(effects.document_sha256, createHash('sha256').update(bytes).digest('hex'))
    assert.equal(effects.business, context.business)
    assert.equal(effects.installation, context.signer.installationId)
    for (const surface of [updateTool + '.internal', updateTool + '.workflow-customer', draftTool + '.create']) {
      assert.ok(effects.surfaces.includes(surface), 'adoption must serve ' + surface)
    }
    credential = packet ? packet.bearer : await signBearer(adoption)
    const legacyReceipt = continuity && await continuity.afterAdoption()
    return {...fixture, adoption, continuity, legacyReceipt, scopedBearer:(scopes, receiver, receipt = adoption) => signBearer(receipt, scopes, receiver),
      refreshBearer:async receipt => { credential = await signBearer(receipt) }, deliveries, nativePage, ownerCookie, reviewerCookie, readTicket, emailTicket, staffTicket, publish, mcp, approver,
      checkNetwork:() => assert.ok(app.requests.every(r => r.url === 'https://api.resend.com/emails' ||
        r.url.startsWith('https://cloudflare-dns.com/dns-query?')), 'all network traffic went to expected local recorder handlers'),
      changeRecipient:async id => {
        const contact = (await native('/api/conversations/' + id)).contact_id
        await native(management + '/contacts/' + contact, {method:'PUT', body:{provided_email:'changed@requester.example.test'}})
      },
      runs, draft, settleEvents,
    }
  } catch (error) {
    await app.close()
    throw error
  }
}

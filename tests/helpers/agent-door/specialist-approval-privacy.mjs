import assert from 'node:assert/strict'
import {randomBytes, randomUUID, webcrypto} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {autonomousPolicy, signJws} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {pairedDraftPolicy} from './native-draft-fixtures.mjs'
import {approvedSpecialistWrite} from './specialist-approved-write.mjs'

const context = 'happytohelp.drafts.context', write = 'happytohelp.drafts.write', next = 'happytohelp://specialist-drafts/next'
// Made-up company data. The markers survive scrubbing, so a stored copy is visible to a byte scan.
const prior = {name:'Synthetic Prior Customer', question:'Where can I find my invoice copy for order 4471 shipped to Quayside Lane?',
  answer:'Every invoice copy for order 4471 is at the Brambleton desk portal under Billing history.'}
const markers = ['Quayside Lane', 'Brambleton desk']
const question = 'I need a copy of my invoice. Where can I get it?'
const rules = sensitive => [{id:'draft', class:'standard', do:'autonomous'},
  {id:'inspect', class:'sensitive', ...(sensitive === 'approval' ? {do:'approval', approver:['sponsor'], wait:'PT1H'} : {do:'autonomous'})},
  {id:'rest', class:'*', do:'blocked'}]

const mcp = (app, token, method, params = {}) => {
  const version = '2026-07-28'
  return app.call('/mcp', {token, body:{jsonrpc:'2.0', id:randomUUID(), method, params:{...params, _meta:{'io.modelcontextprotocol/protocolVersion':version}}},
    headers:{'Mcp-Method':method, ...(params.name || params.uri ? {'Mcp-Name':params.name ?? params.uri} : {}), Accept:'application/json, text/event-stream', 'MCP-Protocol-Version':version}})
}

/** Every stored row, in every table, that still holds one of the prior customer's words. */
async function storedCopies(app) {
  const tables = (await app.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'").all()).results
  const hits = {}
  for (const {name} of tables) {
    const columns = (await app.db.prepare('SELECT name FROM pragma_table_info(?)').bind(name).all()).results.map(column => column.name)
    if (!columns.length) continue
    const quoted = `"${name.replaceAll('"', '""')}"`
    const where = columns.map(column => `instr(CAST("${column.replaceAll('"', '""')}" AS TEXT),?1)>0`).join(' OR ')
    for (const marker of markers) {
      const {n} = await app.db.prepare(`SELECT count(*) AS n FROM ${quoted} WHERE ${where}`).bind(marker).first()
      if (n) hits[name] = (hits[name] ?? 0) + n
    }
  }
  return hits
}

/** A company that holds sensitive specialist reads for approval: the approved read keeps
 * its own conversation and company knowledge but carries no other customer's earlier answer,
 * in what the agent receives or in any stored copy, before and after that customer's erasure. */
export async function specialistApprovalPrivacyJourney() {
  const setupToken = randomUUID(), password = randomUUID(), email = 'specialist-approval-owner@example.test'
  const paired = await pairedDraftPolicy(email)
  const ring = await webcrypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign', 'verify'])
  const kid = 'installer-1', appOrigin = new URL(paired.bindings.APP_ORIGIN).origin
  const app = await startApp({captureQueue:true, bindings:{
    ...paired.bindings, H2H_SETUP_TOKEN:setupToken, H2H_SETUP_OWNER_EMAIL:email, RER_IMPORT_DOOR:'off', MAIL_MODE:'off',
    INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64'),
    RER_AGENT_INSTALLER_KEYS:JSON.stringify({[kid]:await webcrypto.subtle.exportKey('jwk', ring.publicKey)})
  }})
  try {
    const {projectId:project} = await app.ok('/api/identity/bootstrap', {body:{setupToken, password, email, allowedOrigin:app.origin}})
    const owner = await app.ok('/api/identity/login', {body:{email, password}})
    const native = (path, options = {}) => app.ok(path, {token:owner.token, ...options})
    const person = (path, options = {}) => app.call(path, {headers:{Cookie:`h2h_session=${owner.token}`, Origin:appOrigin}, ...options})
    const management = `/api/management/projects/${project}`
    await paired.bind(app)
    await paired.adopt(app, {...autonomousPolicy(), rules:rules('autonomous')})
    await native(`/api/knowledge/${project}/articles`, {body:{id:'orchid.invoice.v1', slug:'orchid-invoice', title:'Get a copy of an invoice', summary:'Where invoice copies are kept.',
      content:'Invoices are under Settings, then Documents. Choose the month and select Save as PDF.', status:'published'}})
    await native(`/api/dashboard/projects/${project}/macros`, {headers:{'Idempotency-Key':randomUUID()}, body:{title:'Invoice copy', content:'You can download any invoice copy yourself; the steps are in our help center.', scope:{visibility:'shared'}}})
    const {widgetKey} = await native(`${management}/widget-settings`)
    const intake = async (content, name) => {
      const visitor = await app.ok('/api/identity/widget/session', {body:{widgetKey, name}})
      const ticket = await app.ok('/api/conversations', {token:visitor.token, body:{projectId:project}})
      const path = `/api/conversations/${ticket.id}/messages`
      assert.equal((await app.ok(path, {token:visitor.token, body:{localId:randomUUID(), content, expectedRevision:0}})).accepted, true)
      return {ticket, path, transcript:await app.ok(path, {token:visitor.token})}
    }
    const earlier = await intake(prior.question, prior.name)
    assert.equal((await native(earlier.path, {body:{localId:randomUUID(), content:prior.answer,
      expectedRevision:earlier.transcript.revision, expectedLastMessageId:earlier.transcript.lastMessageId}})).accepted, true)
    const current = await intake(question, 'Synthetic Current Customer')
    await app.takeJobs()
    // Where the prior customer's words live natively, before any specialist read.
    const nativeCopies = await storedCopies(app)
    assert.ok(nativeCopies.messages, 'the scan sees the original conversation')

    const iat = Math.floor(Date.now() / 1000)
    const request = await signJws(ring.privateKey, kid, 'rer-agent-installer-grant+jwt', {v:1, aud:`${appOrigin}/api/rer/agent-grants`, job:'support-specialist',
      scope:`${context} ${write}`, agent:{id:'company-manager', name:'Company manager'}, expires_in:86400, iat, exp:iat + 60, jti:randomUUID()})
    const minted = await app.call('/api/rer/agent-grants', {body:{request}})
    assert.equal(minted.status, 201, JSON.stringify(minted.data))
    const grant = minted.data.grant
    const read = await mcp(app, grant.token, 'resources/read', {uri:next})
    const key = JSON.parse(read.data.result.contents[0].text).pending?.wake_key
    assert.ok(key, JSON.stringify(read.data))
    const contextCall = (extra = {}) => mcp(app, grant.token, 'tools/call', {name:context, arguments:{wake_key:key}, ...extra})
    const carries = value => markers.filter(marker => JSON.stringify(value).includes(marker))

    // Control: an eligible autonomous read retrieves the prior customer's answer, and keeps no copy of it.
    const autonomous = await contextCall()
    assert.equal(autonomous.status, 200, JSON.stringify(autonomous.data))
    const granted = autonomous.data.result.structuredContent
    assert.ok(granted.knowledge.earlier_answers.some(item => item.answer.includes('Brambleton desk')), 'the synthetic prior answer is eligible')
    assert.deepEqual(await storedCopies(app), nativeCopies, 'the read adds no stored copy of the prior words')

    // The company now holds sensitive reads for approval. The same read is held, then approved by the sponsor.
    await paired.adopt(app, {...autonomousPolicy(), rules:rules('approval')})
    const held = await contextCall()
    assert.equal(held.data.result?.resultType, 'input_required', JSON.stringify(held.data))
    const approvalId = held.data.result._meta['com.runeditrun/approval'].id, requestState = held.data.result.requestState
    const path = `/agents/api/approvals/${approvalId}`
    const {approval:pending} = (await person(path)).data
    assert.deepEqual([pending.state, pending.tool, pending.rules.find(rule => rule.class === 'sensitive').do], ['pending', context, 'approval'])
    const approved = await person(`${path}/approve`, {body:{revision:pending.revision, summary_sha256:pending.summary_sha256, yes:pending.yes}})
    assert.equal(approved.status, 200, JSON.stringify(approved.data))
    assert.equal(approved.data.approval.state, 'executed', approved.data.approval.code)

    // The approval record: executed by the tool, with the eligible context and no earlier answers.
    const stored = async () => {
      const row = await app.db.prepare('SELECT id,state,result FROM agent_door_approvals WHERE id=?').bind(approvalId).first()
      assert.equal(row?.id, approvalId, 'the assertions read the approved row itself')
      return {state:row.state, result:JSON.parse(row.result)}
    }
    const record = await stored()
    assert.deepEqual([record.state, record.result.outcome, typeof record.result.execution_id, record.result.receipt.approval_id],
      ['executed', 'done', 'string', approvalId])
    assert.deepEqual(record.result.receipt.approved_by, [owner.actor.id])
    const kept = record.result.result
    assert.equal(kept.conversation.question, question)
    assert.deepEqual(kept.knowledge.saved_replies.map(item => item.title), ['Invoice copy'])
    assert.equal(kept.knowledge.articles.length, 1)
    assert.deepEqual(kept.knowledge.earlier_answers, [])
    assert.deepEqual(carries(record), [])
    const execution = await app.db.prepare("SELECT json_extract(row,'$.outcome') AS outcome,json_extract(row,'$.approval.id') AS approval FROM agent_door_audit WHERE id=?").bind(record.result.execution_id).first()
    assert.deepEqual([execution.outcome, execution.approval], ['done', approvalId], 'the tool ran under this approval')

    // What the agent collects after approval matches.
    const collect = async () => {
      const answer = await contextCall({requestState})
      assert.equal(answer.status, 200, JSON.stringify(answer.data))
      return answer.data.result.structuredContent
    }
    const collected = await collect()
    assert.deepEqual([collected.knowledge.earlier_answers, collected.knowledge.saved_replies.length, collected.knowledge.articles.length], [[], 1, 1])
    assert.deepEqual(carries(collected), [])
    assert.deepEqual(await storedCopies(app), nativeCopies, 'the approved read adds no stored copy of the prior words')

    // The prior customer is erased: nothing of theirs remains anywhere, and the approval still reads clean.
    const {contact_id:priorContact} = await app.first('SELECT contact_id FROM conversations WHERE id=?', earlier.ticket.id)
    await native(`${management}/contacts/${priorContact}/erase`, {body:{}})
    assert.deepEqual(await storedCopies(app), {}, 'erasure leaves no copy of the prior customer\'s words')
    const after = await stored()
    assert.deepEqual([after.state, after.result.result.knowledge.earlier_answers, carries(after)], ['executed', [], []])
    const replayed = await collect()
    assert.deepEqual(replayed.knowledge.earlier_answers, [])
    assert.deepEqual(carries(replayed), [])
    for (const group of ['articles', 'saved_replies']) {
      assert.equal(replayed.knowledge[group][0].ref, granted.knowledge[group][0].ref, 'the same source stays citable across policy changes')
    }
    assert.equal(grant.sponsor.id, owner.actor.id)
    await approvedSpecialistWrite({app, project, ticket:current.ticket.id, native, person, mcp, grant,
      readOnlyGrant:await paired.reader(context), key, sources:[replayed.knowledge.articles[0].ref,replayed.knowledge.saved_replies[0].ref], invalidSource:prior.answer})
    assert.deepEqual(await storedCopies(app), {}, 'a refused prose citation leaves no stored copy')
    return {project, approval:{state:after.state, outcome:record.result.outcome, earlier_answers:kept.knowledge.earlier_answers.length,
      saved_replies:kept.knowledge.saved_replies.length, articles:kept.knowledge.articles.length}, control:{earlier_answers:granted.knowledge.earlier_answers.length}}
  } finally {
    await app.close()
  }
}

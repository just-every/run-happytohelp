import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {nativeHarness} from './harness.mjs'
import {assertBusinessEquality} from './business-equality.mjs'
import {zip} from './zip.mjs'
import {apply, json, review, root, rows, state} from './journey-kit.mjs'

const files = ['contacts.json', 'contacts-page-2.json', 'contacts-overlap.json', 'admins.json', 'articles.json', 'companies.json', 'conversations.jsonl']
const input = () => Promise.all(files.map(async name => [name, await readFile(new URL(`../fixtures/intercom-move-in/${name}`, import.meta.url), 'utf8')]))
const uploadHeaders = {'X-Import-Filename': 'willow-harbor.zip', 'X-Import-Schema': '2.16', 'Content-Type': 'application/octet-stream'}

export async function intercomExportJourney() {
 const sources = await input()
 const h = await nativeHarness({withConversations: true})
 try {
  const body = zip(sources.map(([name, body]) => ({name, body})))
  const byFile = new Map(sources)
  const contacts = ['contacts.json', 'contacts-page-2.json'].flatMap(name => JSON.parse(byFile.get(name)).data)
  const admins = JSON.parse(byFile.get('admins.json')).admins
  const articles = JSON.parse(byFile.get('articles.json')).data
  const conversations = byFile.get('conversations.jsonl').trim().split('\n').map(JSON.parse)
  await h.db.prepare("UPDATE users SET email=? WHERE id='operator'").bind(admins[0].email).run()
  await h.db.prepare("UPDATE users SET email=? WHERE id='foreign'").bind(admins[1].email).run()
  const empty = await h.snapshot()
  const ready = await review(h, 'intercom', body, 'willow-harbor.zip')
  assertBusinessEquality(empty, await h.snapshot())
  const {entities, omissions} = ready.plan.reconciliation
  const counts = Object.fromEntries(Object.entries(entities).map(([kind, count]) => [kind, [count.input, count.mapped, count.alreadyPresent, count.notCarried]]))
  assert.deepEqual(counts, {
   contact: [121, 120, 0, 1], admin: [12, 0, 1, 11], article: [24, 24, 0, 0], company: [8, 8, 0, 0],
   conversation: [300, 300, 0, 0], message: [601, 599, 0, 2], note: [300, 300, 0, 0],
   event: [100, 0, 0, 100], attachment: [2, 0, 0, 2]
  })
  for (const [kind, count] of Object.entries(entities)) {
   assert.equal(count.input, count.mapped + count.alreadyPresent + count.notCarried)
   assert.equal(omissions.filter(row => row.kind === kind).length, count.notCarried)
  }
  assert.ok(omissions.every(row => row.location.artifact && row.location.row > 0 && row.reason))
  const reasons = (kind, reason) => omissions.filter(row => row.kind === kind && row.reason === reason)
  assert.equal(reasons('contact', 'identical_duplicate_id')[0].sourceId, contacts.at(-1).id)
  assert.equal(reasons('message', 'intercom_content_redacted').length, 2)
  assert.ok(reasons('attachment', 'intercom_attachment_bytes_absent_from_export').every(row => /\/attachments\/0$/.test(row.location.pointer)))
  const unmatched = reasons('admin', 'intercom_teammate_export_does_not_establish_native_access')
  assert.equal(unmatched.length, 11)
  assert.ok(unmatched.some(row => row.sourceId===admins[1].id))
  assert.ok(!JSON.stringify(ready.plan.reconciliation).includes('@example.com'))
  assert.ok(!JSON.stringify(ready.plan.reconciliation).includes('https://files.'))

  const done = await apply(h, ready)
  assert.deepEqual(done.plan.reconciliation, ready.plan.reconciliation)
  for (const [kind, table] of Object.entries({contact:'contacts', article:'knowledge_articles', company:'companies', conversation:'conversations', message:'messages', note:'move_in_notes', attachment:'media'})) {
   assert.equal((await rows(h, `SELECT count(*) n FROM ${table} WHERE project_id='p'`))[0].n, entities[kind].mapped, kind)
  }
  assert.equal((await rows(h, "SELECT count(*) n FROM contact_companies WHERE project_id='p'"))[0].n, 120)
  assert.equal((await rows(h, "SELECT count(*) n FROM workspace_tags WHERE project_id='p'"))[0].n, 1)
  assert.equal((await rows(h, "SELECT count(*) n FROM conversation_tags WHERE project_id='p'"))[0].n, 300)
  const inbox = '/api/dashboard/projects/p/conversations'
  const management = '/api/management/projects/p'
  const active = (await h.call(management + '/agents')).data
  assert.equal(active.find(row => row.id === 'operator')?.role, 'operator')
  assert.equal(active.length, 2)

  // Independent, fixed samples across separate records and both visibility boundaries.
  const target = (kind, id) => ready.plan.decisions.find(row => row.kind === kind && row.sourceId === id).targets[0].id
  const contact = async n => (await h.call(management + '/contacts/' + target('contact', contacts[n].id))).data
  const optedIn = await contact(0), optedOut = await contact(1), addressless = await contact(2)
  for (const [landed, source] of [[optedIn, contacts[0]], [optedOut, contacts[1]], [addressless, contacts[2]]]) {
   assert.deepEqual([landed.name, landed.email, landed.created_at, landed.is_verified], [source.name, source.email, source.created_at * 1000, 0])
   assert.deepEqual(JSON.parse(landed.metadata_json).intercom_email_preferences, {
    unsubscribed_from_emails: source.unsubscribed_from_emails, has_hard_bounced: source.has_hard_bounced, marked_email_as_spam: source.marked_email_as_spam
   })
  }
  const threadId = target('conversation', conversations[0].id)
  const detail = (await h.call(inbox + '/' + threadId)).data
  assert.deepEqual([detail.subject, Date.parse(detail.created_at), detail.channel, detail.status_category, detail.contact_id],
   [conversations[0].title, conversations[0].created_at * 1000, 'widget', 'open', optedIn.id])
  const buckets = (await h.call(inbox + '/' + threadId + '/buckets')).data
  const replies = buckets.flatMap(bucket => bucket.messages)
  assert.equal(replies[0].content, 'Café filé ☕ [my order](https://example.com/orders/7)')
  assert.equal(replies[1].content, 'Vamos corrigir isto — ありがとうございます')
  assert.equal(Date.parse(replies[1].created_at), conversations[0].conversation_parts.conversation_parts[0].created_at * 1000)
  assert.equal(replies[1].source_author.name, admins[0].name)
  assert.ok(buckets.flatMap(bucket => bucket.events).some(row => row.type === 'INTERNAL_NOTE' && row.content === 'Private investigation 1 · équipe'))
  await h.contactSession('customer', 'p', optedIn.id)
  await h.contactSession('other-customer', 'p', optedOut.id)
  const transcript = await h.call(`/api/conversations/${threadId}/messages`, {actor:'customer'})
  assert.ok(JSON.stringify(transcript).includes(replies[1].content))
  assert.ok(!JSON.stringify(transcript).includes('Private investigation'))
  assert.equal((await h.raw(`/api/conversations/${threadId}/messages`, {actor:'other-customer'})).response.status, 404)
  const closed = (await h.call(inbox + '/' + target('conversation', conversations[1].id))).data
  assert.deepEqual([closed.status_category, closed.channel, Date.parse(closed.resolved_at)],
   ['solved', conversations[1].source.type, conversations[1].statistics.last_close_at * 1000])
  const long = (await h.call(inbox + '/' + target('conversation', conversations[2].id) + '/buckets')).data
  assert.ok(long.flatMap(bucket => bucket.messages).some(message => message.content === conversations[2].conversation_parts.conversation_parts[0].body.slice(3,-4)))
  const articleId = target('article', articles[0].id)
  const ownedArticles = await h.call('/api/knowledge/p/articles')
  const article = ownedArticles.find(row => row.id === articleId)
  assert.deepEqual([article.title, article.summary, article.status], [articles[0].title, articles[0].description, 'published'])
  const publicArticle = await h.call('/api/knowledge/public/p/articles/' + article.slug, {actor:'signed-out'})
  assert.ok(JSON.stringify(publicArticle).includes('[your orders](https://example.com/orders)'))
  const draft = ownedArticles.find(row => row.id === target('article', articles[5].id))
  assert.equal(draft.status, 'draft')
  const restricted = ownedArticles.find(row => row.id === target('article', articles[1].id))
  assert.equal(restricted.status, 'draft')
  assert.equal((await h.raw('/api/knowledge/public/p/articles/' + restricted.slug, {actor:'signed-out'})).response.status, 404)
  const search = async term => h.call('/api/knowledge/public/p/search?q=' + encodeURIComponent(term), {actor:'signed-out'})
  assert.deepEqual((await search('Envios internacionais')).map(result => result.id), [articleId])
  assert.ok(!(await search(restricted.title)).some(result => result.id === restricted.id))
  assert.equal((await h.raw('/api/knowledge/public/p/articles/' + draft.slug, {actor:'signed-out'})).response.status, 404)

  const landed = await h.snapshot()
  const repeat = await h.call(root + '?vendor=intercom', {method:'POST', headers:uploadHeaders, body})
  assert.deepEqual([repeat.alreadyImported, repeat.writes, repeat.data.id, h.lastWrites], [true, 0, ready.id, 0])
  assertBusinessEquality(landed, await h.snapshot())
  assert.equal(h.queued.length, 0)
  assert.equal(h.outbound, 0)
  await h.call(`${root}/${ready.id}/undo`, json({}))
  await h.drain()
  const refused = await state(h, ready)
  assert.equal(refused.error, 'NATIVE_EDIT_CONFLICT')
  assert.deepEqual(refused.report.undoConflicts.records.map(({kind, reason}) => [kind, reason]),
   [['Contact', 'referenced'], ['Contact', 'referenced']])
  assertBusinessEquality(landed, await h.snapshot())
 } finally {
  await h.close()
 }
}

import assert from 'node:assert/strict'
import {startApp,applyMigrations} from '../../journeys/kit/app.mjs'

/** Upgrade a previous composer draft in place, then read it as a signed-in operator. */
export async function draftUpgradeJourney() {
  const beforeNativeDrafts = name => Number.parseInt(name, 10) < 290
  const app = await startApp({migrate: beforeNativeDrafts})
  try {
    const workspace = await app.seedWorkspace('synthetic-happytohelp-draft-upgrade', {roles: ['owner']})
    const project = workspace.projectId, actor = workspace.users.owner
    const contact = 'synthetic-prior-contact', ticket = 'synthetic-prior-ticket', macro = 'synthetic-prior-macro'
    const usage = 'synthetic-prior-use', content = 'Synthetic retained native draft'
    await app.db.batch([
      app.db.prepare('INSERT INTO contacts(id,project_id,name,created_at) VALUES(?,?,?,1)').bind(contact, project, 'Synthetic prior draft customer'),
      app.db.prepare('INSERT INTO conversations(id,project_id,contact_id,created_at,updated_at) VALUES(?,?,?,1,1)').bind(ticket, project, contact),
      app.db.prepare('INSERT INTO macros(id,project_id,title,content,created_by,created_at,updated_at) VALUES(?,?,?,?,?,1,1)').bind(macro, project, 'Synthetic retained reply', content, actor),
      app.db.prepare('INSERT INTO macro_usage(id,project_id,macro_id,version,conversation_id,actor_id,command_id,created_at) VALUES(?,?,?,1,?,?,?,1)').bind(usage, project, macro, ticket, actor, 'synthetic-prior-command'),
      app.db.prepare("INSERT INTO macro_drafts(project_id,conversation_id,actor_id,usage_id,content,reply_type,unresolved_json,media_ids_json,updated_at) VALUES(?,?,?,?,?,'note','[]','[]',1)").bind(project, ticket, actor, usage, content),
    ])

    // Before the upgrade, the composer slot is addressed by its macro-use ID.
    // The current Worker serves only after every pending migration has run.
    const storedDraft = () => app.first('SELECT * FROM macro_drafts WHERE project_id=? AND conversation_id=? AND actor_id=?', project, ticket, actor)
    const usageHistory = () => app.sql('SELECT * FROM macro_usage WHERE project_id=? AND conversation_id=?', project, ticket)
    const before = await storedDraft(), history = await usageHistory()
    assert.equal(before?.usage_id, usage)
    assert.equal(history.length, 1)

    await applyMigrations(app.db, name => !beforeNativeDrafts(name))
    const path = `/api/dashboard/projects/${project}/conversations/${ticket}/macro-draft`
    const native = (path, options = {}) => app.ok(path, {token: workspace.tokens.owner, ...options})
    assert.deepEqual((await native(path)).data, {
      content: before.content,
      reply_type: before.reply_type,
      unresolved: JSON.parse(before.unresolved_json),
      media_ids: [],
      media: [],
      usage_id: before.usage_id,
    })
    assert.deepEqual(await storedDraft(), {...before, draft_id: null})
    assert.deepEqual(await usageHistory(), history)

    const directVersion = 'synthetic-direct-version'
    await app.db.prepare('UPDATE macro_drafts SET usage_id=NULL,draft_id=? WHERE project_id=? AND conversation_id=? AND actor_id=?').bind(directVersion, project, ticket, actor).run()
    assert.equal((await native(`${path}?usage_id=${usage}`, {method: 'DELETE'})).data.discarded, false)
    assert.equal((await native(path)).data.usage_id, directVersion)
    assert.equal((await native(`${path}?usage_id=${directVersion}`, {method: 'DELETE'})).data.discarded, true)
    assert.equal((await native(path)).data, null)
  } finally {
    await app.close()
  }
  console.log('PROBE migration: retained native macro draft and usage history survive the ordered upgrade and staff composer read')
}

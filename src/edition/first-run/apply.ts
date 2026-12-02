import type {Env} from '../../platform/env'
import {anchorState, firstOwnerPredicate} from '../../modules/identity/recovery-authority/first-owner'
import {assertion} from '../../modules/identity/recovery-authority/common'
import {approvedHelpHosts} from '../../modules/knowledge/domains'
import {id} from '../../platform/db'
import {hashToken} from '../../platform/auth'
import {publicFields, offerArticles, type CompanyContent} from './content'

export async function applyCompany(env: Env, company: CompanyContent) {
 const {owner} = await anchorState(env)
 if (!owner) throw new Error('First content requires the original workspace owner')
 const project = owner.project_id, db = env.DB, now = Date.now()
 const audit = 'first-run:' + await hashToken(JSON.stringify([project, company]))
 const pending = 'NOT EXISTS (SELECT 1 FROM audit_events WHERE id=?)'
 const current = firstOwnerPredicate(env, owner.user_id, project)
 const statements = [assertion(db, {
  sql: `${current.sql} AND EXISTS(SELECT 1 FROM owner_setup WHERE singleton=1 AND first_content=1)`,
  args: current.args,
 })]
 const fields = publicFields(company)
 for (const [key, value] of fields) {
  // Even an explicitly cleared field belongs to the owner.
  const path = '$.' + key
  statements.push(db.prepare(`INSERT INTO project_settings(project_id,settings_json,updated_at)
   SELECT ?, json_object(?,?), ? WHERE ${pending}
   ON CONFLICT(project_id) DO UPDATE SET settings_json=json_insert(settings_json,?,?), updated_at=excluded.updated_at
   WHERE json_type(settings_json,?) IS NULL`).bind(project,key,value,now,audit,path,value,path))
 }
 const untouchedCatalog = `NOT EXISTS (SELECT 1 FROM knowledge_articles WHERE project_id=?)
  AND NOT EXISTS (SELECT 1 FROM knowledge_categories WHERE project_id=?)
  AND NOT EXISTS (SELECT 1 FROM knowledge_retired_articles WHERE project_id=?)`
 const articles = offerArticles(company).map(article => ({...article, id:id()}))
 if (articles.length) {
  // Insert the whole starter set in one statement, only into an untouched catalog.
  statements.push(db.prepare(`INSERT INTO knowledge_articles(id,project_id,slug,title,content,status,updated_at,editor_id)
   SELECT item.value ->> '$.id',?, 'getting-started-' || (item.key+1), item.value ->> '$.title',
    item.value ->> '$.body','published',?,'installer'
   FROM json_each(?) item WHERE ${pending}
    AND ${untouchedCatalog}`).bind(project,now,JSON.stringify(articles),audit,project,project,project))
 } else if (fields.length && !(await approvedHelpHosts(env, project)).length) {
  // With contact details alone the signed-out root can still open the built-in center.
  statements.push(db.prepare(`INSERT INTO knowledge_experience(project_id,published_host,updated_by,updated_at)
   SELECT ?, '', 'installer', ? WHERE ${pending} AND ${untouchedCatalog}
   ON CONFLICT(project_id) DO NOTHING`).bind(project,now,audit,project,project,project))
 }
 statements.push(db.prepare(`INSERT INTO audit_events(id,project_id,at,category,action,outcome,actor_type,source,target_type,target_id)
  VALUES(?,?,?,'data','first_run.applied','succeeded','installation','rer','workspace',?)
  ON CONFLICT(id) DO NOTHING`).bind(audit,project,now,project), db.prepare('DELETE FROM identity_recovery_assertions'))
 await db.batch(statements)
}

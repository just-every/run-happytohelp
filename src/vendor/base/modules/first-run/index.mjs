// A seed's first-run hook: the company's first content, applied once.
// `rer setup --answers FILE` with a `company` object writes src/first-run.json's
// "content" (cli/company-files.mjs); the seed's Worker entry bundles that file and
// hands its content here with one small `apply`:
//
//   import firstRun from './first-run.json'
//   export default withDemo(withFirstRun(worker, { content: firstRun.content, apply: applyFirstRun }), ...)
//
// `apply(env, content)` writes the seed's own rows (services, people, pages) as the
// installer, and must be idempotent and leave anything the owner already changed:
// another isolate may run it at the same moment, and a later setup with new content
// runs it again. Each distinct content runs once per database (rer_first_run).
// A demo (RER_DEMO=1) seeds its own data, so it never applies first content.
// An error is not swallowed: the request that ran the hook fails, and the next one
// tries again, so a broken hook shows up at rer setup's own first start.

const table = 'CREATE TABLE IF NOT EXISTS rer_first_run (hash TEXT PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL)';

async function digest(text) {
 const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
 return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function withFirstRun(worker, { content, apply, binding = 'DB' }) {
 if (!content || typeof content !== 'object') return worker;
 let applied = false, running;
 async function once(env) {
  if (applied || env.RER_DEMO === '1') return;
  const db = env[binding], hash = await digest(JSON.stringify(content));
  await db.prepare(table).run();
  if (!await db.prepare('SELECT 1 FROM rer_first_run WHERE hash = ?').bind(hash).first()) {
   await apply(env, content);
   await db.prepare('INSERT OR IGNORE INTO rer_first_run(hash, applied_at) VALUES (?, ?)').bind(hash, new Date().toISOString()).run();
  }
  applied = true;
 }
 const ready = env => running ??= once(env).finally(() => { running = undefined; });
 return {
  ...worker,
  async fetch(request, env, execution) { await ready(env); return worker.fetch(request, env, execution); },
  ...(worker.scheduled ? { async scheduled(controller, env, execution) { await ready(env); return worker.scheduled(controller, env, execution); } } : {}),
  ...(worker.queue ? { async queue(batch, env, execution) { await ready(env); return worker.queue(batch, env, execution); } } : {}),
 };
}

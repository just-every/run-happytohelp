import {readFile, stat} from 'node:fs/promises'
import {basename} from 'node:path'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {chromium, request} from 'playwright'

export async function importIntercom({http, base, project, file, apply = false, fingerprint, timeout = 300_000, progress = () => {}}) {
 if (apply && (typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(fingerprint))) {
  throw new Error('Apply requires the fingerprint from the preview receipt.')
 }
 const endpoint = new URL(`/api/move-in/projects/${encodeURIComponent(project)}/imports`, base).href
 const started = performance.now()
 const elapsed = () => Math.round(performance.now() - started)
 const remaining = () => {
  const ms = timeout - elapsed()
  if (ms <= 0) throw new Error('Timed out waiting for Move in. Read the run status before retrying.')
  return ms
 }
 async function call(url, options) {
  const response = await http.fetch(url, {...options, timeout: remaining(), maxRedirects: 0})
  try {
   const data = await response.json().catch(() => null)
   if (!response.ok()) {
    const diagnostic = data?.diagnostic
    const location = diagnostic?.location
    const issue = diagnostic ? ` (${diagnostic.code} at line ${location?.row ?? 1}, ${location?.pointer || '/'})` : ''
    throw new Error(`Move in returned HTTP ${response.status()}${issue}`)
   }
   if (!data?.data?.id) throw new Error('Move in returned an invalid run response')
   return data
  } finally {
   await response.dispose()
  }
 }
 if ((await stat(file)).size > 2 * 1024 * 1024) throw new Error('Move in accepts exports up to 2 MiB.')
 const upload = await call(`${endpoint}?vendor=intercom`, {
  method: 'POST',
  headers: {'X-Import-Schema': '2.16', 'X-Import-Filename': encodeURIComponent(basename(file)), 'Content-Type': 'application/octet-stream'},
  data: await readFile(file)
 })
 const url = `${endpoint}/${encodeURIComponent(upload.data.id)}`
 async function waitFor(initial, goal) {
  let run = initial, previous
  while (true) {
   if (run.error) throw new Error(`Move in stopped in state ${run.state}. Open the run to see the failure and resume options.`)
   if (run.state !== previous) progress({runId: run.id, state: run.state, elapsedMs: elapsed()})
   if (goal.includes(run.state)) return run
   if (!['uploading', 'uploaded', 'parsing', 'planning', 'applying'].includes(run.state)) {
    throw new Error(`Move in cannot continue from state ${run.state}.`)
   }
   previous = run.state
   await delay(Math.min(500, remaining()))
   run = (await call(url)).data
  }
 }
 let run = await waitFor(upload.data, ['ready', 'applying', 'completed'])
 if (apply && run.plan?.fingerprint !== fingerprint) throw new Error('This file or review differs from the approved fingerprint.')
 if (run.state === 'ready' && apply) {
  const reconciliation = run.plan?.reconciliation
  if (!reconciliation) throw new Error('This review does not have an Intercom reconciliation receipt.')
  run = (await call(`${url}/apply`, {
   method: 'POST', headers: {'Content-Type': 'application/json'}, data: {fingerprint}
  })).data
  run = await waitFor(run, ['completed'])
 } else if (run.state === 'applying' && apply) {
  run = await waitFor(run, ['completed'])
 }
 if (!run.plan?.reconciliation) throw new Error('This run does not have an Intercom reconciliation receipt.')
 return {
  runId: run.id, fingerprint: run.plan.fingerprint, state: run.state, elapsedMs: elapsed(), repeated: upload.alreadyImported === true,
  ...run.plan.reconciliation,
  recordDifferences: run.plan.decisions.flatMap(({kind, sourceId, location, omissions}) =>
   omissions.length ? [{kind, sourceId, location, reasons: omissions.map(item => item.reason)}] : [])
 }
}

export async function readImportSession(http, base, waitMs) {
 const until = performance.now() + waitMs
 do {
  const session = await http.get(new URL('/api/identity/session', base).href, {maxRedirects: 0, timeout: 30_000})
  try {
   if (session.ok()) return await session.json()
  } finally {
   await session.dispose()
  }
  if (performance.now() < until) await delay(250)
 } while (performance.now() < until)
 throw new Error('A current workspace owner or admin session is required.')
}

async function main() {
 const {values: args, positionals} = parseArgs({allowPositionals: true, options: {
  base: {type: 'string'}, project: {type: 'string'}, 'open-url-file': {type: 'string'},
  'storage-state': {type: 'string'}, apply: {type: 'boolean'}, fingerprint: {type:'string'}
 }})
 if (positionals.length !== 1 || !args.base || Boolean(args['open-url-file']) === Boolean(args['storage-state'])) {
  throw new Error('Usage: node scripts/import-intercom.mjs --base URL [--project ID] (--open-url-file FILE | --storage-state FILE) [--apply --fingerprint HASH] EXPORT')
 }
 const base = new URL(args.base)
 const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)
 if (base.username || base.password || (base.protocol !== 'https:' && !(base.protocol === 'http:' && loopback))) {
  throw new Error('Use an HTTPS installation origin or a loopback HTTP origin.')
 }
 if (args['open-url-file'] && !loopback) throw new Error('A rer owner entry file requires a loopback installation.')
 let browser, http
 try {
  if (args['open-url-file']) {
   const entry = new URL((await readFile(args['open-url-file'], 'utf8')).trim())
   if (entry.origin !== base.origin) throw new Error('The rer owner entry belongs to a different origin.')
   browser = await chromium.launch()
   const context = await browser.newContext()
   const page = await context.newPage()
   try {
    await page.goto(entry.href)
    await page.waitForURL(url => !url.hash, {timeout: 30_000})
   } catch {
    throw new Error('The local rer owner entry could not be opened.')
   }
   http = context.request
  } else {
   http = await request.newContext({storageState: args['storage-state']})
  }
  const identity = await readImportSession(http, base, args['open-url-file'] ? 30_000 : 0)
  const project = args.project || identity.projectId
  if (!project) throw new Error('Choose a workspace with --project.')
  const receipt = await importIntercom({http, base, project, file: positionals[0], apply: args.apply, fingerprint: args.fingerprint,
   progress: stage => process.stderr.write(JSON.stringify(stage) + '\n')})
  process.stdout.write(JSON.stringify(receipt, null, 2) + '\n')
 } finally {
  if (browser) await browser.close()
  else if (http) await http.dispose()
 }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
 main().catch(error => {
  // Playwright can include credential-bearing URLs or request headers in errors.
  const safe = error instanceof Error && error.name === 'Error' && !error.message.includes('Call log:')
  process.stderr.write((safe ? error.message : 'Move in request failed.') + '\n')
  process.exitCode = 1
 })
}

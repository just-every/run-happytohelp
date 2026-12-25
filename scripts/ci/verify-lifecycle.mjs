import {appendFile, readFile} from 'node:fs/promises';
import {execFileSync, spawnSync} from 'node:child_process';
import {planVerification} from './verify-plan.mjs';
import {githubEvidence} from './verify-evidence.mjs';
import {checkPushInventory, pushProof, readVerificationPlan} from './verify-inventory.mjs';

const shaShape = value => /^[a-f0-9]{40}$/.test(value ?? '') && !/^0+$/.test(value);
// Queries live throughout the server and module code, including selected Base
// sources. UI-only assets and documentation do not select the large fixture.
const sizePath = path => /^(?:migrations\/|scripts\/(?:size-check\/|installer\/|migrations\.mjs$)|src\/.*\.(?:[cm]?js|tsx?)$)/.test(path)
 || /\.sql$/.test(path) || /^(?:size-check\.json|package\.json|pnpm-lock\.yaml|wrangler\.jsonc|\.github\/workflows\/verify\.yml|scripts\/ci\/verify-lifecycle\.mjs)$/.test(path);

async function sizeCheckRequired(tier, env = process.env) {
 if (tier !== 'push' || env.GITHUB_EVENT_NAME !== 'push') return true;
 try {
  const event = JSON.parse(await readFile(env.GITHUB_EVENT_PATH, 'utf8'));
  const git = (...args) => execFileSync('git', args, {encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe']});
  if (!shaShape(env.GITHUB_SHA) || git('rev-parse', 'HEAD').trim() !== env.GITHUB_SHA) return true;
  // A new branch, unavailable history or ambiguous diff gets full size proof.
  if (!shaShape(event.before) || event.after !== env.GITHUB_SHA) return true;
  const comparison = [event.before, env.GITHUB_SHA];
  const diff = git('diff', '--name-status', '-z', '--find-renames', ...comparison, '--');
  if (!diff) return false;
  const records = diff.split('\0');
  if (records.pop() !== '') return true;
  while (records.length) {
   const status = records.shift();
   if (!/^(?:[AMD]|R\d+)$/.test(status)) return true;
   const count = status.startsWith('R') ? 2 : 1, paths = records.splice(0, count);
   if (paths.length !== count || paths.some(path => !path || sizePath(path))) return true;
  }
  return false;
 } catch {
  return true;
 }
}

async function sizeAwarePlan(verificationPlan) {
 let decision = await planVerification({plan: verificationPlan});
 const selected = decision.coverage !== 'candidate' && await sizeCheckRequired(decision.tier);
 if (selected && decision.tier === 'push' && decision.coverage !== 'full') {
  let covered = false;
  if (decision.coverage === 'reuse') try {
   const env = process.env, api = githubEvidence(env), current = await api.run(env.GITHUB_RUN_ID);
   const evidence = await api.newest(current, env.GITHUB_SHA, run => run.event === 'push' && Boolean(run.head_branch));
   covered = await api.proof(evidence, [...pushProof, 'size-check']);
  } catch { /* Missing size evidence selects the real check. */ }
  if (!covered) decision = {...decision, coverage: 'full', skip: false, readers: [],
   reason: 'Query or migration changes require successful size coverage',
   matrix: {include: verificationPlan.push.map(({name, browser}) => ({name, browser}))}};
 }
 // A full run is complete with this check, so that main can reuse the proof of a commit that a branch already ran in full.
 return {...decision, size_check: decision.coverage === 'full'};
}

const mode = process.argv[2];
if (mode === '--plan') {
 const journeys = checkPushInventory(await readFile('.github/workflows/verify.yml', 'utf8'),
  JSON.parse(await readFile('package.json', 'utf8')).scripts);
 console.log(`Verify inventory covers ${journeys.length} journey files exactly once`);
 const verificationPlan = readVerificationPlan(await readFile('.github/workflows/installer-journeys.yml', 'utf8'));
 const decision = await sizeAwarePlan(verificationPlan);
 const output = Object.entries({...decision, matrix: JSON.stringify(decision.matrix), readers: JSON.stringify(decision.readers)})
  .map(([key, value]) => `${key}=${value}\n`).join('');
 if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, output);
 process.stdout.write(output);
} else if (mode === '--light') {
 const readers = JSON.parse(process.env.LIGHT_READERS);
 const allowed = new Set(['node --test --test-concurrency=1 tests/journeys/public.mjs']);
 if (!Array.isArray(readers) || readers.some(command => !allowed.has(command))) throw Error('Unknown light reader');
 for (const command of readers) {
  const [executable, ...args] = command.split(' ');
  const result = spawnSync(executable, args, {stdio: 'inherit', shell: false});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
 }
} else throw Error('Usage: verify-lifecycle.mjs --plan|--light');

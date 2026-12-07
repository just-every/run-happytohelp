// Proposed shared classifier boundary, for receiver-produced plans only.
// Identity, complete effect discovery and atomic revalidation at commit are native responsibilities.
import { canonical } from './policy/document.ts';
export async function planDigest(plan) {
  const data = new TextEncoder().encode(canonical({contract:'rer-agent-classes/2',plan}));
  const hash = await crypto.subtle.digest('SHA-256',data);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('');
}
const sha = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const present = value => typeof value === 'string' && value.length > 0;
const refuse = why => {throw new Error('effect_evidence_unavailable: '+why);};
const require = (ok, why) => {if (!ok) refuse(why);};

function removal(effect, removedResources) {
  require(present(effect.removingResource), 'removal identity');
  if (effect.retention === 'sole-copy') return 'last-copy-loss';
  if (effect.retention === 'no-company-data') return;
  require(effect.retention === 'replicated', 'retention');
  require(sha(effect.removingDigest) && effect.removingDigest === effect.survivingDigest, 'surviving content');
  require(present(effect.removingResource) && present(effect.survivingResource)
    && !removedResources.has(effect.survivingResource), 'independent surviving resource');
}

function classify(effect, removedResources) {
  switch (effect.kind) {
    case 'internal':
    case 'source-read':
      return;
    case 'live-destinations': {
      require(Array.isArray(effect.before) && Array.isArray(effect.after)
        && effect.before.every(present) && effect.after.every(present), 'routing');
      // Native adapter supplies the authoritative incumbent service set for the workload.
      // A routing change within an existing tool is recorded separately as internal.
      require(effect.incumbent === null || present(effect.incumbent), 'incumbent identity');
      if (effect.incumbent === null) return;
      const same = effect.before.every(id => effect.after.includes(id)) && effect.after.every(id => effect.before.includes(id));
      return same ? undefined : 'incumbent-cutover';
    }
    case 'delivery':
      require(Number.isSafeInteger(effect.customerRecipients) && effect.customerRecipients >= 0, 'delivery audience');
      return effect.customerRecipients ? 'customer-send' : undefined;
    case 'funds':
      require(['spend','transfer','quote'].includes(effect.action), 'financial effect');
      if (effect.action === 'quote') return;
      require(Number.isSafeInteger(effect.amount) && effect.amount >= 0 && /^[A-Z]{3}$/.test(effect.currency), 'financial amount');
      return 'money';
    case 'agreement':
      require(['bind','draft','internal-resolution'].includes(effect.action), 'obligation');
      return effect.action === 'bind' ? 'legal-commitment' : undefined;
    case 'remove':
      return removal(effect,removedResources);
    default:
      refuse('unrecognized effect');
  }
}

export async function policyClasses(principal, plan) {
  require(present(principal.business) && principal.business === plan.business, 'Business');
  require(present(principal.actor) && principal.actor === plan.actor, 'actor');
  require(present(principal.installation) && principal.installation === plan.installation, 'resource');
  require(sha(principal.fingerprint) && principal.fingerprint === await planDigest(plan), 'exact operation plan');
  require(sha(plan.policyDigest) && principal.policyDigest === plan.policyDigest
    && Number.isSafeInteger(plan.seq) && plan.seq > 0 && principal.seq === plan.seq, 'current policy receipt');
  require(principal.catalogue === 'rer-agent-classes/2' && principal.stopped === false, 'catalogue or Stop');
  require(['business-tool','business-control','incumbent'].includes(plan.surface), 'surface');
  require(plan.complete === true && Array.isArray(plan.effects) && plan.effects.length, 'incomplete effect plan');
  require(['ordinary','import-apply','import-undo'].includes(plan.operation), 'operation');
  if (plan.operation !== 'ordinary') {
    const job = plan.import;
    require(plan.surface === 'business-tool' && present(job?.plan) && present(job.namespace)
      && sha(job.reviewedFingerprint), 'reviewed import');
    const knownLoss = plan.operation === 'import-undo' && job.originals === 'absent'
      && plan.effects.some(effect => effect.kind === 'remove' && effect.retention === 'sole-copy');
    require(job.originals === 'verified' || knownLoss, 'retained original or known last copy');
    if (plan.operation === 'import-undo') {
      require(present(job.job) && job.actor === principal.actor && job.business === principal.business
        && job.installation === principal.installation && job.head === 'current'
        && job.dependencies === 'clear' && job.writes === 'unchanged', 'scoped recovery');
    }
  }
  const classes = [];
  const removedResources = new Set(plan.effects.filter(e => e.kind === 'remove').map(e => e.removingResource));
  for (const effect of plan.effects) {
    const risk = classify(effect,removedResources);
    if (risk) {
      const facts = risk === 'money' ? {measure:effect.amount,currency:effect.currency}
        : {measure:risk === 'customer-send' ? effect.customerRecipients : 1};
      classes.push({class:risk,facts});
    }
  }
  if (plan.surface !== 'incumbent') classes.push({class:'own-tool-work',facts:{measure:1}});
  else if (plan.effects.every(effect => effect.kind === 'source-read')) classes.push({class:'incumbent-read',facts:{measure:1}});
  else require(plan.operation === 'ordinary' && !plan.effects.some(effect => effect.kind === 'internal')
    && classes.some(item => item.class === 'incumbent-cutover'), 'incumbent is read only');
  require(classes.length > 0, 'empty disposition');
  return classes;
}

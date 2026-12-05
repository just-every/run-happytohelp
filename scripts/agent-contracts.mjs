// Builds agent-contracts.json, the machine-readable promise a caller reads from
// the signed public source before it prepares unsent drafts.
//
// Revision 1 of happytohelp.installer-drafts promises:
// - /health answers status ok with release.version, release.sourceCommit and
//   deployment.versionId, sourceSha and fingerprint.
// - /.well-known/oauth-protected-resource/mcp names <origin>/mcp, the Business as
//   its only authorization server, and the job scope among its scopes.
// - POST /api/rer/agent-grants issues the installer grant for the job and scope
//   (201, bearer once) and refuses with the documented installer-grant codes.
// - GET /api/delegation/v1/identity returns rer-delegation/1 for the grant, with
//   clientId installer-grant:<grant id>, scope support.drafts.prepare alone and
//   target projects/<account>/draft-jobs/next alone.
// - Over MCP 2026-07-28 the resource returns {pending:null} or
//   {pending:{source_utc,wake_key}}, complete, private, zero TTL, with its decision.
// - The tool takes the wake key as its idempotency key, refuses an installer
//   grant's key that is not its own wake, returns persisted_draft_delta 0 or 1
//   and delivery_delta 0 with the Rer-Execution-Receipt header, replays the
//   original receipt and delivers nothing.
// Changing any of these requires revision 2. tests/helpers/agent-door/installer-draft.mjs
// exercises them in Verify.
const id = 'happytohelp.installer-drafts'
const revision = 1

const fail = reason => { throw Error(`agent-contracts.json: ${reason}`) }
const only = (items, what) => items.length === 1 ? items[0] : fail(`expected exactly one ${what}, found ${items.length}`)

export function agentContracts(registry, deploy) {
  const job = only(registry.installerJobs, 'installer job')
  const scope = only(job.scopes, `scope for installer job ${job.id}`)
  const tool = registry.tools.find(item => item.name === scope)
  if (!tool || tool.scope !== scope || tool.readOnly) fail(`installer job ${job.id} scope ${scope} is not a registered write tool`)
  const resource = only(registry.discoveryResources.filter(item => item.scope === scope), `discovery resource for ${scope}`)
  if (deploy.installerJob !== job.id) fail(`deploy.json installerJob ${JSON.stringify(deploy.installerJob)} differs from the registered job ${job.id}`)
  return {
    schema: 'rer-agent-contracts/1',
    seed: 'happytohelp',
    contracts: [{id, revision, installerJob: job.id, scope, resource: resource.uriTemplate}],
  }
}

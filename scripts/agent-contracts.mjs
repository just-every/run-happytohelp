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
//
// Revision 1 of happytohelp.specialist-drafts promises, beside the above:
// - POST /api/rer/agent-grants issues job support-specialist for exactly the
//   scopes happytohelp.drafts.context and happytohelp.drafts.write; identity
//   returns scope support.drafts.write and target projects/<account>/specialist-drafts/next.
// - The resource returns the same pending/wake_key shape for a conversation
//   waiting on the team, without a saved-reply or clarification match.
// - The context tool takes {wake_key} and returns {company, conversation:{subject,
//   messages, question}, knowledge:{saved_replies, articles, earlier_answers}},
//   earlier answers with the asker removed.
// - The write tool takes {content, sources?} with the wake key as idempotency
//   key, saves content unchanged as the sponsor's unsent reply, never over a
//   person's draft or open reply box, returns the same counts, receipt and
//   replay as the installer draft tool and delivers nothing.
// Changing any promise of a contract requires its revision 2.
// tests/helpers/agent-door/installer-draft.mjs and specialist-draft.mjs exercise them in Verify.
const fail = reason => { throw Error(`agent-contracts.json: ${reason}`) }
const only = (items, what) => items.length === 1 ? items[0] : fail(`expected exactly one ${what}, found ${items.length}`)
const job = (registry, id) => only(registry.installerJobs.filter(item => item.id === id), `installer job ${id}`)
const discovery = (registry, scope) => only(registry.discoveryResources.filter(item => item.scope === scope), `discovery resource for ${scope}`)
const tool = (registry, scope, readOnly) => {
  const found = registry.tools.find(item => item.name === scope)
  if (!found || found.scope !== scope || found.readOnly !== readOnly) fail(`${scope} is not a registered ${readOnly ? 'read' : 'write'} tool`)
  return found.name
}

export function agentContracts(registry, deploy) {
  if (registry.installerJobs.length !== 2) fail(`expected two installer jobs, found ${registry.installerJobs.length}`)
  const drafts = job(registry, 'support-drafts')
  const scope = only(drafts.scopes, `scope for installer job ${drafts.id}`)
  tool(registry, scope, false)
  if (deploy.installerJob !== drafts.id) fail(`deploy.json installerJob ${JSON.stringify(deploy.installerJob)} differs from the registered job ${drafts.id}`)
  const specialist = job(registry, 'support-specialist')
  const [context, write] = specialist.scopes
  if (specialist.scopes.length !== 2) fail(`installer job ${specialist.id} must declare exactly a context and a write scope`)
  tool(registry, context, true)
  tool(registry, write, false)
  return {
    schema: 'rer-agent-contracts/1',
    seed: 'happytohelp',
    contracts: [
      {id: 'happytohelp.installer-drafts', revision: 1, installerJob: drafts.id, scope, resource: discovery(registry, scope).uriTemplate},
      {id: 'happytohelp.specialist-drafts', revision: 1, installerJob: specialist.id, scopes: [context, write],
        resource: discovery(registry, write).uriTemplate, tools: {context, write}},
    ],
  }
}

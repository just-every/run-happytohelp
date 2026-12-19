import { usage, usageToday, decidePolicy } from './audit.ts'
import { companyDecision, restrictDecision } from './company-policy.ts'
import { classify, context, digest, livePrincipal, sameFacts, selfEscalation, summary } from './execution.ts'
import { currentNativeRecord, nativeProjection, type NativeLookup, type NativeRecord } from './native-approval-record.ts'
import { CATALOGUE } from './policy/catalogue.ts'
import { canonical, document_sha256 } from './policy/document.ts'
import { policyState } from './policy-store.ts'
import { callKind, firstSendFingerprint, holdDecision, standingApplies, standingCall } from './standing.ts'
import { nativeTarget } from './target.ts'
import type { Runtime } from './types.ts'

/** A first ask the tool held under the /1 policy: Business reads it, and his yes to it stands for the kind. */
export async function readFirstAsk(rt: Runtime, record: NativeRecord, lookup: NativeLookup) {
  const { saved, grant } = record, first = saved.standing
  const tool = rt.tools.find(item => item.name === saved.tool && item.exposure !== 'invoke')
  const state = await policyState(rt), current = await livePrincipal(rt, saved.principal)
  if (!first || !tool?.standing || saved.evidence.effect || grant.catalogue !== CATALOGUE || !current || state.effectAdoption ||
      !state.document || !state.expires || state.paused || state.localPaused || state.business !== grant.business ||
      state.revision !== saved.revision || state.revision !== grant.revision || state.seq !== grant.seq ||
      await document_sha256(state.document) !== grant.policyDigest ||
      (tool.scope && !current.scopes.includes(tool.scope)) || saved.principal.scopes.some(scope => !current.scopes.includes(scope)) ||
      await digest({ summary: saved.summary, effect: first.fingerprint }) !== saved.summary_sha256) return null
  const owner = await rt.options.people.sponsor({ sub: grant.subject })
  if (!owner?.active || owner.id !== current.person.id || owner.email.trim().toLowerCase() !== grant.email) return null
  const member = await rt.options.people.businessMember?.(owner)
  if (member?.role !== 'owner' || member.id !== grant.subject) return null
  if (record.state === 'pending') {
    // The ask is still what his policy and the tool's hold would open now, on the same exact action and words.
    const ctx = context(rt, current, saved.door, [])
    const authority = typeof tool.authority === 'function' ? await tool.authority(saved.args, ctx) : null
    if (tool.widens === false && authority?.widens || selfEscalation(authority, current) ||
        tool.revision && saved.expected_revision !== undefined && await tool.revision(saved.args, ctx) !== saved.expected_revision) return null
    const classes = await classify(tool, saved.args, ctx)
    if (!sameFacts(saved.classes, classes) || await callKind(rt, tool, saved.args, ctx, classes) !== first.surface ||
        await firstSendFingerprint(saved.tool, saved.args, classes, first.surface) !== first.fingerprint) return null
    const target = await nativeTarget(tool, saved.args, ctx)
    const policy = decidePolicy(rt, { document: state.document, revision: state.revision, call: {
      specialist: current.agent.specialist ?? null, agent: current.agent.id, classes }, usageToday: usageToday(await usage(rt, state.document, current)) })
    const company = await companyDecision(rt, saved.tool, saved.args, classes, target, policy, ctx)
    const fresh = restrictDecision(policy, company)
    if (!standingApplies(tool, first.surface, state.document, fresh, standingCall(rt, current), company)) return null
    const display = { ...await summary(tool, saved.args, ctx, target), ...(company ? { company_policy: company } : {}) }
    if (canonical(holdDecision(fresh, saved.approvers[0]!).classes) !== canonical(saved.evidence.rules) || canonical(display) !== canonical(saved.summary)) return null
  }
  if (!await currentNativeRecord(rt, record, state.expires, { sql: '1', values: [] })) return null
  const now = rt.now(), actBy = Math.min(Date.parse(saved.expires_at), state.expires, grant.expires * 1000)
  if (!Number.isFinite(actBy) || now >= actBy) return null
  return nativeProjection(record, { nativeOwner: owner.id, effect: first.fingerprint, now, lease: state.expires, actBy, ownerResponse: false, manager: 'principal' in lookup })
}

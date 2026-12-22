import { usage, usageToday, decidePolicy } from './audit.ts'
import { companyDecision, restrictDecision } from './company-policy.ts'
import { classify, context, digest, livePrincipal, sameFacts, selfEscalation, summary } from './execution.ts'
import { currentNativeRecord, nativeProjection, type NativeLookup, type NativeRecord } from './native-approval-record.ts'
import { CATALOGUE } from './policy/catalogue.ts'
import { ToolRefusal } from './errors.ts'
import { canonical, document_sha256 } from './policy/document.ts'
import { matchesRef } from './people.ts'
import { policyRefusal, policyState } from './policy-store.ts'
import { callKind, firstSendFingerprint, holdDecision, standingApplies, standingCall, yesUnder } from './standing.ts'
import { nativeTarget } from './target.ts'
import type { Runtime } from './types.ts'

/** The tool's own refusals that no later state undoes: the draft or ticket moved on, or the ticket closed for good. */
const FINAL = ['revision_conflict', 'ticket_closed_followup_required']

/** A first ask the tool held under the /1 policy: Business reads it, and his yes to it stands for the kind.
 * Read on the owner's authority it lasts as long as the ask itself: his yes never used the preparing agent's bearer, so
 * the grant's end and a later sequence of the same policy do not end it, and an ask that is over says so. A Business that
 * follows a policy change gets it judged by the policy in force, which the answer names. */
export async function readFirstAsk(rt: Runtime, record: NativeRecord, lookup: NativeLookup) {
  if (record.held) return await rt.options.companyHoldRead?.(rt, record, lookup) ?? null
  const { saved, grant } = record, first = saved.standing
  const owned = 'ownerAuthority' in lookup && lookup.ownerAuthority === true
  const follows = owned && lookup.policyChange === true
  const tool = rt.tools.find(item => item.name === saved.tool && item.exposure !== 'invoke')
  const state = await policyState(rt), current = await livePrincipal(rt, saved.principal)
  if (!first || !tool?.standing || saved.evidence.effect || grant.catalogue !== CATALOGUE || !current ||
      !state.document || !state.expires || state.paused || state.localPaused || state.business !== grant.business ||
      saved.revision !== grant.revision || state.seq === null || (owned ? state.seq < grant.seq : state.seq !== grant.seq) ||
      (tool.scope && !current.scopes.includes(tool.scope)) || saved.principal.scopes.some(scope => !current.scopes.includes(scope)) ||
      await digest({ summary: saved.summary, effect: first.fingerprint }) !== saved.summary_sha256) return null
  const digestNow = await document_sha256(state.document)
  const samePolicy = !state.effectAdoption && state.revision === grant.revision && digestNow === grant.policyDigest
  if (!owned && !samePolicy) return null
  const lease = state.expires, seq = state.seq
  const decidedUnder = follows ? { catalogue: state.document.catalogue, revision: state.revision!, sequence: seq, digest: digestNow } : undefined
  let standing = true
  const owner = await rt.options.people.sponsor({ sub: grant.subject })
  if (!owner?.active || owner.id !== current.person.id || owner.email.trim().toLowerCase() !== grant.email) return null
  const member = await rt.options.people.businessMember?.(owner)
  if (member?.role !== 'owner' || member.id !== grant.subject) return null
  const report = async (ended = false) => {
    if (!await currentNativeRecord(rt, record, lease, { sql: '1', values: [] }, seq)) return null
    const now = rt.now(), actBy = Math.min(Date.parse(saved.expires_at), lease, owned ? Infinity : grant.expires * 1000)
    // Past its deadline only a Business that follows policy changes is told that the ask ended.
    if (!Number.isFinite(actBy) || now >= (ended && follows ? lease : actBy)) return null
    return nativeProjection(record, { nativeOwner: owner.id, effect: first.fingerprint, now, lease, actBy, ownerResponse: owned, manager: 'principal' in lookup, ended, standing: standing && !(follows && ended), decidedUnder })
  }
  // Only what cannot recover is over. Anything else stays unavailable, so Business keeps the ask.
  const over = () => owned ? report(true) : null
  if (owned && record.state === 'expired' || follows && record.state === 'pending' && rt.now() >= Date.parse(saved.expires_at)) return over()
  if (record.state === 'pending') try {
    if (!samePolicy && !follows || follows && policyRefusal(rt, state, tool.classes)?.code === 'policy_unset') return await over()
    // The ask is still what his policy and the tool's hold would open now, on the same exact action and words.
    const ctx = context(rt, current, saved.door, [])
    const authority = typeof tool.authority === 'function' ? await tool.authority(saved.args, ctx) : null
    if (tool.widens === false && authority?.widens || selfEscalation(authority, current)) return null
    if (tool.revision && saved.expected_revision !== undefined && await tool.revision(saved.args, ctx) !== saved.expected_revision) return await over()
    const classes = await classify(tool, saved.args, ctx)
    if (!sameFacts(saved.classes, classes) || await callKind(rt, tool, saved.args, ctx, classes) !== first.surface ||
        await firstSendFingerprint(saved.tool, saved.args, classes, first.surface) !== first.fingerprint) return await over()
    const target = await nativeTarget(tool, saved.args, ctx)
    const policy = decidePolicy(rt, { document: state.document, revision: state.revision, call: {
      specialist: current.agent.specialist ?? null, agent: current.agent.id, classes }, usageToday: usageToday(await usage(rt, state.document, current)) })
    const company = await companyDecision(rt, saved.tool, saved.args, classes, target, policy, ctx)
    const fresh = restrictDecision(policy, company)
    if (follows) {
      const yes = await yesUnder(rt, saved, tool, state.document, fresh, ref => matchesRef(rt, owner, current.person.id, ref), company)
      if (yes.over) return await over()
      standing = yes.standing
    } else if (!standingApplies(tool, first.surface, state.document, fresh, standingCall(rt, current), company)) return null
    const display = { ...await summary(tool, saved.args, ctx, target), ...(company ? { company_policy: company } : {}) }
    if (!follows && canonical(holdDecision(fresh, saved.approvers[0]!).classes) !== canonical(saved.evidence.rules) || canonical(display) !== canonical(saved.summary)) return await over()
  } catch (cause) {
    if (cause instanceof ToolRefusal && FINAL.includes(cause.code)) return over()
    throw cause
  }
  return report()
}

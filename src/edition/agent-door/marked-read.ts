import type { SavedApproval } from '../../vendor/agent-base/modules/agent-door/approvals'
import { decidePolicy, usage, usageToday } from '../../vendor/agent-base/modules/agent-door/audit'
import { askOf, businessRequest, BUSINESS_REQUEST_TOOL, soleOwner } from './today-request'
import { markedNow, type MarkedNow } from './owner-today'
import { FACT_CHANGED } from './facts-told'
import { ASKED_NOT } from './reply-refusals'
import { asksOwner } from './ask-owner'
import { runtime } from './reply-permission'
import type { Env } from '../../platform/env'
import { businessRunning } from '../../vendor/agent-base/modules/agent-door/business-state'
import { companyDecision, restrictDecision } from '../../vendor/agent-base/modules/agent-door/company-policy'
import { usesEffects } from '../../vendor/agent-base/modules/agent-door/effect-admission'
import { ToolRefusal } from '../../vendor/agent-base/modules/agent-door/errors'
import { classify, context, digest, livePrincipal, sameFacts, selfEscalation, summary } from '../../vendor/agent-base/modules/agent-door/execution'
import { nativeProjection, type NativeLookup, type NativeRecord } from '../../vendor/agent-base/modules/agent-door/native-approval-record'
import { matchesRef } from '../../vendor/agent-base/modules/agent-door/people'
import { savedPrincipal } from '../../vendor/agent-base/modules/agent-door/principal'
import { canonical, document_sha256 } from '../../vendor/agent-base/modules/agent-door/policy/document'
import { policyState } from '../../vendor/agent-base/modules/agent-door/policy-store'
import { yesUnder } from '../../vendor/agent-base/modules/agent-door/standing'
import { nativeTarget } from '../../vendor/agent-base/modules/agent-door/target'
import type { Person, PolicyState, Runtime } from '../../vendor/agent-base/modules/agent-door/types'

/** The tool's own refusals that end the request, with a changed fact in `tells` and a customer who asked not to be written to. A record that moves during the read is no such one:
 * the next read finds it settled. */
const FINAL = ['ticket_closed_followup_required', 'followup_exists', 'reply_already_sent']
/** The first minute of a yes, in which nothing is known yet about how it ends. */
const CARRIED_OUT_MS = 60_000

/** Whether a yes would carry the request out now, found as the yes itself finds it (approval-execution.ts): the same act on the same
 * words under the policy in force. `ended`: it can no longer do that. Null: nothing can be said now, and the request keeps waiting. */
async function waiting(env: Env, rt: Runtime, saved: SavedApproval, state: PolicyState, owner: Person): Promise<MarkedNow | 'ended' | null> {
  if (usesEffects(state)) return 'ended'
  const principal = await livePrincipal(rt, savedPrincipal({ ...saved.principal, operationId: saved.principal.operationId ?? saved.decision_id, idempotencyKey: saved.key }, saved.door))
  if (!principal || saved.principal.scopes.some(scope => !principal.scopes.includes(scope))) return null
  const held = await markedNow(env, rt.options.people, saved)
  if (!held) return 'ended'
  const { tool, companyPolicy } = held, at: Runtime = { ...rt, options: { ...rt.options, companyPolicy } }
  if (tool.scope && !principal.scopes.includes(tool.scope)) return null
  try {
    const ctx = context(at, principal, saved.door, []), target = await nativeTarget(tool, saved.args, ctx)
    const authority = typeof tool.authority === 'function' ? await tool.authority(saved.args, ctx) : null
    if (tool.widens === false && authority?.widens || selfEscalation(authority, principal)) return 'ended'
    const classes = await classify(tool, saved.args, ctx), used = await usage(at, state.document!, principal)
    const over = async (usageOf: Parameters<typeof decidePolicy>[1]['usageToday']) => {
      const policy = decidePolicy(at, { document: state.document, revision: state.revision, usageToday: usageOf,
        call: { specialist: principal.agent.specialist ?? null, agent: principal.agent.id, classes } })
      const company = ['blocked', 'unset'].includes(policy.result) ? undefined : await companyDecision(at, saved.tool, saved.args, classes, target, policy, ctx)
      return (await yesUnder(at, saved, tool, state.document, restrictDecision(policy, company), ref => matchesRef(at, owner, principal.person.id, ref), company)).over ||
        canonical(company ?? null) !== canonical(saved.evidence.company_policy ?? null)
    }
    // A daily limit that is used up lets a yes through again tomorrow.
    if (await over(usageToday(used))) return await over(() => 0) ? 'ended' : null
    const shown = { ...await summary(tool, saved.args, ctx, target), company_policy: saved.evidence.company_policy }
    return sameFacts(saved.classes, classes) && await digest(shown) === saved.summary_sha256 ? held : 'ended'
  } catch (cause) {
    if (!(cause instanceof ToolRefusal)) throw cause
    // A draft that was edited is another article than the one he was asked about.
    return FINAL.includes(cause.code) || cause.code === 'revision_conflict' && saved.tool === 'happytohelp.articles.publish' || [FACT_CHANGED, ASKED_NOT].includes(String(cause.details?.reason)) ? 'ended' : null
  }
}

const running = async (rt: Runtime, state: PolicyState, business: string) => state.business === business && !state.paused && !state.localPaused &&
  !!state.document && !!state.revision && state.seq !== null && !!state.expires && rt.now() < state.expires && await businessRunning(rt.options.people)

/** Whether a marked reply that nobody answered can no longer be sent by a yes. It has left the owner's Today, so the manager may ask
 * afresh. */
export async function markedIsOver(env: Env, origin: string, saved: SavedApproval): Promise<boolean> {
  // One bound to a reviewed effect plan is judged by that plan, not here.
  if (saved.evidence.effect) return false
  const { rt } = runtime(env, origin), state = await policyState(rt), owner = await soleOwner(rt, saved)
  return !!owner && await running(rt, state, saved.principal.grant!.business) && await waiting(env, rt, saved, state, owner) === 'ended'
}

/** One marked reply, or how it ended: for the owner's Business, and for the access that made it. A yes to it covers it alone, also
 * where a lasting yes covers other replies. */
export async function readMarked(env: Env, rt: Runtime, record: NativeRecord, lookup: NativeLookup) {
  const { id, saved, grant } = record, manager = 'principal' in lookup
  const owned = !manager && lookup.ownerAuthority === true, follows = !manager && lookup.policyChange === true
  // Only a marked or held call is answered for here: a request that another company rule holds stays unreadable.
  if (!asksOwner(saved.tool, saved.args)) return null
  const state = await policyState(rt), owner = await soleOwner(rt, saved)
  if (!owner || !await running(rt, state, grant.business)) return null
  const ended = record.state === 'expired' || record.state === 'pending' && rt.now() >= Date.parse(saved.expires_at)
  if (record.state === 'executing' && record.answered.some(at => rt.now() - at < CARRIED_OUT_MS)) return null
  const open = record.state === 'pending' && !ended
  if (open && !follows && state.revision !== saved.revision) return null
  const held = open ? await waiting(env, rt, saved, state, owner) : 'ended'
  if (!held) return null
  // Nothing moved while it was judged.
  const now = rt.now(), { seq } = await policyState(rt)
  if (seq !== state.seq || !await rt.options.db.prepare('SELECT 1 FROM agent_door_approvals WHERE id=? AND version=? AND state=?').bind(id, record.version, record.state).first()) return null
  const lease = state.expires!, actBy = Math.min(Date.parse(saved.expires_at), lease, owned ? Infinity : grant.expires * 1000)
  if (now >= (held === 'ended' ? lease : actBy)) return null
  const request = manager ? await businessRequest(rt, id, saved) : null
  return { ...nativeProjection(record, { nativeOwner: owner.id, effect: saved.digest, now, lease, actBy, ownerResponse: owned, manager, ended: ended || open && held === 'ended',
    decidedUnder: follows ? { catalogue: state.document!.catalogue, revision: state.revision!, sequence: state.seq!, digest: await document_sha256(state.document!) } : undefined }),
    ...(manager ? {} : { standing: false }), ...(request ? { business_request: { tool: BUSINESS_REQUEST_TOOL, arguments: request } } : {}),
    ...(!manager && lookup.describe ? { classes: saved.classes, ...(held === 'ended' ? {} : { ask: askOf(held.tool.title, held.words) }) } : {}) }
}

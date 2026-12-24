import { decisionDocument } from './legacy-policy.ts'
import { executingOwnerFence, type NativeOwnerResponse } from './owner-response.ts'
import { prepareEffects, usesEffects } from './effect-admission.ts'
import { retire } from './retired-refs.ts'
import { REPLAY_WINDOW_MS } from './erasure.ts'
import type { SavedApproval, ApprovalMark, ApprovalRecord } from './approvals.ts'
import type { EffectGuard } from './effect-types.ts'
import type { Person, PolicyState, Runtime } from './types.ts'
import { audit, newAudit, recordDecision, outcomeRow, usage, usageToday } from './audit.ts'
import { classify, context, livePrincipal, runTool, sameFacts, digest, selfEscalation, summary, revoked, type Effect } from './execution.ts'
import { appendEvents } from './events.ts'
import { matchesRef, matchingRefs, preparedBy } from './people.ts'
import { acquireDecision, releaseDecision, startExecution } from './counting.ts'
import { decidePolicy } from './audit.ts'
import { companyDecision, restrictDecision } from './company-policy.ts'
import { error, ToolRefusal } from './errors.ts'
import { codeOf, executionOf, settled, UNKNOWN } from './interrupted.ts'
import { canonical } from './policy/document.ts'
import { policyRefusal, policyState } from './policy-store.ts'
import { savedTool } from './resource-tool.ts'
import { nativeTarget } from './target.ts'
import { savedPrincipal } from './principal.ts'
import { callKind, firstSendFingerprint, holdDecision, unmarkStatements, yesEffect, yesUnder, type YesEffect } from './standing.ts'

/** A marked yes is used up, so what may be missing for a moment is checked before the mark: the decision lease and a
 * Business policy that is there and outlives the decision. Without them nothing is marked and the request still waits for his yes.
 * Yeses given together take turns, and wait longer than a lease that a lost request left behind (30 seconds). A Stop or a changed policy, person or record is decided under the lease. */
export async function admitYes(rt: Runtime, decide: (lease: string, state: PolicyState) => Promise<Response>): Promise<Response> {
  const lease = crypto.randomUUID()
  let turn = false
  for (let wait = 0; wait < 7 && !turn; wait++) turn = !!await acquireDecision(rt, lease)
  if (!turn) return error('decision_busy', 409)
  try {
    const soon = { ...rt, now: () => rt.now() + 10_000 }, state = await policyState(rt), missing = policyRefusal(soon, state, [])?.code
    if (missing === 'policy_unavailable' || missing === 'policy_unset' && rt.options.trust && !state.effectAdoption) return error('policy_unavailable', 409)
    return await decide(lease, state)
  } finally {
    // The execution has usually returned the lease. One that cannot be returned here ends by itself.
    await releaseDecision(rt, lease).catch(() => undefined)
  }
}

/** Marks his yes only under the policy it was admitted with. One that arrives in between leaves the request waiting. */
export function policyGuard(rt: Runtime, state: PolicyState): EffectGuard | undefined {
  return rt.options.trust && state.seq !== null && !state.effectAdoption
    ? { sql: "EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND json_extract(envelope,'$.seq')=?)", values: [state.seq] } : undefined
}

/** A yes as it was marked: what the page showed it would do, under which policy, and the row to go back to. */
export interface ShownYes { yes: YesEffect; seq: number | null; version: number; approvals: string }
/** The answer to a yes that would now do something else than its page said. */
export const EFFECT_CHANGED = 'approval_effect_changed'

/** This person request executes once and has an audit separate from the held call. It runs under the caller's lease, which names the run
 * in the mark of the yes. Once anything else moved the request on (interrupted.ts), this run can neither start, nor write, nor record an
 * outcome. `settled`: the request says how it ended, and whoever ended it recorded that. */
export async function executeApproval(rt: Runtime, id: string, saved: SavedApproval, approvals: ApprovalMark[], lease: string, ownerResponse: NativeOwnerResponse | undefined, shown: ShownYes): Promise<{ state: string; code?: string; settled?: true }> {
  const tool = savedTool(rt, saved.tool, saved.args, saved.principal)
  const recoverable = !!tool && !tool.readOnly && !!tool.committedResult
  const held: EffectGuard = { sql: "EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=? AND state='executing' AND version=?)", values: [id, shown.version] }
  const row = newAudit(rt, saved.principal, saved.tool, saved.door, null)
  row.id = lease
  row.decision_id = saved.decision_id
  row.operation_id = saved.principal.operationId ?? saved.decision_id
  row.idempotency_key = saved.key
  if (saved.tool === 'resources/read') row.resource = String(saved.args.uri)
  else row.resource = saved.summary.nativeTarget ?? null
  let result = { ...saved.result }, locked = true, effects: Effect[] = [], evidence = saved.evidence, ungrant = false
  const by = [...new Set(approvals.map(mark => mark.person))]
  const approvers: Array<{ id: string; name: string }> = [], people: Person[] = []
  try {
    let principal = await livePrincipal(rt, savedPrincipal({ ...saved.principal, operationId: saved.principal.operationId ?? saved.decision_id, idempotencyKey: saved.key }, saved.door)), state = await policyState(rt)
    const scopes = principal?.scopes ?? []
    if (tool?.authority === 'none') row.authority = 'none'
    const refusal = policyRefusal(rt, state, tool?.classes)
    if (saved.principal.consent && state.revoked.consents.includes(saved.principal.consent)) result = { ...result, outcome: 'refused', code: 'consent_revoked' }
    else if (!principal || !tool) result = { ...result, outcome: 'refused', code: 'sponsor_unavailable' }
    else if (saved.principal.scopes.some(scope => !scopes.includes(scope)) || tool.scope && !principal.scopes.includes(tool.scope)) result = { ...result, outcome: 'refused', code: 'insufficient_scope' }
    else if (refusal) result = { ...result, outcome: 'refused', ...refusal }
    else if (saved.evidence.effect && state.revision !== saved.revision) result = { ...result, outcome: 'refused', code: 'approval_evidence_changed' }
    else {
      for (const mark of approvals) {
        const person = await rt.options.people.person(mark.person)
        if (!person?.active || !(await matchingRefs(rt, person, principal.person.id, [mark.ref])).length) throw new Error('approval_evidence_changed')
        people.push(person)
        if (!approvers.some(item => item.id === person.id)) approvers.push({ id: person.id, name: person.name })
      }
      let ctx = context(rt, principal, saved.door, [], approvers)
      const target = await nativeTarget(tool, saved.args, ctx)
      if (saved.tool !== 'resources/read') row.resource = target
      const authority = typeof tool.authority === 'function' ? await tool.authority(saved.args, ctx) : null
      const currentRevision = tool.revision && saved.expected_revision !== undefined ? await tool.revision(saved.args, ctx) : undefined
      if (tool.widens === false && authority?.widens) result = { ...result, outcome: 'refused', code: 'narrowing_contract_violation' }
      else if (selfEscalation(authority, principal)) result = { ...result, outcome: 'refused', code: 'self_escalation' }
      else if (tool.revision && saved.expected_revision !== undefined && currentRevision !== saved.expected_revision) result = { ...result, outcome: 'refused', code: 'revision_conflict', fields: { current_revision: currentRevision } }
      else {
        let classes = await classify(tool, saved.args, ctx)
        row.classes = classes
        if (saved.evidence.effect || usesEffects(state)) {
          const current = await livePrincipal(rt, principal)
          state = await policyState(rt)
          if (principal.consent && state.revoked.consents.includes(principal.consent)) throw new ToolRefusal('consent_revoked')
          if (!current || revoked(state, principal)) throw new ToolRefusal('sponsor_unavailable')
          const agent = await rt.options.db.prepare('SELECT revoked,sponsor FROM agent_door_agents WHERE id=?').bind(principal.agent.id).first<{ revoked: number; sponsor: string }>()
          if (agent?.revoked || agent && agent.sponsor !== principal.person.id) throw new ToolRefusal('sponsor_unavailable')
          if (saved.principal.scopes.some(scope => !current.scopes.includes(scope)) || tool.scope && !current.scopes.includes(tool.scope)) throw new ToolRefusal('insufficient_scope')
          const refusal = policyRefusal(rt, state, tool.classes)
          if (refusal) throw new ToolRefusal(refusal.code, undefined, refusal.fields)
          if (state.revision !== saved.revision) throw new ToolRefusal('approval_evidence_changed')
          if (rt.now() >= Date.parse(saved.expires_at)) throw new ToolRefusal('approval_expired')
          principal = current
          approvers.length = 0
          for (const mark of approvals) {
            const person = await rt.options.people.person(mark.person)
            if (!person?.active || !(await matchingRefs(rt, person, principal.person.id, [mark.ref])).length) throw new ToolRefusal('approval_evidence_changed')
            if (!approvers.some(item => item.id === person.id)) approvers.push({ id: person.id, name: person.name })
          }
          ctx = context(rt, principal, saved.door, [], approvers)
          const authority = typeof tool.authority === 'function' ? await tool.authority(saved.args, ctx) : null
          if (tool.widens === false && authority?.widens) throw new ToolRefusal('narrowing_contract_violation')
          if (selfEscalation(authority, principal)) throw new ToolRefusal('self_escalation')
          if (tool.revision && saved.expected_revision !== undefined) {
            const current = await tool.revision(saved.args, ctx)
            if (current !== saved.expected_revision) throw new ToolRefusal('revision_conflict', undefined, { current_revision: current })
          }
          classes = await classify(tool, saved.args, ctx)
          row.classes = classes
        }
        let fence: import('./effect-types.ts').EffectGuard | undefined
        if (usesEffects(state) !== !!saved.evidence.effect) throw new ToolRefusal('approval_evidence_changed')
        if (saved.evidence.effect) {
          const response = ownerResponse && await executingOwnerFence(rt,ownerResponse,tool,ctx,state)
          const prepared = await prepareEffects(rt,tool,saved.args,ctx,state,principal,classes,response)
          if (prepared.binding.fingerprint !== saved.evidence.effect.fingerprint) throw new ToolRefusal('approval_evidence_changed')
          fence = prepared.fence
          classes = prepared.classes
          row.classes = classes
        }
        const document = decisionDocument(state,principal)
        if (!document) throw new ToolRefusal('policy_unset')
        const sums = await usage(rt, document, principal)
        let fresh = decidePolicy(rt,{ document, revision: state.revision, call: { specialist: principal.agent.specialist ?? null, agent: principal.agent.id, classes }, usageToday: usageToday(sums) })
        const company = fresh.result === 'blocked' || fresh.result === 'unset' ? undefined : await companyDecision(rt, saved.tool, saved.args, classes, target, fresh, ctx)
        fresh = restrictDecision(fresh, company)
        // The kind is planned as at the call, so the tool's summary is the one he approved. A first ask the tool held must
        // still be the same kind on the same exact action.
        const surface = state.business && !saved.evidence.effect ? await callKind(rt, tool, saved.args, ctx, classes) : null
        // A /2 first ask is his policy's own ask; the tool's hold is the /1 one.
        const first = saved.evidence.effect ? undefined : saved.standing
        if (first) {
          if (surface !== first.surface ||
            await firstSendFingerprint(saved.tool, saved.args, classes, first.surface) !== first.fingerprint) throw new Error('approval_evidence_changed')
        }
        // He saw the act, not the policy number: the policy in force decides whether his yes still carries it out.
        if (!saved.evidence.effect) {
          // A policy that came after the mark may give the yes another effect than he was shown: then it was not this yes.
          if (first && state.seq !== shown.seq) {
            const { yes } = await yesEffect(rt, saved, state, people[0])
            if (yes !== 'none' && yes !== shown.yes) {
              await rt.options.db.batch(unmarkStatements(rt, { id, version: shown.version, approvals: shown.approvals }))
              return { state: 'pending', code: EFFECT_CHANGED }
            }
            ungrant = yes === 'none'
          }
          const { over, standing } = await yesUnder(rt, saved, tool, document, fresh,
            async ref => (await Promise.all(people.map(person => matchesRef(rt, person, saved.principal.person.id, ref)))).some(Boolean), company)
          if (over) throw new ToolRefusal(over)
          if (standing) fresh = holdDecision(fresh, saved.approvers[0]!)
        }
        evidence = { seed:rt.options.policySeed ?? rt.options.seed, ...(saved.evidence.effect ? {effect:saved.evidence.effect} : {}), document, usage: sums, classes, result: fresh.result, rules: fresh.classes, ...(company ? { company_policy: company } : {}) }
        result.decision = { ...(company ? { company_policy: company } : {}), id: saved.decision_id, disposition: fresh.result, revision: state.revision, classes: fresh.classes.map(item => ({ ...item, facts: classes.find(value => value.class === item.class)!.facts })) }
        recordDecision(row, result.decision)
        const display = { ...await summary(tool, saved.args, ctx, target), ...(company ? {company_policy:company} : {}) }
        if (!sameFacts(saved.classes, classes) || await digest(saved.evidence.effect ? {summary:display,effect:saved.evidence.effect.fingerprint} : first ? {summary:display,effect:first.fingerprint} : display) !== saved.summary_sha256 || canonical(company ?? null) !== canonical(saved.evidence.company_policy ?? null) ||
          saved.evidence.effect && (canonical(fresh.classes) !== canonical(saved.evidence.rules) || fresh.result !== 'approval')) throw new Error('approval_evidence_changed')
        row.approval = { id, by }
        const started = await startExecution(rt, row, principal, classes, state, evidence, undefined,
          fence ? { sql: `(${fence.sql}) AND ${held.sql}`, values: [...fence.values, ...held.values] } : held)
        if (!started && !saved.evidence.effect && (await policyState(rt)).revision !== state.revision) {
          // Another policy arrived while this one decided, and nothing has started: decide again under the same lease.
          locked = false
          return await executeApproval(rt, id, saved, approvals, lease, ownerResponse, shown)
        }
        if (!started) throw new Error(principal.consent && (await policyState(rt)).revoked.consents.includes(principal.consent) ? 'consent_revoked' : 'decision_busy')
        await releaseDecision(rt, row.id); locked = false
        const run = await runTool(rt, tool, saved.args, principal, result, saved.door, approvers, row.id, saved.evidence.effect, undefined, ownerResponse, undefined, held)
        result = run.result; effects = run.effects
      }
    }
  } catch (cause) {
    const revisionConflict = cause instanceof ToolRefusal && cause.code === 'revision_conflict'
    if (cause instanceof ToolRefusal && (locked || revisionConflict)) result.fields = cause.details
    result = { ...result, outcome: 'refused', code: cause instanceof ToolRefusal && (locked || revisionConflict || rt.options.companyPolicy && ['company_policy_invalid', 'company_policy_unavailable'].includes(cause.code)) ? cause.code : cause instanceof Error && ['decision_busy', 'approval_evidence_changed', 'consent_revoked'].includes(cause.message) ? cause.message : UNKNOWN }
  } finally { if (locked) await releaseDecision(rt, row.id) }
  const current = async () => (await rt.options.db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(id).first<ApprovalRecord>())!
  // The run broke off and cannot say what it did. The tool's own records can.
  if (result.code === UNKNOWN) {
    const now = await settled(rt, await current(), row.id)
    return { state: now.state, code: codeOf(now), settled: true }
  }
  if (result.outcome === 'done') result.receipt = { id: recoverable ? row.id : crypto.randomUUID(), decision_id: saved.decision_id, approval_id: id, prepared_by: preparedBy(saved.principal), approved_by: by }
  result.execution_id = row.id
  const state = result.outcome === 'done' ? 'executed' : 'refused'
  const stored = await retire(rt.options.db, result)
  // Keep the recorded outcome durable before attempting the final audit write. It counts while the request is this run's, also over what a
  // look had to call it meanwhile, and over what closed the request while it was carried out.
  const write = () => rt.options.db.batch([
    rt.options.db.prepare(`UPDATE agent_door_approvals SET state=?,result=${stored.sql} WHERE id=? AND json_extract(saved,'$.tombstone') IS NULL
      AND (version=? AND state IN ('executing','refused') OR version=?+1 AND state='expired' AND result IS NOT NULL)`)
      .bind(state, stored.value, id, shown.version, shown.version),
    ...(saved.key === null ? [] : [rt.options.db.prepare(`UPDATE agent_door_calls SET state=?,outcome=${stored.sql},expires_at=coalesce(expires_at,?) WHERE changes()=1 AND agent=? AND key=? AND decision_id=?`).bind(result.outcome, stored.value, rt.now() + REPLAY_WINDOW_MS, saved.principal.agent.id, saved.claimKey ?? saved.key, saved.decision_id)]),
    // The policy ruled the act out before it began, so this yes leaves nothing standing, as when it is given under that policy.
    ...(ungrant ? [rt.options.db.prepare("DELETE FROM agent_door_standing_approvals WHERE granted_by_approval=? AND EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=? AND json_extract(result,'$.execution_id')=?)").bind(id, id, row.id)] : []),
  ])
  const kept = await write().then(([written]) => written!.meta.changes > 0, async cause => {
    // Only the answer may have been lost: then the outcome of this run is there.
    if (executionOf(await current()) !== row.id) throw cause
    return true
  })
  const now = kept ? null : await current()
  // The tool's own record already ended it as done (committed-result.ts), and this run adds its audit to that. Anything else has overtaken it.
  if (now && !(recoverable && now.state === 'executed')) return { state: now.state, code: codeOf(now), settled: true }
  if (row.outcome === 'running') row.outcome = result.outcome
  outcomeRow(row, result); row.approval = { id, by }
  await audit(rt, row, evidence, recoverable)
  await appendEvents(rt, effects.map(effect => ({ ...effect, actor: { kind: 'agent', ...preparedBy(saved.principal) } })), row.id)
  return now ? { state: now.state } : { state, code: result.code }
}

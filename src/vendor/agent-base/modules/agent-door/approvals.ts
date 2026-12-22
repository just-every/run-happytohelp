import { enrollOwnerResponse, inspectOwnerResponse, type NativeOwnerResponse } from './owner-response.ts'
import { grantDecisionFence } from './effect-admission.ts'
import { policyState } from './policy-store.ts'
import { retire } from './retired-refs.ts'
import { erasedResult } from './erasure.ts'
import type { Evidence } from './audit.ts'
import { auditInsert, decidePolicy, recoverAudit, type AuditRow } from './audit.ts'
import { reason } from './page-words.ts'
import type { Decision } from './policy/decide.ts'
import type { PolicyDocument } from './policy/document.ts'
import type { ClassAndFacts, CallResult, CompanyPolicyDecision, Person, PolicyState, Principal, Runtime, ToolContext, ToolDefinition, ApprovalDisplaySummary } from './types.ts'
import { appendEvents } from './events.ts'
import { error, json } from './errors.ts'
import { matchingRefs, preparedBy, businessRole } from './people.ts'
import { admitYes, executeApproval, policyGuard, unmarked } from './approval-execution.ts'
import { activeStanding, grantStatements, sameApprover, standingYes, yesUnder, type StandingKind } from './standing.ts'

export interface SavedApproval {
  decision_id: string; revision: number | null; tool: string; args: Record<string, unknown>; digest: string; key: string | null; claimKey?: string | null
  classes: ClassAndFacts[]; principal: Principal; approvers: string[]; expires_at: string; door: ToolContext['door']; evidence: Evidence
  result: CallResult; expected_revision?: string | number; summary: ApprovalDisplaySummary; summary_sha256: string
  /** This is the first ask of a kind: his yes also lets the manager send the kind until he takes it back. */
  standing?: StandingKind
}
interface ApprovalRecord { id: string; state: string; saved: string; approvals: string; result: string | null; version: number }
export interface ApprovalMark { ref: string; person: string; name: string; at: string; owner_response_until?: number }
export async function openApproval(rt: Runtime, saved: SavedApproval, guarded?: {row: AuditRow; fence:import('./effect-types.ts').EffectGuard}) {
  const erased = await rt.options.db.prepare("SELECT json_extract(row,'$.tombstone') AS tombstone FROM agent_door_audit WHERE id=?").bind(saved.decision_id).first<{ tombstone: string | null }>()
  if (erased?.tombstone) return erasedResult(JSON.parse(erased.tombstone))
  const id = crypto.randomUUID(), requestState = crypto.randomUUID()
  const approval = { id, url: `${rt.options.origin}/agents/approvals/${id}`, expires_at: saved.expires_at }
  saved.result = { ...saved.result, outcome: 'pending', approval, requestState }
  const enrollment = guarded && await enrollOwnerResponse(rt,saved)
  if (enrollment) saved.evidence.effect!.ownerResponse = 'named-native-owner'
  const stored = await retire(rt.options.db, saved)
  if (guarded) {
    const db = rt.options.db, {row} = guarded
    const fence = enrollment ? {sql:'('+guarded.fence.sql+') AND ('+enrollment.sql+')',
      values:[...guarded.fence.values,...enrollment.values]} : guarded.fence
    if (!saved.claimKey) return {...saved.result, outcome:'refused' as const, code:'idempotency_key_required',approval:undefined}
    row.outcome = 'pending'
    row.approval = {id,by:[]}
    const outcome = await retire(db,saved.result)
    const [opened] = await db.batch([
      db.prepare(`INSERT INTO agent_door_approvals(id,state,saved) SELECT ?,'pending',${stored.sql}
        WHERE (${fence.sql}) AND EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND decision_lock=? AND decision_until>?)
        AND NOT EXISTS(SELECT 1 FROM agent_door_audit WHERE id IN (?,?) AND json_extract(row,'$.tombstone') IS NOT NULL)`)
        .bind(id,stored.value,...fence.values,row.id,rt.now(),row.id,row.operation_id),
      db.prepare(`INSERT INTO agent_door_calls(agent,key,digest,decision_id,created_at,state,outcome)
        SELECT ?,?,?,?,?,'pending',${outcome.sql} WHERE EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=?)`)
        .bind(saved.principal.agent.id,saved.claimKey,saved.digest,row.id,rt.now(),outcome.value,id),
      await auditInsert(rt,row,saved.evidence),
    ])
    if (!opened.meta.changes) {
      row.outcome = 'refused'; row.approval = null
      return {outcome:'refused' as const, code:'approval_evidence_changed', decision:saved.result.decision}
    }
    return saved.result
  }
  await rt.options.db.prepare(`INSERT INTO agent_door_approvals(id,state,saved) SELECT ?,?,${stored.sql} WHERE NOT EXISTS(SELECT 1 FROM agent_door_audit WHERE id=? AND json_extract(row,'$.tombstone') IS NOT NULL)`).bind(id, 'pending', stored.value, saved.decision_id).run()
  return saved.result
}
export async function approvalReplay(rt: Runtime, result: CallResult): Promise<CallResult> {
  if (!result.approval) return result
  const row = await rt.options.db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(result.approval.id).first<ApprovalRecord>()
  if (!row) return { ...result, outcome: 'refused', code: 'approval_expired' }
  const saved: SavedApproval = JSON.parse(row.saved)
  if (row.result) {
    const completed: CallResult = JSON.parse(row.result)
    if (completed.execution_id) await recoverAudit(rt, completed.execution_id, completed)
    return completed
  }
  if (row.state === 'rejected') return { ...result, outcome: 'refused', code: 'approval_rejected' }
  if (row.state === 'expired' || rt.now() >= Date.parse(saved.expires_at)) return { ...result, outcome: 'refused', code: 'approval_expired' }
  // The request still waits for its own answer. Name his standing approval of the kind, so the agent knows it may also
  // act on the record afresh; the waiting words are then refused because the record has moved on.
  const business = saved.standing && rt.options.trust && (await policyState(rt)).business
  const stands = business && await activeStanding(rt, saved.standing!.surface, business, rt.options.trust!.installationId)
  return stands ? { ...result, approval: { ...result.approval, ...{ standing_approval: stands.id } } } : result
}
export function approvalView(rt: Runtime, row: ApprovalRecord) {
  const saved: SavedApproval = JSON.parse(row.saved)
  if ((saved as SavedApproval & { tombstone?: object }).tombstone) return { id: row.id, decision_id: '', revision: null, state: row.state, code: 'subject_erased',
    summary: {}, summary_sha256: '', tool: saved.tool, classes: [] as ClassAndFacts[], approvers: [] as string[], approvals: [],
    expires_at: saved.expires_at, prepared_by: { agent: { id: '', name: '' }, for: { id: '', name: '' }, label: '' }, rules: [] as Array<{ class: string; rule: string | null; do: string }> }
  return { id: row.id, decision_id: saved.decision_id, revision: saved.revision, state: row.state === 'pending' && rt.now() >= Date.parse(saved.expires_at) ? 'expired' : row.state === 'executing' ? 'pending' : row.state,
    code: row.result ? JSON.parse(row.result).code ?? null : null, summary: saved.summary, summary_sha256: saved.summary_sha256,
    tool: saved.tool, classes: saved.classes, approvers: saved.approvers, approvals: JSON.parse(row.approvals), expires_at: saved.expires_at,
    prepared_by: preparedBy(saved.principal), rules: saved.result.decision?.classes.map(({ class: cls, rule, do: action }) => ({ class: cls, rule, do: action })),
    ...(saved.standing ? { standing: { surface: saved.standing.surface, words: standingWords(rt, saved) } } : {}) }
}
/** Why a request that still waits is over under a newer policy, as the yes would find, or null while the yes still counts. */
export async function waitingOver(rt: Runtime, id: string, tool: ToolDefinition, document: PolicyDocument, decision: Decision, company?: CompanyPolicyDecision) {
  const row = await rt.options.db.prepare('SELECT saved FROM agent_door_approvals WHERE id=?').bind(id).first<{ saved: string }>()
  const saved: SavedApproval | null = row && JSON.parse(row.saved)
  return saved && (await yesUnder(rt, saved, tool, document, decision, ref => sameApprover(rt, saved.approvers, saved.principal.person.id, ref), company)).over
}
/** The request as his yes would now treat it. After a newer policy the words of a first ask say what that policy makes of a yes. */
export async function approvalNow(rt: Runtime, row: ApprovalRecord, state: PolicyState) {
  const view = approvalView(rt, row), saved: SavedApproval = JSON.parse(row.saved)
  if (!('standing' in view) || view.state !== 'pending' || saved.evidence.effect || !state.document || state.revision === saved.revision) return view
  const { principal } = saved, decision = decidePolicy(rt, { document: state.document, revision: state.revision, call: {
    specialist: principal.agent.specialist ?? null, agent: principal.agent.id, classes: saved.classes }, usageToday: () => 0 })
  const { standing, over } = await yesUnder(rt, saved, rt.tools.find(tool => tool.name === saved.tool), state.document, decision,
    ref => sameApprover(rt, saved.approvers, principal.person.id, ref), saved.evidence.company_policy)
  if (standing) return view
  return { ...view, standing: { surface: saved.standing!.surface, words: over
    ? `The company policy has changed since this was asked. As it is now, a yes would not carry this out: ${reason(over)}.`
    : 'Your yes covers only this one. The company policy now asks you each time.' } }
}
const standingWords = (rt: Runtime, saved: SavedApproval) => rt.tools.find(tool => tool.name === saved.tool)?.standing?.words[saved.standing!.surface] ?? null
export const canReadApproval = async (rt: Runtime, person: Person, saved: SavedApproval) => (saved as any).tombstone ? !!businessRole(rt.options.people, person) : person.id === saved.principal.person.id || (await matchingRefs(rt, person, saved.principal.person.id, saved.approvers)).length > 0
export async function approvalDoor(rt: Runtime, request: Request, person: Person, id?: string, action?: string): Promise<Response> {
  if (!id) {
    if (request.method !== 'GET') return error('method_not_allowed', 405)
    // An ask can wait for weeks: newer requests never push one that still waits off the owner's page.
    const rows = (await rt.options.db.prepare(`SELECT * FROM agent_door_approvals WHERE rowid IN (SELECT rowid FROM agent_door_approvals
      ORDER BY (state='pending' AND json_extract(saved,'$.expires_at')>?) DESC,rowid DESC LIMIT 200) ORDER BY rowid DESC`)
      .bind(new Date(rt.now()).toISOString()).all<ApprovalRecord>()).results
    const state = await policyState(rt)
    const visible = await Promise.all(rows.map(async row => await canReadApproval(rt, person, JSON.parse(row.saved)) ? approvalNow(rt, row, state) : null))
    return json({ approvals: visible.filter(row => row !== null) })
  }
  const row = await rt.options.db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(id).first<ApprovalRecord>()
  if (!row) return error('not_found', 404)
  const saved: SavedApproval = JSON.parse(row.saved)
  if (!await canReadApproval(rt, person, saved)) return error('forbidden', 403)
  if ((saved as any).tombstone && request.method !== 'GET') return error('subject_erased', 409)
  if (request.method === 'GET' && !action) return json({ approval: await approvalNow(rt, row, await policyState(rt)) })
  if (request.method !== 'POST' || !['approve', 'reject'].includes(action ?? '')) return error('method_not_allowed', 405)
  let body: { revision?: unknown; summary_sha256?: unknown }
  try { body = await request.json() } catch { return error('invalid_arguments') }
  if (body.summary_sha256 !== saved.summary_sha256) return error('approval_summary_mismatch', 409)
  if (body.revision !== saved.revision) return error('revision_conflict', 409, { current_revision: saved.revision })
  if (row.state === 'expired' || rt.now() >= Date.parse(saved.expires_at) && row.state === 'pending') {
    await rt.options.db.prepare("UPDATE agent_door_approvals SET state='expired' WHERE id=? AND state='pending'").bind(id).run()
    return error('approval_expired', 409)
  }
  const refs = await matchingRefs(rt, person, saved.principal.person.id, saved.approvers)
  if (!refs.length) return error('forbidden', 403)
  if (row.state !== 'pending') return json({ approval: approvalView(rt, row) })
  const answer = (lease?: string, state?: PolicyState) => answerApproval(rt, person, row, saved, refs, lease, state)
  return action === 'approve' ? admitYes(rt, answer) : answer()
}
/** His answer to one waiting request. A yes holds the decision lease; a no needs none. */
async function answerApproval(rt: Runtime, person: Person, row: ApprovalRecord, saved: SavedApproval, refs: string[], lease?: string, state?: PolicyState): Promise<Response> {
  const id = row.id, approvals: ApprovalMark[] = JSON.parse(row.approvals)
  let guard: import('./effect-types.ts').EffectGuard | undefined
  let ownerResponse: NativeOwnerResponse | undefined
  if (saved.evidence.effect) {
    const bound = saved.evidence.effect
    try {
      const continuation = await inspectOwnerResponse(rt,id,saved,person)
      if (continuation) {
        guard = continuation.guard
        ownerResponse = {id,saved,person,actBy:continuation.actBy}
      } else {
        const member = await rt.options.people.businessMember?.(person)
        if (member?.role !== 'owner' || member.id !== bound.owner) return error('approval_evidence_changed',409)
        guard = await grantDecisionFence(rt,await policyState(rt),saved.principal,bound,person.id,Date.parse(saved.expires_at))
      }
    } catch { return error('approval_evidence_changed',409) }
  }
  if (state && !guard) guard = policyGuard(rt, state)
  const unsatisfied = refs.filter(ref => !approvals.some(mark => mark.ref === ref))
  if (!unsatisfied.length) return json({ approval: approvalView(rt, row) })
  if (lease) approvals.push(...unsatisfied.map(ref => ({ ref, person: person.id, name: person.name, at: new Date(rt.now()).toISOString(), ...(ownerResponse ? {owner_response_until:ownerResponse.actBy} : {}) })))
  const complete = !!lease && saved.approvers.every(ref => approvals.some(mark => mark.ref === ref))
  const nextState = !lease ? 'rejected' : complete ? 'executing' : 'pending'
  const stored = await retire(rt.options.db, approvals)
  const mark = rt.options.db.prepare(`UPDATE agent_door_approvals SET state=?,approvals=${stored.sql},version=version+1 WHERE id=? AND version=? AND state=?${guard ? ' AND '+guard.sql : ''}`)
    .bind(nextState, stored.value, id, row.version, 'pending', ...guard?.values ?? [])
  const standing = complete && !ownerResponse ? await standingYes(rt, saved, person) : null
  const [changed] = standing ? await rt.options.db.batch([mark, ...grantStatements(rt, { id, version: row.version + 1 }, standing.kind,
    standing.business, standing.installation, person.id)]) : [await mark.run()]
  if (!changed!.meta.changes) return state ? unmarked(rt, state) : error('approval_conflict', 409)
  const final = complete ? await executeApproval(rt, id, saved, approvals, lease, ownerResponse) : { state: nextState, code: undefined }
  await appendEvents(rt, [{ type: 'approval.decided', uri: `${rt.options.origin}/agents/approvals/${id}`, actor: { kind: 'person', person: { id: person.id, name: person.name } }, data: { decision_id: saved.decision_id, classes: saved.classes, decision: 'approval', state: final.state, ...(final.code ? { code: final.code } : {}) } }], saved.decision_id)
  const current = (await rt.options.db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(id).first<ApprovalRecord>())!
  return json({ approval: approvalView(rt, current) })
}

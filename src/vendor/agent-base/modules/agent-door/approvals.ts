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
import { appendEvents, decidedEvent } from './events.ts'
import { INTERRUPTED, keepUnused, settled, settleListed, type Returned } from './interrupted.ts'
import { error, json } from './errors.ts'
import { matchingRefs, preparedBy, businessRole } from './people.ts'
import { unproven } from './person-proof.ts'
import { admitYes, EFFECT_CHANGED, executeApproval, policyGuard, type ShownYes } from './approval-execution.ts'
import { chosenEnd, endChoices } from './standing-end.ts'
import { activeStanding, grantStatements, sameApprover, standingYes, yesEffect, yesUnder, type StandingKind } from './standing.ts'

export interface SavedApproval {
  decision_id: string; revision: number | null; tool: string; args: Record<string, unknown>; digest: string; key: string | null; claimKey?: string | null
  classes: ClassAndFacts[]; principal: Principal; approvers: string[]; expires_at: string; door: ToolContext['door']; evidence: Evidence
  result: CallResult; expected_revision?: string | number; summary: ApprovalDisplaySummary; summary_sha256: string
  /** This is the first ask of a kind: his yes also lets the manager send the kind until he takes it back. */
  standing?: StandingKind
  /** An earlier yes that carried nothing out: its run was interrupted, or it could not be used. */
  returned?: Returned
}
export interface ApprovalRecord { id: string; state: string; saved: string; approvals: string; result: string | null; version: number }
export interface ApprovalMark { ref: string; person: string; name: string; at: string; owner_response_until?: number
  /** The last day the standing approval this yes gave holds. */
  until?: string
  /** The run this yes began, by the audit row it writes before it does anything. */
  run?: string }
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
  const found = await rt.options.db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(result.approval.id).first<ApprovalRecord>()
  if (!found) return { ...result, outcome: 'refused', code: 'approval_expired' }
  const row = await settled(rt, found)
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
/** What a yes would let stand, in words, with the last day it proposes and the others he may choose. */
interface StandingShown { surface: string; words: string | null; until?: string; until_choices?: string[] }
export function approvalView(rt: Runtime, row: ApprovalRecord) {
  const saved: SavedApproval = JSON.parse(row.saved)
  if ((saved as SavedApproval & { tombstone?: object }).tombstone) return { id: row.id, decision_id: '', revision: null, state: row.state, code: 'subject_erased',
    summary: {}, summary_sha256: '', tool: saved.tool, classes: [] as ClassAndFacts[], approvers: [] as string[], approvals: [],
    expires_at: saved.expires_at, prepared_by: { agent: { id: '', name: '' }, for: { id: '', name: '' }, label: '' }, rules: [] as Array<{ class: string; rule: string | null; do: string }> }
  const state = row.state === 'pending' && rt.now() >= Date.parse(saved.expires_at) ? 'expired' : row.state === 'executing' ? 'pending' : row.state
  return { id: row.id, decision_id: saved.decision_id, revision: saved.revision, state,
    code: row.result ? JSON.parse(row.result).code ?? null : null, summary: saved.summary, summary_sha256: saved.summary_sha256,
    tool: saved.tool, classes: saved.classes, approvers: saved.approvers, approvals: JSON.parse(row.approvals), expires_at: saved.expires_at,
    prepared_by: preparedBy(saved.principal), rules: saved.result.decision?.classes.map(({ class: cls, rule, do: action }) => ({ class: cls, rule, do: action })),
    ...(saved.returned && row.state === 'pending' ? { returned: saved.returned } : {}),
    ...(saved.standing ? { standing: { surface: saved.standing.surface, words: standingWords(rt, saved) } as StandingShown } : {}) }
}
/** A yes from before the person could read that an earlier one was interrupted: an older page, or that same yes arriving once more. It
 * is not used, and shows the request again. */
export async function unreadReturn(rt: Runtime, row: ApprovalRecord, person: Person, named: unknown): Promise<Response | null> {
  const { returned }: SavedApproval = JSON.parse(row.saved)
  if (row.state !== 'pending' || !returned || named === returned.again_from) return null
  return error(INTERRUPTED, 409, { reason: returned.message, approval: await approvalNow(rt, row, await policyState(rt), person) })
}
/** Why a request that still waits is over under a newer policy, as the yes would find, or null while the yes still counts. */
export async function waitingOver(rt: Runtime, id: string, tool: ToolDefinition, document: PolicyDocument, decision: Decision, company?: CompanyPolicyDecision) {
  const row = await rt.options.db.prepare('SELECT saved FROM agent_door_approvals WHERE id=?').bind(id).first<{ saved: string }>()
  const saved: SavedApproval | null = row && JSON.parse(row.saved)
  return saved && (await yesUnder(rt, saved, tool, document, decision, ref => sameApprover(rt, saved.approvers, saved.principal.person.id, ref), company)).over
}
/** The request as his yes would now treat it. `yes` names what it would do and goes back with his answer; the words of a first
 * ask say the same. */
export async function approvalNow(rt: Runtime, row: ApprovalRecord, state: PolicyState, reader: Person) {
  const view = approvalView(rt, row), saved: SavedApproval = JSON.parse(row.saved)
  if (view.state !== 'pending' || (saved as SavedApproval & { tombstone?: object }).tombstone) return view
  const decides = (await matchingRefs(rt, reader, saved.principal.person.id, saved.approvers)).length > 0
  const { yes, over } = await yesEffect(rt, saved, state, decides ? reader : undefined)
  if (!('standing' in view) || !over && yes !== 'standing' && onlyOnce(rt, saved)) return { ...view, yes }
  if (yes === 'standing') {
    const [until, ...others] = endChoices(rt.tools.find(tool => tool.name === saved.tool), rt.now()) ?? []
    return { ...view, yes, standing: { ...view.standing!, ...(until ? { until, until_choices: [until, ...others].sort() } : {}) } as StandingShown }
  }
  return { ...view, yes, standing: { surface: saved.standing!.surface, words: over
    ? `The company policy has changed since this was asked. As it is now, a yes would not carry this out: ${reason(over)}.`
    : 'Your yes covers only this one. The company policy now asks you each time.' } }
}
/** A request whose yes can never cover more than itself, so there is nothing to mistake. */
const onlyOnce = (rt: Runtime, saved: SavedApproval) => !saved.standing || rt.tools.find(tool => tool.name === saved.tool)?.standing?.once === true

/** His yes to a first ask counts only for the effect his page showed him. `shown` is what his answer names; a caller or an open
 * page of an older version names none, and is sent back to read it, so nobody gains a lasting approval he was not shown.
 * A policy that rules the act out closes the request and says why, whatever the page said. The answer is the refusal, with
 * nothing used up, or the yes to mark, for an act that a later policy makes the door decide again. */
export async function admitEffect(rt: Runtime, row: ApprovalRecord, saved: SavedApproval, person: Person, state: PolicyState, shown: unknown): Promise<Response | ShownYes> {
  const { yes } = await yesEffect(rt, saved, state, person)
  if (yes === shown || yes === 'none' || shown === undefined && onlyOnce(rt, saved)) return { yes, seq: state.seq, version: row.version + 1, approvals: row.approvals }
  return error(shown === undefined ? 'approval_summary_mismatch' : EFFECT_CHANGED, 409, { approval: await approvalNow(rt, row, state, person) })
}
/** Why a yes was not marked, or was taken back: nothing is used up. A new policy that changes its effect shows him the request again. */
export async function unusedYes(rt: Runtime, id: string, person: Person, state: PolicyState, shown: unknown): Promise<Response> {
  const now = await policyState(rt)
  if (now.seq === state.seq) return error('approval_conflict', 409)
  const row = await rt.options.db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(id).first<ApprovalRecord>()
  const admitted = row?.state === 'pending' ? await admitEffect(rt, row, JSON.parse(row.saved), person, now, shown) : null
  return admitted instanceof Response ? admitted : error('decision_busy', 409)
}
const standingWords = (rt: Runtime, saved: SavedApproval) => rt.tools.find(tool => tool.name === saved.tool)?.standing?.words[saved.standing!.surface] ?? null
export const canReadApproval = async (rt: Runtime, person: Person, saved: SavedApproval) => (saved as any).tombstone ? !!businessRole(rt.options.people, person) : person.id === saved.principal.person.id || (await matchingRefs(rt, person, saved.principal.person.id, saved.approvers)).length > 0
export async function approvalDoor(rt: Runtime, request: Request, person: Person, id?: string, action?: string): Promise<Response> {
  if (!id) {
    if (request.method !== 'GET') return error('method_not_allowed', 405)
    // An ask can wait for weeks: newer requests never push one that still waits off the owner's page.
    const read = async () => (await rt.options.db.prepare(`SELECT * FROM agent_door_approvals WHERE rowid IN (SELECT rowid FROM agent_door_approvals
      ORDER BY (state='pending' AND json_extract(saved,'$.expires_at')>?) DESC,rowid DESC LIMIT 200) ORDER BY rowid DESC`)
      .bind(new Date(rt.now()).toISOString()).all<ApprovalRecord>()).results
    let rows = await read()
    if (await settleListed(rt, rows)) rows = await read()
    const state = await policyState(rt)
    const visible = await Promise.all(rows.map(async row => await canReadApproval(rt, person, JSON.parse(row.saved)) ? approvalNow(rt, row, state, person) : null))
    return json({ approvals: visible.filter(row => row !== null) })
  }
  const found = await rt.options.db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(id).first<ApprovalRecord>()
  if (!found) return error('not_found', 404)
  if (!await canReadApproval(rt, person, JSON.parse(found.saved))) return error('forbidden', 403)
  const row = await settled(rt, found), saved: SavedApproval = JSON.parse(row.saved)
  if ((saved as any).tombstone && request.method !== 'GET') return error('subject_erased', 409)
  if (request.method === 'GET' && !action) return json({ approval: await approvalNow(rt, row, await policyState(rt), person) })
  if (request.method !== 'POST' || !['approve', 'reject'].includes(action ?? '')) return error('method_not_allowed', 405)
  let body: { revision?: unknown; summary_sha256?: unknown; yes?: unknown; until?: unknown; again_from?: unknown }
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
  const unshown = await unproven(rt, request) ?? (action === 'approve' ? await unreadReturn(rt, row, person, body.again_from) : null)
  if (unshown) return unshown
  const answer = (lease?: string, state?: PolicyState) => answerApproval(rt, person, row, saved, refs, body, lease, state)
  return action === 'approve' ? keepingUnused(rt, person, row, () => admitYes(rt, answer)) : answer()
}
/** His yes to a request that waits. One that did nothing is written on the request before he is answered (interrupted.ts). */
export async function keepingUnused(rt: Runtime, person: Person, row: ApprovalRecord, yes: () => Promise<Response>): Promise<Response> {
  let answered: Response
  try { answered = await yes() } catch (cause) { await keepUnused(rt, row).catch(() => undefined); throw cause }
  if (answered.status !== 409) return answered
  const { code, approval } = await answered.clone().json() as { code: string; approval?: object }
  if (!await keepUnused(rt, row, code) || !approval) return answered
  const now = await rt.options.db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(row.id).first<ApprovalRecord>()
  return error(code, 409, { approval: await approvalNow(rt, now!, await policyState(rt), person) })
}
/** His answer to one waiting request. A yes holds the decision lease; a no needs none. */
async function answerApproval(rt: Runtime, person: Person, row: ApprovalRecord, saved: SavedApproval, refs: string[], { yes: shown, until: end }: { yes?: unknown; until?: unknown }, lease?: string, state?: PolicyState): Promise<Response> {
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
  const marked = state && await admitEffect(rt, row, saved, person, state, shown)
  if (marked instanceof Response) return marked
  const complete = !!lease && saved.approvers.every(ref => approvals.some(mark => mark.ref === ref) || unsatisfied.includes(ref))
  const standing = complete && state && !ownerResponse ? await standingYes(rt, saved, person, state) : null
  const choices = standing && endChoices(rt.tools.find(tool => tool.name === saved.tool), rt.now()), until = choices && chosenEnd(choices, end, rt.now())
  if (choices && !until) return error('standing_end_invalid', 400)
  if (lease) approvals.push(...unsatisfied.map(ref => ({ ref, person: person.id, name: person.name, at: new Date(rt.now()).toISOString(), ...(ownerResponse ? {owner_response_until:ownerResponse.actBy} : {}), ...(until ? { until } : {}), ...(complete ? { run: lease } : {}) })))
  const nextState = !lease ? 'rejected' : complete ? 'executing' : 'pending'
  const stored = await retire(rt.options.db, approvals)
  const mark = rt.options.db.prepare(`UPDATE agent_door_approvals SET state=?,approvals=${stored.sql},version=version+1 WHERE id=? AND version=? AND state=?${guard ? ' AND '+guard.sql : ''}`)
    .bind(nextState, stored.value, id, row.version, 'pending', ...guard?.values ?? [])
  const [changed] = standing ? await rt.options.db.batch([mark, ...grantStatements(rt, { id, version: row.version + 1 }, standing.kind,
    standing.business, standing.installation, person.id)]) : [await mark.run()]
  if (!changed!.meta.changes) return state ? unusedYes(rt, id, person, state, shown) : error('approval_conflict', 409)
  const final = complete ? await executeApproval(rt, id, saved, approvals, lease, ownerResponse, marked!) : { state: nextState, code: undefined, settled: undefined }
  if (final.code === EFFECT_CHANGED) return unusedYes(rt, id, person, state!, shown)
  if (!final.settled) await appendEvents(rt, [decidedEvent(rt, id, saved, person, final.state, final.code)], saved.decision_id)
  const current = (await rt.options.db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(id).first<ApprovalRecord>())!
  return json({ approval: approvalView(rt, current) })
}

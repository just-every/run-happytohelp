import type { ApprovalMark, ApprovalRecord, SavedApproval } from './approvals.ts'
import { audit, auditInsert, newAudit, outcomeRow, type AuditRow, type Evidence } from './audit.ts'
import { REPLAY_WINDOW_MS } from './erasure.ts'
import { ToolRefusal } from './errors.ts'
import { appendEvents, decidedEvent } from './events.ts'
import { context, type Effect } from './execution.ts'
import { validateSchema } from './json-schema.ts'
import { preparedBy } from './people.ts'
import { savedPrincipal } from './principal.ts'
import { savedTool } from './resource-tool.ts'
import { retire } from './retired-refs.ts'
import type { CallResult, Runtime, ToolDefinition } from './types.ts'

/** A run that has said nothing for this long is looked for. Silence alone says nothing about what it did. */
const QUIET_MS = 60_000
/** A yes that certainly carried nothing out: the request waits for the person again. */
export const INTERRUPTED = 'approval_interrupted'
/** The recorded end of a yes whose outcome nobody knows. A later proof that it was done still counts. */
export const UNKNOWN = 'execution_failed'
/** Why the last yes carried nothing out. An Approve names `again_from`, so none given before the person could read this counts. */
export interface Returned { code: typeof INTERRUPTED; message: string; again_from: string; at: string }
const unusedBecause: Record<string, string> = {
  approval_effect_changed: 'Something it depends on had changed meanwhile.',
  policy_unavailable: 'The company policy could not be confirmed at that moment.',
  decision_busy: 'Other decisions were being made at that moment.',
}
/** Writes on a waiting request that a yes to it did nothing. Bind `value`. An erased record keeps nothing new. */
export function returnedUnused(rt: Runtime, code?: string) {
  const at = new Date(rt.now()).toISOString()
  const returned: Returned = { code: INTERRUPTED, message: unusedBecause[code ?? ''] ?? 'It could not be carried out at that moment.', again_from: at, at }
  return { sql: "saved=CASE WHEN json_extract(saved,'$.tombstone') IS NULL THEN json_set(saved,'$.returned',json(?)) ELSE saved END", value: JSON.stringify(returned) }
}
/** A yes that was refused before it was marked leaves the request waiting as it was. Without this nobody could tell it from one that was
 * never answered, and his Business would select that yes for him again. Each one counts as new, also after an earlier return. */
export async function keepUnused(rt: Runtime, row: Pick<ApprovalRecord, 'id' | 'version'>, code?: string): Promise<boolean> {
  const waits = returnedUnused(rt, code), kept = await rt.options.db.prepare(`UPDATE agent_door_approvals SET ${waits.sql},version=version+1
    WHERE id=? AND version=? AND state='pending' AND json_extract(saved,'$.tombstone') IS NULL`)
    .bind(waits.value, row.id, row.version).run()
  return kept.meta.changes === 1
}

type Run = { id: string; row: AuditRow; evidence: Evidence | undefined }
type Found = { result: unknown; resources?: CallResult['resources']; effects: Effect[] } | { refusal: ToolRefusal }
export const codeOf = (row: Pick<ApprovalRecord, 'result'>): string | undefined => row.result ? JSON.parse(row.result).code : undefined
export const executionOf = (row: Pick<ApprovalRecord, 'result'>): string | undefined => row.result ? JSON.parse(row.result).execution_id : undefined

/** What the agent reads of a yes whose outcome nobody knows. */
export const unknownResult = (held: CallResult): CallResult => ({ ...held, outcome: 'refused', code: UNKNOWN,
  fields: { reason: 'The person said yes, and the app was interrupted while it carried this out. It cannot tell whether it was done. Do not do it again: look at the record itself first, and ask the person.' } })

/** Look again at a yes whose run never said how it ended. Nothing is carried out here. The request
 * - waits for the person again where the run never began: it can only begin while it holds the request (approval-execution.ts);
 * - ends as done or refused, or waits again, where the tool's own records prove it;
 * - and otherwise ends as unknown. It is never tried again, and a late answer of the run itself still counts.
 * `ended`: a run that has just broken off, which needs no minute of silence. */
export async function settled(rt: Runtime, row: ApprovalRecord, ended?: string): Promise<ApprovalRecord> {
  return await look(rt, row, ended) ? await rt.options.db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(row.id).first<ApprovalRecord>() ?? row : row
}
/** True when the request has to be read again. */
async function look(rt: Runtime, row: ApprovalRecord, ended?: string): Promise<boolean> {
  const { db } = rt.options, marks: ApprovalMark[] = JSON.parse(row.approvals), last = marks.at(-1)
  const running = row.state === 'executing', unknown = row.state === 'refused' && codeOf(row) === UNKNOWN
  // Something else closed the request while the yes was carried out, and that says nothing about what was done.
  const closed = row.state === 'expired' && row.result !== null
  if (!last || !running && !unknown && !closed) return false
  if (!unknown && !(ended && last.run === ended) && rt.now() - Date.parse(last.at) < QUIET_MS) return false
  const saved: SavedApproval & { tombstone?: object } = JSON.parse(row.saved)
  if (saved.tombstone) return false
  const run = await runOf(rt, row.id, saved, last)
  if (!run) {
    if (running) await giveBack(rt, row, saved, marks, last, 'It was interrupted before it started.')
    return running
  }
  if (run.row.tombstone) return false
  const tool = savedTool(rt, saved.tool, saved.args, saved.principal)
  if (running && tool?.readOnly) {
    await giveBack(rt, row, saved, marks, last, 'It was interrupted while it read this, and changed nothing.', run)
    return true
  }
  try {
    let found = await recorded(rt, tool, saved, marks, last)
    // The yes of an earlier version names no run, and that version does not ask at its writes whether the request is still its own.
    if (found === 'nothing' && running && last.run) {
      const taken = await db.prepare("UPDATE agent_door_approvals SET version=version+1 WHERE id=? AND state='executing' AND version=?").bind(row.id, row.version).run()
      if (!taken.meta.changes) return true
      // From here on that run writes nothing more. What it wrote until now, a second look finds.
      row = { ...row, version: row.version + 1 }
      found = await recorded(rt, tool, saved, marks, last)
      if (found === 'nothing') {
        await giveBack(rt, row, saved, marks, last, 'It was interrupted before anything was done.', run)
        return true
      }
    }
    if (found && found !== 'nothing') await end(rt, row, saved, marks, last, run, found, tool!)
    // Closed meanwhile, the request was no longer the run's either, so that nothing is there says that nothing was done.
    else if (!unknown && !(found && closed && last.run)) await end(rt, row, saved, marks, last, run)
  } catch (cause) {
    // Records that cannot be read now say nothing either way. The next look asks them again.
    console.error('Interrupted approval not settled', cause instanceof Error ? cause.name : 'unknown')
  }
  return true
}

/** The same for the rows of a list, a few at a time. True when the list has to be read again. */
export async function settleListed(rt: Runtime, rows: readonly ApprovalRecord[]): Promise<boolean> {
  let moved = false
  for (const row of rows.filter(row => row.state === 'executing').slice(0, 3)) if ((await settled(rt, row)).state !== row.state) moved = true
  return moved
}

/** The audit row a run writes before it does anything. The yes names it; one of an earlier version is found by its request. */
async function runOf(rt: Runtime, id: string, saved: SavedApproval, last: ApprovalMark): Promise<Run | null> {
  const { db } = rt.options, found = await (last.run ? db.prepare('SELECT id,row,evidence FROM agent_door_audit WHERE id=?').bind(last.run)
    : db.prepare(`SELECT id,row,evidence FROM agent_door_audit WHERE ${earlierRun} ORDER BY sequence DESC LIMIT 1`).bind(saved.decision_id, id))
    .first<{ id: string; row: string; evidence: string | null }>()
  return found && { id: found.id, row: JSON.parse(found.row), evidence: found.evidence ? JSON.parse(found.evidence) : undefined }
}
const earlierRun = `json_extract(row,'$.decision_id')=? AND json_extract(row,'$.approval.id')=? AND json_extract(row,'$.code') IS NOT '${INTERRUPTED}'`

/** What the tool's own records say of the act, read as the call that was approved. */
async function recorded(rt: Runtime, tool: ToolDefinition | undefined, saved: SavedApproval, marks: ApprovalMark[], last: ApprovalMark): Promise<Found | 'nothing' | null> {
  if (!tool) return null
  const effects: Effect[] = [], approvers = [...new Map(marks.map(({ person, name }) => [person, { id: person, name }])).values()]
  const principal = savedPrincipal({ ...saved.principal, operationId: saved.principal.operationId ?? saved.decision_id, idempotencyKey: saved.key }, saved.door)
  const ctx = context(rt, principal, saved.door, effects, approvers)
  const look = async () => {
    if (tool.reconcile) return tool.reconcile(saved.args, ctx, Date.parse(last.at))
    const result = await tool.committedResult?.(saved.args, ctx) ?? null
    return result === null ? null : { result }
  }
  // A refusal means that the record is no longer there to be read, now or later.
  const found = await look().catch(cause => { if (cause instanceof ToolRefusal) return null; throw cause })
  return !found || found === 'nothing' || 'refusal' in found ? found : validateSchema(tool.outputSchema, found.result) ? { ...found, effects } : null
}

const auditedDecision = (row: AuditRow, id: string) => ({ ...(row.company_policy ? { company_policy: row.company_policy } : {}), id, disposition: row.decision, revision: row.revision,
  classes: row.classes.map((item, index) => ({ ...item, ...row.rules[index]! })) })

/** Ends the request as its run would have ended it, or as unknown where nothing could be `found`. Two looks at once end it once. */
async function end(rt: Runtime, row: ApprovalRecord, saved: SavedApproval, marks: ApprovalMark[], last: ApprovalMark, run: Run, found?: Found, tool?: ToolDefinition) {
  const { db } = rt.options, by = [...new Set(marks.map(mark => mark.person))], held = { ...saved.result, decision: auditedDecision(run.row, saved.decision_id) }
  const done = found && 'result' in found ? found : undefined, refusal = found && 'refusal' in found ? found.refusal : undefined
  const result: CallResult = done ? { ...held, outcome: 'done', result: done.result, ...(done.resources ? { resources: done.resources } : {}), untrusted: tool!.untrusted,
    receipt: { id: run.id, decision_id: saved.decision_id, approval_id: row.id, prepared_by: preparedBy(saved.principal), approved_by: by } }
    : refusal ? { ...held, outcome: 'refused', code: refusal.code, fields: refusal.details } : unknownResult(held)
  result.execution_id = run.id
  const state = done ? 'executed' : 'refused', stored = await retire(db, result)
  const [ended] = await db.batch([
    db.prepare(`UPDATE agent_door_approvals SET state=?,result=${stored.sql} WHERE id=? AND state=? AND version=? AND result IS ? AND json_extract(saved,'$.tombstone') IS NULL`)
      .bind(state, stored.value, row.id, row.state, row.version, row.result),
    db.prepare(`UPDATE agent_door_calls SET state=?,outcome=${stored.sql},expires_at=coalesce(expires_at,?) WHERE changes()=1 AND agent=? AND key=? AND decision_id=?`)
      .bind(result.outcome, stored.value, rt.now() + REPLAY_WINDOW_MS, saved.principal.agent.id, saved.claimKey ?? saved.key, saved.decision_id),
  ])
  if (!ended!.meta.changes) return
  run.row.outcome = 'running'; outcomeRow(run.row, result); run.row.approval = { id: row.id, by }
  await audit(rt, run.row, run.evidence, true)
  await appendEvents(rt, (done?.effects ?? []).map(effect => ({ ...effect, actor: { kind: 'agent' as const, ...preparedBy(saved.principal) } })), run.id)
  await appendEvents(rt, [decidedEvent(rt, row.id, saved, { id: last.person, name: last.name }, state, result.code)], saved.decision_id)
}

/** Certain that nothing was done: the yes is given back with what it had reserved, and the request waits as before it, saying why. */
async function giveBack(rt: Runtime, row: ApprovalRecord, saved: SavedApproval, marks: ApprovalMark[], last: ApprovalMark, message: string, run?: Run) {
  const { db } = rt.options, returned: Returned = { code: INTERRUPTED, message, again_from: new Date(rt.now()).toISOString(), at: last.at }
  const [before, waiting] = await Promise.all([retire(db, marks.filter(mark => last.run ? mark.run !== last.run : mark.person !== last.person)), retire(db, { ...saved, returned })])
  const audited = run?.row ?? { ...newAudit(rt, saved.principal, saved.tool, saved.door, null), ...(last.run ? { id: last.run } : {}) }
  if (!run) Object.assign(audited, { decision_id: saved.decision_id, operation_id: saved.principal.operationId ?? saved.decision_id, idempotency_key: saved.key,
    resource: saved.tool === 'resources/read' ? String(saved.args.uri) : saved.summary.nativeTarget ?? null })
  audited.outcome = 'refused'; outcomeRow(audited, { outcome: 'refused', code: INTERRUPTED, decision: null }); audited.approval = { id: row.id, by: [last.person] }
  const given = { sql: "EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=? AND state='pending' AND version=?)", values: [row.id, row.version + 1] }
  const unstarted = run ? { sql: '1', values: [] } : last.run ? { sql: 'NOT EXISTS(SELECT 1 FROM agent_door_audit WHERE id=?)', values: [last.run] }
    : { sql: `NOT EXISTS(SELECT 1 FROM agent_door_audit WHERE ${earlierRun})`, values: [saved.decision_id, row.id] }
  const [changed] = await db.batch([
    db.prepare(`UPDATE agent_door_approvals SET state='pending',result=NULL,version=version+1,approvals=${before.sql},saved=${waiting.sql}
      WHERE id=? AND state='executing' AND version=? AND saved=? AND ${unstarted.sql}`).bind(before.value, waiting.value, row.id, row.version, row.saved, ...unstarted.values),
    // A run that never began gets its audit row here, before the next yes can write one of its own. Of several looks at once, one writes it.
    ...(run ? [] : [await auditInsert(rt, audited, undefined, { sql: 'changes()=1', values: [] })]),
    db.prepare(`DELETE FROM agent_door_usage WHERE decision_id=? AND ${given.sql}`).bind(audited.id, ...given.values),
    // A lasting yes that came with it goes too, as where a yes is taken back at once. One that already sent others stands.
    db.prepare(`DELETE FROM agent_door_standing_approvals WHERE granted_by_approval=? AND ${given.sql}
      AND NOT EXISTS(SELECT 1 FROM agent_door_audit used WHERE used.at>=? AND json_extract(used.evidence,'$.standing')=agent_door_standing_approvals.id)`).bind(row.id, ...given.values, last.at),
    // A run of an earlier version can begin only under the decision lease it took. That has ended, and here it goes.
    ...(last.run ? [] : [db.prepare(`UPDATE agent_door_state SET decision_lock=NULL,decision_until=NULL WHERE id=1 AND decision_until<=? AND ${given.sql}`).bind(rt.now(), ...given.values)]),
  ])
  if (!changed!.meta.changes) return
  if (run) await audit(rt, audited, run.evidence)
  await appendEvents(rt, [decidedEvent(rt, row.id, saved, { id: last.person, name: last.name }, 'pending', INTERRUPTED)], saved.decision_id)
}

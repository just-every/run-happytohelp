import type { ApprovalMark, SavedApproval } from './approvals.ts'
import type { AuditRow, Evidence } from './audit.ts'
import { REPLAY_WINDOW_MS } from './erasure.ts'
import { validateSchema } from './json-schema.ts'
import { preparedBy } from './people.ts'
import { retire } from './retired-refs.ts'
import { reviewInsert } from './reviews.ts'
import type { CallResult, Principal, Runtime, ToolContext, ToolDefinition } from './types.ts'

export interface RecoveryClaim { decision_id: string; created_at: number; outcome: string | null }
interface ApprovalWitness { id: string; state: string; result: string | null; saved: string; approvals: string; execution_id: string }

export async function recoverCommittedResult(rt: Runtime, tool: ToolDefinition, args: Record<string, unknown>, ctx: ToolContext, claim: RecoveryClaim) {
  const expires = claim.created_at + REPLAY_WINDOW_MS
  if (!tool.committedResult || rt.now() >= expires) return null
  const cached: CallResult | null = claim.outcome === null ? null : JSON.parse(claim.outcome)
  if (cached && cached.outcome !== 'pending' && cached.code !== 'execution_failed') return null

  const db = rt.options.db
  const admission = await db.prepare('SELECT row,evidence FROM agent_door_audit WHERE id=?').bind(claim.decision_id).first<{ row: string; evidence: string | null }>()
  if (!admission?.evidence) return null
  const row: AuditRow = JSON.parse(admission.row)
  if (row.tombstone || row.tool !== tool.name || row.sponsor.id !== ctx.person.id || row.agent.id !== ctx.agent.id ||
      row.consent !== (ctx.consent ?? null) || row.client_id !== (ctx.clientId ?? null) || row.idempotency_key !== ctx.idempotencyKey) return null

  const decision = { id: row.id, revision: row.revision, disposition: row.decision,
    classes: row.classes.map((item, index) => ({ ...item, ...row.rules[index] })),
    ...(row.company_policy ? { company_policy: row.company_policy } : {}) }
  const result: CallResult = { outcome: 'done', decision, untrusted: tool.untrusted }
  let approval: ApprovalWitness | null = null
  if (row.decision === 'approval') {
    approval = await db.prepare(`SELECT a.id,a.state,a.result,a.saved,a.approvals,e.id AS execution_id
      FROM agent_door_approvals a JOIN agent_door_audit e ON json_extract(e.row,'$.decision_id')=?
        AND json_extract(e.row,'$.approval.id')=a.id AND json_extract(e.row,'$.tool')=?
      WHERE json_extract(a.saved,'$.decision_id')=? AND json_extract(a.saved,'$.tombstone') IS NULL
        AND json_extract(e.row,'$.tombstone') IS NULL AND e.evidence IS NOT NULL AND json_extract(e.row,'$.code') IS NOT 'approval_interrupted'
        AND (a.state='executing' OR a.state='refused' AND json_extract(a.result,'$.code')='execution_failed')`)
      .bind(row.id, tool.name, row.id).first<ApprovalWitness>()
    if (!approval) return null
    const saved: SavedApproval = JSON.parse(approval.saved), marks: ApprovalMark[] = JSON.parse(approval.approvals)
    if (!saved.approvers.every(ref => marks.some(mark => mark.ref === ref))) return null
    result.approval = saved.result.approval
    result.requestState = saved.result.requestState
    result.execution_id = approval.execution_id
    result.receipt = { id: approval.execution_id, decision_id: row.id, approval_id: approval.id,
      prepared_by: preparedBy(saved.principal), approved_by: [...new Set(marks.map(mark => mark.person))] }
  }

  // The claim identifies which native receipt to read. It cannot prove the mutation.
  const value = await tool.committedResult(args, { ...ctx, operationId: row.operation_id })
  if (value === null || !validateSchema(tool.outputSchema, value)) return null
  result.result = value
  if (row.decision === 'review') result.review = { id: row.id }
  const evidence: Evidence = JSON.parse(admission.evidence)
  return { result, async publish(principal: Principal, key: string) {
    const stored = await retire(db, result)
    const approvalGuard = approval && "AND EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=? AND state=? AND result IS ? AND json_extract(saved,'$.tombstone') IS NULL)"
    const writes = [db.prepare(`UPDATE agent_door_calls SET state='done',outcome=${stored.sql},expires_at=coalesce(expires_at,?)
      WHERE agent=? AND key=? AND decision_id=? AND outcome IS ? AND coalesce(expires_at,?)>?
        AND NOT EXISTS(SELECT 1 FROM agent_door_audit WHERE id IN (?,?,?) AND json_extract(row,'$.tombstone') IS NOT NULL)
        ${approvalGuard ?? ''}`)
      .bind(stored.value, expires, ctx.agent.id, key, row.id, claim.outcome, expires, rt.now(),
        row.id, row.operation_id, result.execution_id ?? row.id, ...(approval ? [approval.id, approval.state, approval.result] : []))]
    if (approval) writes.push(db.prepare(`UPDATE agent_door_approvals SET state='executed',result=${stored.sql} WHERE id=? AND changes()=1`).bind(stored.value, approval.id))
    if (result.review) writes.push(await reviewInsert(rt, result.review.id, { decision_id: row.id, tool: tool.name, classes: evidence.classes,
      principal, reviewers: evidence.document.reviewers ?? [], door: row.door, summary: evidence.reviewSummary }, true, true))
    // The receipt and dependent review or approval transition publish together.
    const [updated] = await db.batch(writes)
    return !!updated!.meta.changes
  } }
}

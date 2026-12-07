import { canonical } from './policy/document.ts'
import { matchingRefs } from './people.ts'
import type { ApprovalMark, SavedApproval } from './approvals.ts'
import type { Evidence } from './audit.ts'
import type { EffectBinding, EffectGuard } from './effect-types.ts'
import type { ApprovalDisplaySummary, Runtime, ToolContext } from './types.ts'

/** Reuse a completed owner decision only for its one predeclared, identical downstream effect. */
export async function dispatchApproval(rt:Runtime, id:string, operation:string, parent:EffectBinding,
  summary:ApprovalDisplaySummary, refs:string[], evidence:Evidence, approvers:ToolContext['approvers']): Promise<EffectGuard | null> {
  const record = await rt.options.db.prepare("SELECT saved,approvals,version FROM agent_door_approvals WHERE id=? AND state='executed'")
    .bind(id).first<{saved:string; approvals:string; version:number}>()
  if (!record) return null
  const saved:SavedApproval = JSON.parse(record.saved), marks:ApprovalMark[] = JSON.parse(record.approvals)
  const ref = 'person:'+parent.owner, mark = marks[0]
  if (saved.decision_id !== operation || saved.evidence?.effect?.fingerprint !== parent.fingerprint ||
      saved.evidence.effect.dispatchFingerprint !== parent.dispatchFingerprint ||
      refs.length !== 1 || refs[0] !== ref || marks.length !== 1 || mark?.ref !== ref ||
      approvers.length !== 1 || approvers[0]?.id !== mark.person ||
      canonical(saved.summary) !== canonical(summary) || canonical(saved.evidence.rules) !== canonical(evidence.rules) ||
      canonical(saved.evidence.company_policy ?? null) !== canonical(evidence.company_policy ?? null) ||
      rt.now() >= Date.parse(saved.expires_at)) return null
  const person = await rt.options.people.person(mark.person)
  if (!person?.active || !(await matchingRefs(rt,person,saved.principal.person.id,refs)).length) return null
  return {sql:`EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=? AND state='executed' AND version=?
    AND json_extract(saved,'$.decision_id')=? AND json_extract(saved,'$.evidence.effect.fingerprint')=?
    AND unixepoch(json_extract(saved,'$.expires_at'))>unixepoch())`,values:[id,record.version,operation,parent.fingerprint]}
}

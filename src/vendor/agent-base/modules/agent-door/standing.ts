import type { Decision } from './policy/decide.ts'
import { scopeFields, type PolicyDocument, type Rule } from './policy/document.ts'
import type { ClassId } from './policy/catalogue.ts'
import type { EffectGuard } from './effect-types.ts'
import type { CompanyPolicyDecision, Runtime, ToolDefinition } from './types.ts'

/**
 * A standing approval: the owner's first yes to one kind of customer send at one tool lets
 * that tool send the kind without asking him again, until he takes it back. The kind is a
 * surface the tool declares in `effectPolicy.standing`. The row stands in only for his own
 * per-call approval: a cap, review, scope or company hold in his policy always keeps deciding.
 */
export interface StandingKind { surface: string; owner: string; rule: string; classes: ClassId[] }
export interface StandingRow {
  id: string; business: string; installation: string; owner: string; native_owner: string; surface: string
  rule: string; classes: string; granted_at: string; granted_by_approval: string
}

const CUSTOMER_SEND = 'customer-send'
const limits = ['max', 'max_per_day', 'counterparty', 'direction'] as const

/** The one eligibility predicate: used at the first ask, the yes, each later call and the signed read. */
export function standingKind(tool: ToolDefinition | undefined, surface: string, document: PolicyDocument | null,
  decision: Pick<Decision, 'result' | 'classes' | 'approvers'>, owner: string | undefined, adopted: readonly string[] | undefined,
  company?: CompanyPolicyDecision | null): StandingKind | null {
  const policy = tool?.effectPolicy
  if (!policy?.standing || !Object.hasOwn(policy.standing, surface) || !policy.surfaces.includes(surface) ||
      !document || !owner || !adopted?.includes(surface) || company && company.decision !== 'allow') return null
  const named = 'person:' + owner
  if (decision.result !== 'approval' || decision.approvers?.length !== 1 || decision.approvers[0] !== named) return null
  const classes = decision.classes.map(item => item.class)
  let ask: Rule | undefined
  for (const item of decision.classes) {
    if (item.class !== CUSTOMER_SEND) { if (item.do !== 'autonomous') return null; continue }
    ask = document.rules.find(rule => rule.id === item.rule)
    if (item.do !== 'approval' || !ask || ask.class !== CUSTOMER_SEND || ask.do !== 'approval' ||
        scopeFields.some(field => ask![field] !== undefined) || ask.approver?.length !== 1 || ask.approver[0] !== named) return null
  }
  if (!ask || document.rules.some(rule => (rule.class === '*' || classes.includes(rule.class as ClassId)) &&
      limits.some(field => rule[field] !== undefined))) return null
  return { surface, owner, rule: ask.id, classes: [...classes].sort() }
}

const activeRow = `FROM agent_door_standing_approvals WHERE business=? AND installation=? AND surface=? AND owner=? AND native_owner=? AND revoked_at IS NULL`

export async function activeStanding(rt: Runtime, kind: StandingKind, business: string, installation: string, nativeOwner: string) {
  return rt.options.db.prepare(`SELECT * ${activeRow}`).bind(business, installation, kind.surface, kind.owner, nativeOwner).first<StandingRow>()
}

/** Asserted inside the send's own write: a take-back that lands first refuses the whole write. */
export function standingGuard(row: StandingRow): EffectGuard {
  return { sql: `EXISTS(SELECT 1 ${activeRow} AND id=?)`, values: [row.business, row.installation, row.surface, row.owner, row.native_owner, row.id] }
}

/** Written by his yes, in the same batch as the approval mark it depends on. One approval grants at most once, so a late
 * duplicate of the same yes cannot stand the kind again after he took it back. */
export function grantStatements(rt: Runtime, approval: { id: string; version: number }, kind: StandingKind,
  business: string, installation: string, nativeOwner: string) {
  const db = rt.options.db, marked = `EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=? AND version=? AND state='executing')`
  return [
    db.prepare(`INSERT INTO agent_door_standing_approvals(id,business,installation,owner,native_owner,surface,rule,classes,granted_at,granted_by_approval)
      SELECT ?,?,?,?,?,?,?,?,?,? WHERE ${marked} AND NOT EXISTS(SELECT 1 FROM agent_door_standing_approvals
        WHERE business=? AND installation=? AND surface=? AND revoked_at IS NULL)
        AND NOT EXISTS(SELECT 1 FROM agent_door_standing_approvals WHERE granted_by_approval=?)`)
      .bind(crypto.randomUUID(), business, installation, kind.owner, nativeOwner, kind.surface, kind.rule, JSON.stringify(kind.classes),
        new Date(rt.now()).toISOString(), approval.id, approval.id, approval.version, business, installation, kind.surface, approval.id),
    // Other first asks of the same kind are now answered by the standing approval: the manager calls again and they send.
    // Its result keeps the original decision, so a replay of that call reports why instead of asking again.
    db.prepare(`UPDATE agent_door_approvals SET state='expired',version=version+1,
      result=json_remove(json_set(json_extract(saved,'$.result'),'$.outcome','refused','$.code','approval_superseded_by_standing'),'$.approval','$.requestState')
      WHERE state='pending' AND id<>? AND json_extract(saved,'$.standing.surface')=? AND json_extract(saved,'$.standing.owner')=? AND ${marked}`)
      .bind(approval.id, kind.surface, kind.owner, approval.id, approval.version),
  ]
}

export async function takeBack(rt: Runtime, id: string, person: { id: string }) {
  const changed = await rt.options.db.prepare(`UPDATE agent_door_standing_approvals SET revoked_at=?,revoked_by=?
    WHERE id=? AND native_owner=? AND revoked_at IS NULL`).bind(new Date(rt.now()).toISOString(), person.id, id, person.id).run()
  return changed.meta.changes === 1
}
